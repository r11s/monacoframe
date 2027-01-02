package web

import (
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

// site makes a web folder:
//
//	htdocs/index.html  htdocs/.env  htdocs/a/index.html  htdocs/a/css/x.css
//	htdocs/Site/p.html  htdocs/doc/note.md  htdocs/empty/
func site(t *testing.T) (folder string, s *Server, port int) {
	t.Helper()
	dir := t.TempDir()
	folder = filepath.Join(dir, "htdocs")
	files := map[string]string{
		"index.html":     "<h1>root</h1>",
		".env":           "SECRET=1",
		".git/config":    "[core]",
		"a/index.html":   "<h1>a</h1>",
		"a/css/x.css":    "body{}",
		"a/app.js":       "1",
		"a/data.vfbin":   "\x00?",
		"a/main.go":      "package main\n// héllo\n",
		"a/old.py":       "caf\xe9\n",
		"a/run.ts":       "let x: number = 1\n",
		"a/notes.zzz":    "",
		"Site/p.html":    "<p>p</p>",
		"doc/note.md":    "# Title\n\n</script><b>x</b>\n",
		"doc/index.html": "<p>doc</p>",
	}
	for name, text := range files {
		full := filepath.Join(folder, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(full, []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.MkdirAll(filepath.Join(folder, "empty"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "secret.txt"), []byte("outside"), 0o644); err != nil {
		t.Fatal(err)
	}
	s = New(func() string { return folder })
	port, err := s.Start()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(s.Stop)
	return folder, s, port
}

type answer struct {
	status int
	header http.Header
	body   string
}

// get asks the server for path, as the host name host says (with the port).
func get(t *testing.T, port int, method, host, path string) answer {
	t.Helper()
	req, err := http.NewRequest(method, "http://127.0.0.1:"+strconv.Itoa(port)+path, nil)
	if err != nil {
		t.Fatal(err)
	}
	if host != "" {
		req.Host = host
	}
	client := &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	resp, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	return answer{resp.StatusCode, resp.Header, string(body)}
}

func TestSites(t *testing.T) {
	_, _, port := site(t)
	p := strconv.Itoa(port)
	for _, c := range []struct {
		host, path string
		status     int
		contains   string
	}{
		{"localhost:" + p, "/", 200, "<h1>root</h1>"},
		{"127.0.0.1:" + p, "/index.html", 200, "<h1>root</h1>"},
		{"LOCALHOST:" + p, "/", 200, "<h1>root</h1>"},
		{"a.localhost:" + p, "/", 200, "<h1>a</h1>"},
		{"a.localhost:" + p, "/css/x.css", 200, "body{}"},
		{"site.localhost:" + p, "/p.html", 200, "<p>p</p>"}, // folder "Site", host names have no capitals
		{"nothere.localhost:" + p, "/", 404, ""},
		{"a.localhost:" + p, "/nothere.html", 404, ""},
		{"localhost:" + p, "/a/css/x.css", 200, "body{}"}, // also below the web folder
		{"localhost:" + p, "/empty/", 404, ""},            // no listing
		{"localhost:" + p, "/doc/", 200, "<p>doc</p>"},
	} {
		got := get(t, port, "GET", c.host, c.path)
		if got.status != c.status || !strings.Contains(got.body, c.contains) {
			t.Errorf("%s %s: %d %q (want %d %q)", c.host, c.path, got.status, got.body, c.status, c.contains)
		}
	}
}

func TestHostNames(t *testing.T) {
	_, _, port := site(t)
	p := strconv.Itoa(port)
	for _, host := range []string{
		"evil.example.com:" + p, "localhost.evil.com:" + p, "localhost:1", "localhost", "a.localhost",
		"192.168.1.5:" + p, "..localhost:" + p, ".localhost:" + p, "a..b.localhost:" + p, "[::1]:" + p,
	} {
		if got := get(t, port, "GET", host, "/"); got.status != http.StatusMisdirectedRequest {
			t.Errorf("host %q: %d", host, got.status)
		}
	}
}

func TestNoWayOut(t *testing.T) {
	folder, _, port := site(t)
	p := strconv.Itoa(port)
	host := "localhost:" + p
	for _, path := range []string{
		"/.env", "/.git/config", "/a/.env", "/%2e%2e/secret.txt", "/a/%2e%2e/%2e%2e/secret.txt",
		"/..%2fsecret.txt", "/a/..\\..\\secret.txt", "/index.html:stream", "/%00", "/.env/", "/index.html.",
	} {
		if got := get(t, port, "GET", host, path); got.status != 404 {
			t.Errorf("%s: %d %q", path, got.status, got.body)
		}
	}
	// A link that leads out of the folder.
	link := filepath.Join(folder, "out")
	if err := os.Symlink(filepath.Join(filepath.Dir(folder), "secret.txt"), link); err == nil {
		if got := get(t, port, "GET", host, "/out"); got.status != 404 {
			t.Errorf("link out: %d %q", got.status, got.body)
		}
	}
}

// A link inside the folder must not open what a name refused: a hidden file or folder (.env, .git).
func TestLinkToHiddenFile(t *testing.T) {
	folder, _, port := site(t)
	host := "localhost:" + strconv.Itoa(port)
	if os.Symlink(filepath.Join(folder, ".git"), filepath.Join(folder, "gitlink")) != nil {
		t.Skip("no links here")
	}
	if err := os.Symlink(filepath.Join(folder, ".env"), filepath.Join(folder, "env.txt")); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(filepath.Join(folder, "a", "app.js"), filepath.Join(folder, "fine.js")); err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{"/gitlink/config", "/gitlink/", "/env.txt"} {
		if got := get(t, port, "GET", host, path); got.status != 404 {
			t.Errorf("%s: %d %q", path, got.status, got.body)
		}
	}
	// A link to an ordinary file stays possible.
	if got := get(t, port, "GET", host, "/fine.js"); got.status != 200 {
		t.Errorf("link to a file: %d %q", got.status, got.body)
	}
}

// A request that another site makes for a script, style or picture is refused; a click on a link is not.
func TestCrossSite(t *testing.T) {
	_, _, port := site(t)
	host := "localhost:" + strconv.Itoa(port)
	ask := func(site, mode string) int {
		req, err := http.NewRequest("GET", "http://127.0.0.1:"+strconv.Itoa(port)+"/index.html", nil)
		if err != nil {
			t.Fatal(err)
		}
		req.Host = host
		if site != "" {
			req.Header.Set("Sec-Fetch-Site", site)
		}
		if mode != "" {
			req.Header.Set("Sec-Fetch-Mode", mode)
		}
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		return resp.StatusCode
	}
	for _, c := range []struct {
		site, mode string
		want       int
	}{
		{"", "", 200},                   // an older browser, a tool
		{"none", "navigate", 200},       // typed address
		{"same-origin", "no-cors", 200}, // our own page
		{"same-site", "no-cors", 200},   // a.localhost and localhost
		{"cross-site", "navigate", 200}, // a link on another site
		{"cross-site", "no-cors", 403},  // <script src>, <img>
		{"cross-site", "cors", 403},
	} {
		if got := ask(c.site, c.mode); got != c.want {
			t.Errorf("Sec-Fetch-Site %q, mode %q: %d, want %d", c.site, c.mode, got, c.want)
		}
	}
}

// The text of a Markdown file cannot leave its data block: there is no "<" in it.
func TestMarkdownDataBlock(t *testing.T) {
	rec := httptest.NewRecorder()
	req := httptest.NewRequest("GET", "/a.md", nil)
	writeMarkdown(rec, req, "</title><script>x</script>", "</script><script>alert(1)</script><!-- <img onerror=1>")
	body := rec.Body.String()
	start := strings.Index(body, `id="source">`)
	if start < 0 {
		t.Fatal("no data block")
	}
	block := body[start : start+strings.Index(body[start:], "</script>")]
	if strings.Contains(block, "<") {
		t.Errorf("a < in the data block: %s", block)
	}
	if strings.Count(body, "<script") != 2 {
		t.Errorf("%d script tags, want 2", strings.Count(body, "<script"))
	}
}

func TestRedirectAndMethods(t *testing.T) {
	_, _, port := site(t)
	host := "localhost:" + strconv.Itoa(port)
	got := get(t, port, "GET", host, "/doc")
	if got.status != 301 || got.header.Get("Location") != "/doc/" {
		t.Errorf("/doc: %d %q", got.status, got.header.Get("Location"))
	}
	got = get(t, port, "GET", host, "/a?x=1")
	if got.status != 301 || got.header.Get("Location") != "/a/?x=1" {
		t.Errorf("/a?x=1: %d %q", got.status, got.header.Get("Location"))
	}
	// Never a way to another host.
	got = get(t, port, "GET", host, "//a")
	if loc := got.header.Get("Location"); strings.HasPrefix(loc, "//") {
		t.Errorf("//a: %d, Location %q", got.status, loc)
	}
	if got := get(t, port, "POST", host, "/"); got.status != 405 {
		t.Errorf("POST: %d", got.status)
	}
	if got := get(t, port, "HEAD", host, "/"); got.status != 200 || got.body != "" {
		t.Errorf("HEAD: %d %q", got.status, got.body)
	}
}

func TestTypes(t *testing.T) {
	_, _, port := site(t)
	host := "a.localhost:" + strconv.Itoa(port)
	for path, want := range map[string]string{
		"/":           "text/html; charset=utf-8",
		"/css/x.css":  "text/css; charset=utf-8",
		"/app.js":     "text/javascript; charset=utf-8",
		"/data.vfbin": "application/octet-stream",  // a NUL byte: binary; an extension that no system knows
		"/main.go":    "text/plain; charset=utf-8", // unknown name, text
		"/old.py":     "text/plain",                // not UTF-8: the browser decides
		"/run.ts":     "text/plain; charset=utf-8", // some systems call .ts a video
		"/notes.zzz":  "text/plain; charset=utf-8", // empty
	} {
		got := get(t, port, "GET", host, path)
		if ct := got.header.Get("Content-Type"); ct != want {
			t.Errorf("%s: %q (want %q)", path, ct, want)
		}
		if got.header.Get("Cache-Control") != "no-store" {
			t.Errorf("%s: cached", path)
		}
	}
}

func TestMarkdown(t *testing.T) {
	_, _, port := site(t)
	host := "localhost:" + strconv.Itoa(port)
	got := get(t, port, "GET", host, "/doc/note.md")
	if got.status != 200 || !strings.Contains(got.header.Get("Content-Type"), "text/html") {
		t.Fatalf("page: %d %q", got.status, got.header.Get("Content-Type"))
	}
	if !strings.Contains(got.body, `id="source"`) || !strings.Contains(got.body, reserved+"md.js") {
		t.Errorf("page lacks the text block or the script: %q", got.body)
	}
	// The text may not end the data block or start a script.
	if strings.Contains(got.body, "</script><b>") || strings.Count(got.body, "</script>") != 2 {
		t.Errorf("text broke out of the data block: %q", got.body)
	}
	if !strings.Contains(got.header.Get("Content-Security-Policy"), "default-src 'none'") {
		t.Error("no Content-Security-Policy")
	}
	raw := get(t, port, "GET", host, "/doc/note.md?raw")
	if raw.status != 200 || raw.body != "# Title\n\n</script><b>x</b>\n" || !strings.HasPrefix(raw.header.Get("Content-Type"), "text/markdown") {
		t.Errorf("raw: %d %q %q", raw.status, raw.header.Get("Content-Type"), raw.body)
	}
	for _, name := range []string{"md.js", "md.css"} {
		if a := get(t, port, "GET", host, reserved+name); a.status != 200 || a.body == "" {
			t.Errorf("%s: %d", name, a.status)
		}
	}
	if a := get(t, port, "GET", host, reserved+"server.go"); a.status != 404 {
		t.Errorf("unknown asset: %d", a.status)
	}
	if a := get(t, port, "GET", host, reserved+"../index.html"); a.status != 404 {
		t.Errorf("asset way out: %d", a.status)
	}
}

func TestAddress(t *testing.T) {
	folder, s, port := site(t)
	p := strconv.Itoa(port)
	for file, want := range map[string]string{
		filepath.Join(folder, "index.html"):        "http://localhost:" + p + "/index.html",
		filepath.Join(folder, "a", "css", "x.css"): "http://a.localhost:" + p + "/css/x.css",
		filepath.Join(folder, "doc", "note.md"):    "http://doc.localhost:" + p + "/note.md",
		filepath.Join(folder, "Site", "p.html"):    "http://Site.localhost:" + p + "/p.html",
	} {
		if got, err := s.Address(file); err != nil || got != want {
			t.Errorf("%s: %q, %v (want %q)", file, got, err, want)
		}
	}
	if _, err := s.Address(filepath.Join(filepath.Dir(folder), "secret.txt")); err != ErrOutside {
		t.Errorf("outside: %v", err)
	}
	if _, err := s.Address(folder + "x" + string(filepath.Separator) + "a.html"); err != ErrOutside {
		t.Errorf("beside: %v", err)
	}
	bad := filepath.Join(folder, "my site")
	os.MkdirAll(bad, 0o755)
	if _, err := s.Address(filepath.Join(bad, "x.html")); err != ErrSiteName {
		t.Errorf("name: %v", err)
	}
}

func TestStartStop(t *testing.T) {
	_, s, port := site(t)
	if again, err := s.Start(); err != nil || again != port {
		t.Errorf("second start: %d, %v", again, err)
	}
	s.Stop()
	if s.Port() != 0 {
		t.Error("still running")
	}
	if _, err := s.Address("x"); err == nil {
		t.Error("address while stopped")
	}
	s.Stop() // does no harm
	if _, err := s.Start(); err != nil {
		t.Errorf("start again: %v", err)
	}
}

func TestExport(t *testing.T) {
	folder, s, port := site(t)
	host := "localhost:" + strconv.Itoa(port)
	if got := get(t, port, "GET", host, reserved+"export/ab/x.go.html"); got.status != 404 {
		t.Errorf("without an export folder: %d", got.status)
	}

	exports := t.TempDir()
	dir := filepath.Join(exports, "ab12")
	for _, f := range []struct{ path, text string }{
		{filepath.Join(dir, "my file.go.html"), "<pre>x</pre>"},
		{filepath.Join(dir, ".hidden.html"), "hidden"},
		{filepath.Join(dir, "note.txt"), "text"},
	} {
		if err := os.MkdirAll(filepath.Dir(f.path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(f.path, []byte(f.text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	s.SetExports(exports)

	addr, err := s.ExportAddress(filepath.Join(dir, "my file.go.html"))
	want := "http://" + host + reserved + "export/ab12/my%20file.go.html"
	if err != nil || addr != want {
		t.Fatalf("address: %q, %v (want %q)", addr, err, want)
	}
	got := get(t, port, "GET", host, reserved+"export/ab12/my%20file.go.html")
	if got.status != 200 || got.body != "<pre>x</pre>" || got.header.Get("Content-Type") != "text/html; charset=utf-8" {
		t.Errorf("page: %d %q %q", got.status, got.header.Get("Content-Type"), got.body)
	}
	csp := got.header.Get("Content-Security-Policy")
	if !strings.Contains(csp, "default-src 'none'") || strings.Contains(csp, "script-src") {
		t.Errorf("policy: %q", csp)
	}
	// It is the same on a site of its own, and nothing but .html is sent.
	if got := get(t, port, "GET", "a.localhost:"+strconv.Itoa(port), reserved+"export/ab12/my%20file.go.html"); got.status != 200 {
		t.Errorf("on a site: %d", got.status)
	}
	for _, p := range []string{
		"export/ab12/.hidden.html", "export/ab12/note.txt", "export/ab12/", "export/ab12",
		"export/../index.html", "export/ab12/../../index.html", "export/ab12/%2e%2e/x.html",
		"export/ab12/a%5Cb.html", "export/nothing.html",
	} {
		if got := get(t, port, "GET", host, reserved+p); got.status != 404 {
			t.Errorf("%s: %d", p, got.status)
		}
	}
	// A file outside the export folder has no address, not even through its name.
	for _, f := range []string{filepath.Join(folder, "index.html"), filepath.Join(dir, "note.txt"), filepath.Join(exports, "..", "x.html")} {
		if _, err := s.ExportAddress(f); err == nil {
			t.Errorf("address for %s", f)
		}
	}
	// A link in the export folder does not lead out.
	link := filepath.Join(dir, "link.html")
	if os.Symlink(filepath.Join(folder, "index.html"), link) == nil {
		if got := get(t, port, "GET", host, reserved+"export/ab12/link.html"); got.status != 404 {
			t.Errorf("link out: %d", got.status)
		}
	}
}

// A multi-byte character cut by the end of the probe does not make a text file
// look like an old 8-bit one, and the whole file is still sent.
func TestTextBoundary(t *testing.T) {
	folder, _, port := site(t)
	text := strings.Repeat("a", textProbe-1) + "é and more\n"
	if err := os.WriteFile(filepath.Join(folder, "a", "big.log"), []byte(text), 0o644); err != nil {
		t.Fatal(err)
	}
	got := get(t, port, "GET", "a.localhost:"+strconv.Itoa(port), "/big.log")
	if ct := got.header.Get("Content-Type"); ct != "text/plain; charset=utf-8" {
		t.Errorf("type: %q", ct)
	}
	if got.body != text {
		t.Errorf("body: %d bytes, want %d", len(got.body), len(text))
	}
}

// A path to a file that does not exist yet is resolved through the links of the
// folders that do, so it compares equal to the path of the folder.
func TestRealPath(t *testing.T) {
	dir := t.TempDir()
	real := filepath.Join(dir, "real")
	if err := os.Mkdir(real, 0o755); err != nil {
		t.Fatal(err)
	}
	link := filepath.Join(dir, "link")
	if err := os.Symlink(real, link); err != nil {
		t.Skip("no links here:", err)
	}
	want := filepath.Join(realPath(real), "sub", "x.html")
	if got := realPath(filepath.Join(link, "sub", "x.html")); got != want {
		t.Errorf("realPath: %q (want %q)", got, want)
	}
	if got, want := realPath(real), realPath(link); got != want {
		t.Errorf("existing: %q and %q", got, want)
	}
}
