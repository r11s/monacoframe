// Package web is a small web server for the files of a folder, like the one at
// a hoster: the folder is the site, a folder gets its index.html, nothing is
// listed. Every sub-folder is a site of its own under <name>.localhost, so that
// links such as /css/style.css work as they will on the real server.
//
// It listens on 127.0.0.1 only, answers only for its own host names (against
// DNS rebinding), reads files and writes nothing.
package web

import (
	"bytes"
	"context"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"net"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

// assets are the files of the page that shows Markdown (made by tools/build-markdown.mjs).
//
//go:embed assets
var assets embed.FS

// reserved is where those files are served, on every site.
const reserved = "/__monacoframe/"

// maxMarkdown is the largest Markdown file shown as a page.
const maxMarkdown = 5 << 20

// Server serves the folder that folder returns. Create it with New.
type Server struct {
	folder func() string // the folder that is the web root, read at every request

	mu      sync.Mutex
	http    *http.Server
	port    int
	exports string // folder with the HTML pages of code files, "" without
}

// exportPrefix is the part of the address in front of those pages.
const exportPrefix = reserved + "export/"

// SetExports sets the folder with the HTML pages that MonacoFrame has made of code
// files. They are served under /__monacoframe/export/, on every site. Nothing else
// of the folder is reachable.
func (s *Server) SetExports(dir string) {
	s.mu.Lock()
	s.exports = dir
	s.mu.Unlock()
}

// ExportAddress returns where a page of the export folder shows in the browser.
// file is a full path. The server must run.
func (s *Server) ExportAddress(file string) (string, error) {
	port := s.Port()
	if port == 0 {
		return "", errors.New("the web server does not run")
	}
	s.mu.Lock()
	dir := s.exports
	s.mu.Unlock()
	if dir == "" || !strings.EqualFold(filepath.Ext(file), ".html") {
		return "", ErrOutside
	}
	rel, err := filepath.Rel(realPath(dir), realPath(file))
	if err != nil || !filepath.IsLocal(rel) {
		return "", ErrOutside
	}
	parts := strings.Split(filepath.ToSlash(rel), "/")
	for i, p := range parts {
		parts[i] = url.PathEscape(p)
	}
	return "http://localhost:" + strconv.Itoa(port) + exportPrefix + strings.Join(parts, "/"), nil
}

// New makes a server that is not running.
func New(folder func() string) *Server {
	return &Server{folder: folder}
}

// Start begins to listen, on port 8080 or the next free one up to 8099, else on
// any. It does nothing if the server already runs. The result is the port.
func (s *Server) Start() (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.http != nil {
		return s.port, nil
	}
	var ln net.Listener
	var err error
	for port := 8080; port <= 8099 && ln == nil; port++ {
		ln, err = net.Listen("tcp", "127.0.0.1:"+strconv.Itoa(port))
	}
	if ln == nil {
		if ln, err = net.Listen("tcp", "127.0.0.1:0"); err != nil {
			return 0, err
		}
	}
	s.port = ln.Addr().(*net.TCPAddr).Port
	s.http = &http.Server{
		Handler:           s,
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	go s.http.Serve(ln)
	return s.port, nil
}

// Stop ends the server. It may be started again.
func (s *Server) Stop() {
	s.mu.Lock()
	server := s.http
	s.http = nil
	s.mu.Unlock()
	if server != nil {
		ctx, cancel := context.WithTimeout(context.Background(), time.Second)
		defer cancel()
		if server.Shutdown(ctx) != nil {
			server.Close()
		}
	}
}

// Port returns the port while the server runs, else 0.
func (s *Server) Port() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.http == nil {
		return 0
	}
	return s.port
}

// siteName is what a folder name must look like to be a site: it becomes a part
// of a host name.
var siteName = regexp.MustCompile(`^[A-Za-z0-9_][A-Za-z0-9._-]*$`)

// ErrOutside is returned by Address for a file that is not in the web folder.
var ErrOutside = errors.New("file is outside the web folder")

// ErrSiteName is returned by Address for a folder whose name cannot be used in
// an address.
var ErrSiteName = errors.New("folder name cannot be used in an address")

// Address returns where the file shows in the browser. file is a full path. A
// file directly in the web folder is on localhost, a file in a sub-folder on the
// site of that folder. The server must run.
func (s *Server) Address(file string) (string, error) {
	port := s.Port()
	if port == 0 {
		return "", errors.New("the web server does not run")
	}
	rel, err := filepath.Rel(realPath(s.folder()), realPath(file))
	if err != nil || !filepath.IsLocal(rel) {
		return "", ErrOutside
	}
	parts := strings.Split(filepath.ToSlash(rel), "/")
	host := "localhost"
	if len(parts) > 1 {
		if !siteName.MatchString(parts[0]) || strings.Contains(parts[0], "..") {
			return "", ErrSiteName
		}
		host = parts[0] + ".localhost"
		parts = parts[1:]
	}
	for i, p := range parts {
		parts[i] = url.PathEscape(p)
	}
	return "http://" + host + ":" + strconv.Itoa(port) + "/" + strings.Join(parts, "/"), nil
}

// realPath is path with links resolved as far as it exists, so that two paths
// to one place compare equal. A file that does not exist (yet) counts too: the
// folder it would be in is resolved and its name follows. This matters on macOS,
// where the temporary folder /var is a link to /private/var.
func realPath(p string) string {
	p = filepath.Clean(p)
	rest := ""
	for dir := p; ; {
		if r, err := filepath.EvalSymlinks(dir); err == nil {
			return filepath.Join(r, rest)
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return p // nothing of it exists
		}
		rest = filepath.Join(filepath.Base(dir), rest)
		dir = parent
	}
}

// ServeHTTP answers a request.
func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Cache-Control", "no-store") // an edited file shows at once

	root, ok := s.siteRoot(r.Host)
	if !ok {
		http.Error(w, "421 Misdirected Request", http.StatusMisdirectedRequest)
		return
	}
	// A page of another site must not embed our files (<script src>, <link>, <img>): such a request says
	// "cross-site" and is no navigation. A click on a link from another site is a navigation and stays possible.
	if r.Header.Get("Sec-Fetch-Site") == "cross-site" && r.Header.Get("Sec-Fetch-Mode") != "navigate" {
		http.Error(w, "403 Forbidden", http.StatusForbidden)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		h.Set("Allow", "GET, HEAD")
		http.Error(w, "405 Method Not Allowed", http.StatusMethodNotAllowed)
		return
	}
	if strings.HasPrefix(r.URL.Path, exportPrefix) {
		s.export(w, r, strings.TrimPrefix(r.URL.Path, exportPrefix))
		return
	}
	if strings.HasPrefix(r.URL.Path, reserved) {
		s.asset(w, r, strings.TrimPrefix(r.URL.Path, reserved))
		return
	}
	if root == "" {
		notFound(w)
		return
	}

	file, dir, ok := locate(root, r.URL.Path)
	if !ok {
		notFound(w)
		return
	}
	if dir {
		if !strings.HasSuffix(r.URL.Path, "/") { // like a hoster: /folder -> /folder/
			// Clean, so that "//host" can never become a link to another host.
			target := path.Clean("/"+r.URL.Path) + "/"
			if r.URL.RawQuery != "" {
				target += "?" + r.URL.RawQuery
			}
			http.Redirect(w, r, target, http.StatusMovedPermanently)
			return
		}
		var found bool
		for _, name := range []string{"index.html", "index.htm"} {
			if f, _, ok := locate(root, path.Join(r.URL.Path, name)); ok {
				file, found = f, true
				break
			}
		}
		if !found {
			notFound(w)
			return
		}
	}
	s.send(w, r, file)
}

// hostPort splits the Host header. The name is in lower case.
func hostPort(host string) (name, port string) {
	if h, p, err := net.SplitHostPort(host); err == nil {
		return strings.ToLower(h), p
	}
	return strings.ToLower(host), ""
}

// siteRoot finds the folder that a Host header stands for: localhost and
// 127.0.0.1 are the web folder, <name>.localhost its sub-folder <name>. ok is
// false for every other host name, and a site without a folder gives "", true
// (that is a plain 404).
func (s *Server) siteRoot(host string) (root string, ok bool) {
	name, port := hostPort(host)
	s.mu.Lock()
	want := strconv.Itoa(s.port)
	s.mu.Unlock()
	if port != want { // also a request without a port is not ours
		return "", false
	}
	base := s.folder()
	if base == "" {
		return "", name == "localhost" || name == "127.0.0.1" || strings.HasSuffix(name, ".localhost")
	}
	switch {
	case name == "localhost" || name == "127.0.0.1":
		return base, true
	case strings.HasSuffix(name, ".localhost"):
		site := strings.TrimSuffix(name, ".localhost")
		if !siteName.MatchString(site) || strings.Contains(site, "..") {
			return "", false
		}
		return findFolder(base, site), true
	}
	return "", false
}

// findFolder returns the sub-folder of base that is called name, where capital
// letters do not matter (a host name has none), "" if there is none.
func findFolder(base, name string) string {
	if info, err := os.Stat(filepath.Join(base, name)); err == nil && info.IsDir() {
		return filepath.Join(base, name)
	}
	entries, err := os.ReadDir(base)
	if err != nil {
		return ""
	}
	for _, e := range entries {
		if strings.EqualFold(e.Name(), name) && isDirEntry(base, e) {
			return filepath.Join(base, e.Name())
		}
	}
	return ""
}

func isDirEntry(base string, e os.DirEntry) bool {
	info, err := os.Stat(filepath.Join(base, e.Name()))
	return err == nil && info.IsDir()
}

// hiddenPart tells whether one part of a path is a name that locate refuses: empty, beginning with a
// dot, or ending with a dot or a blank.
func hiddenPart(parts []string) bool {
	for _, p := range parts {
		if strings.HasPrefix(p, ".") || p == "" || strings.HasSuffix(p, " ") || strings.HasSuffix(p, ".") {
			return true
		}
	}
	return false
}

// locate turns the path of a request into a file or folder inside root. It
// refuses names that begin with a dot (.git, .env), characters that mean
// something to the system, and every way out of root, also through links.
func locate(root, urlPath string) (file string, dir, ok bool) {
	if strings.ContainsAny(urlPath, "\x00\\:") { // NUL, Windows separator and streams
		return "", false, false
	}
	clean := path.Clean("/" + urlPath)
	var rel string
	if clean != "/" {
		parts := strings.Split(clean[1:], "/")
		if hiddenPart(parts) {
			return "", false, false
		}
		rel = filepath.Join(parts...)
	}
	full := filepath.Join(root, rel)
	real, err := filepath.EvalSymlinks(full)
	if err != nil {
		return "", false, false
	}
	realRoot, err := filepath.EvalSymlinks(root)
	if err != nil {
		return "", false, false
	}
	r, err := filepath.Rel(realRoot, real)
	if err != nil || !filepath.IsLocal(r) {
		return "", false, false
	}
	// A link must not lead to a hidden file or folder either (name -> .git, page.txt -> .env).
	if r != "." && hiddenPart(strings.Split(filepath.ToSlash(r), "/")) {
		return "", false, false
	}
	info, err := os.Stat(real)
	if err != nil {
		return "", false, false
	}
	switch {
	case info.IsDir():
		return real, true, true
	case info.Mode().IsRegular():
		return real, false, true
	}
	return "", false, false
}

// types are the types of the common files. The system's table is not used first:
// on Windows it comes from the registry, where programs have changed it.
var types = map[string]string{
	".html": "text/html", ".htm": "text/html", ".css": "text/css",
	".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json",
	".map": "application/json", ".xml": "application/xml", ".txt": "text/plain",
	".csv": "text/csv", ".md": "text/markdown", ".markdown": "text/markdown", ".svg": "image/svg+xml",
	".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
	".webp": "image/webp", ".avif": "image/avif", ".ico": "image/x-icon", ".bmp": "image/bmp",
	".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf",
	".pdf": "application/pdf", ".wasm": "application/wasm", ".zip": "application/zip",
	".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg",
	".mp4": "video/mp4", ".webm": "video/webm",
}

// contentType returns the type of a file name, with the character set for text.
func contentType(name string) string {
	ext := strings.ToLower(filepath.Ext(name))
	t, ok := types[ext]
	if !ok {
		t = mime.TypeByExtension(ext)
	}
	if t == "" {
		return "application/octet-stream"
	}
	if strings.HasPrefix(t, "text/") || t == "application/json" || t == "application/xml" || t == "image/svg+xml" {
		if !strings.Contains(t, "charset") {
			t += "; charset=utf-8"
		}
	}
	return t
}

// textProbe is how much of a file decides whether it is text.
const textProbe = 8 << 10

// fileType is the type of a file to send. The names in types are known. For any
// other name the content decides: text, for example source code or a log, is
// sent as plain text, so that the browser shows it and does not offer a download.
// The type is fixed and "nosniff" is set, so such a file never runs. Anything
// else keeps the type of the system, or is a download.
func fileType(f *os.File, name string) string {
	if _, known := types[strings.ToLower(filepath.Ext(name))]; known {
		return contentType(name)
	}
	buf := make([]byte, textProbe)
	n, _ := io.ReadFull(f, buf)
	buf = buf[:n]
	f.Seek(0, io.SeekStart)
	if bytes.IndexByte(buf, 0) >= 0 {
		return contentType(name)
	}
	// A multi-byte character may be cut at the end of a probe that is not the
	// whole file.
	for i := 0; n == textProbe && i < utf8.UTFMax-1 && !utf8.Valid(buf); i++ {
		buf = buf[:len(buf)-1]
	}
	if utf8.Valid(buf) {
		return "text/plain; charset=utf-8"
	}
	return "text/plain" // an old 8-bit character set: the browser decides
}

// IsMarkdown tells the files that are shown as a page.
func IsMarkdown(name string) bool {
	switch strings.ToLower(filepath.Ext(name)) {
	case ".md", ".markdown", ".mdown", ".mkd":
		return true
	}
	return false
}

// send writes a file. A Markdown file becomes a page, unless "?raw" is asked.
func (s *Server) send(w http.ResponseWriter, r *http.Request, file string) {
	if IsMarkdown(file) && !r.URL.Query().Has("raw") {
		s.markdown(w, r, file)
		return
	}
	f, err := os.Open(file)
	if err != nil {
		notFound(w)
		return
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		notFound(w)
		return
	}
	w.Header().Set("Content-Type", fileType(f, file))
	http.ServeContent(w, r, filepath.Base(file), info.ModTime(), f)
}

// page is the Markdown page. The text is in a data block, which does not run.
const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>%s</title>
<link rel="stylesheet" href="` + reserved + `md.css">
</head>
<body>
<main id="out"></main>
<script type="application/json" id="source">%s</script>
<script src="` + reserved + `md.js"></script>
</body>
</html>
`

// markdown writes the page for a Markdown file.
func (s *Server) markdown(w http.ResponseWriter, r *http.Request, file string) {
	info, err := os.Stat(file)
	if err != nil {
		notFound(w)
		return
	}
	if info.Size() > maxMarkdown {
		http.Error(w, "413 Content Too Large (use ?raw)", http.StatusRequestEntityTooLarge)
		return
	}
	data, err := os.ReadFile(file)
	if err != nil {
		notFound(w)
		return
	}
	writeMarkdown(w, r, filepath.Base(file), string(data))
}

// writeMarkdown writes the page that shows a Markdown text. The title is
// replaced by the first heading of the text, when the page runs.
func writeMarkdown(w http.ResponseWriter, r *http.Request, title, text string) {
	encoded, _ := json.Marshal(text)
	// json.Marshal writes "<" as \u003c, so "</script>" and "<!--" cannot end the data block (tested).
	source := string(encoded)
	h := w.Header()
	h.Set("Content-Type", "text/html; charset=utf-8")
	// The page runs only its own scripts (md.js filters the HTML of the text with
	// DOMPurify). Images from the files and from the web are allowed, nothing else
	// is loaded. The policy is the second wall: inline script and style never run.
	h.Set("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; "+
		"img-src 'self' data: http: https:; font-src 'self'; base-uri 'none'; form-action 'none'")
	if r.Method == http.MethodHead {
		return
	}
	fmt.Fprintf(w, page, htmlEscape(title), source)
}

func htmlEscape(s string) string {
	return strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", `"`, "&quot;").Replace(s)
}

// export serves a page of the export folder. The rules of locate apply (no
// names with a dot at the start, no way out), and only .html files are sent.
// The page is made by the user interface (export.js) and holds only a style block; the policy
// would stop a script, if one ever came into it.
func (s *Server) export(w http.ResponseWriter, r *http.Request, rel string) {
	s.mu.Lock()
	dir := s.exports
	s.mu.Unlock()
	if dir == "" || !strings.EqualFold(path.Ext(rel), ".html") {
		notFound(w)
		return
	}
	file, isDir, ok := locate(dir, rel)
	if !ok || isDir {
		notFound(w)
		return
	}
	f, err := os.Open(file)
	if err != nil {
		notFound(w)
		return
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil {
		notFound(w)
		return
	}
	h := w.Header()
	h.Set("Content-Type", "text/html; charset=utf-8")
	h.Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; "+
		"img-src data: http: https:; base-uri 'none'; form-action 'none'")
	http.ServeContent(w, r, "", info.ModTime(), f)
}

// asset serves the files of the Markdown page.
func (s *Server) asset(w http.ResponseWriter, r *http.Request, name string) {
	var data []byte
	var err error
	switch name {
	case "md.js", "md.css":
		data, err = assets.ReadFile("assets/" + name)
	default:
		notFound(w)
		return
	}
	if err != nil {
		notFound(w)
		return
	}
	w.Header().Set("Content-Type", contentType(name))
	if r.Method != http.MethodHead {
		w.Write(data)
	}
}

func notFound(w http.ResponseWriter) {
	http.Error(w, "404 Not Found", http.StatusNotFound)
}
