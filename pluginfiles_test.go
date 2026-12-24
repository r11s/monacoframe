package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestPluginPath(t *testing.T) {
	good := map[string][2]string{
		"/plugins/vim-syntax/colorizer.js":  {"vim-syntax", "colorizer.js"},
		"/plugins/vim-syntax/syntax/c.json": {"vim-syntax", "syntax/c.json"},
		"/plugins/a/b/c/d.txt":              {"a", "b/c/d.txt"},
		"/plugins/x1/file with space.json":  {"x1", "file with space.json"},
	}
	for url, want := range good {
		id, rel, ok := pluginPath(url)
		if !ok || id != want[0] || rel != want[1] {
			t.Errorf("%s: %q %q %v", url, id, rel, ok)
		}
	}
	for _, url := range []string{
		"/plugins/", "/plugins/x", "/plugins/x/", "/plugins/X/a.js", "/plugins/x/../a.js", "/plugins/x/.hidden",
		"/plugins/x/a/../../b.js", "/plugins/x//a.js", "/plugins/x/a\\b.js", "/other/x/a.js", "/plugins/../a.js",
		"/plugins/x/%2e%2e/a.js", "/plugins/-x/a.js",
	} {
		if id, rel, ok := pluginPath(url); ok {
			t.Errorf("%s was accepted: %q %q", url, id, rel)
		}
	}
}

func TestPluginFileHandler(t *testing.T) {
	dir := t.TempDir()
	write := func(name, text string) {
		path := filepath.Join(dir, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	write("p/colorizer.js", "export const a = 1;")
	write("p/data/x.json", `{"a":1}`)
	outside := t.TempDir()
	if err := os.WriteFile(filepath.Join(outside, "secret.txt"), []byte("secret"), 0o644); err != nil {
		t.Fatal(err)
	}
	linked := os.Symlink(outside, filepath.Join(dir, "p", "link")) == nil

	next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusTeapot)
		io.WriteString(w, "next")
	})
	handler := pluginFileHandler(dir, next)
	get := func(method, url string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest(method, url, nil))
		return rec
	}

	rec := get("GET", "/plugins/p/colorizer.js")
	if rec.Code != 200 || rec.Body.String() != "export const a = 1;" {
		t.Fatalf("js: %d %q", rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Content-Type"); got != "text/javascript; charset=utf-8" {
		t.Errorf("type %q", got)
	}
	if rec := get("GET", "/plugins/p/data/x.json"); rec.Code != 200 || rec.Header().Get("Content-Type") != "application/json; charset=utf-8" {
		t.Errorf("json: %d %q", rec.Code, rec.Header().Get("Content-Type"))
	}
	if rec := get("HEAD", "/plugins/p/colorizer.js"); rec.Code != 200 || rec.Body.Len() != 0 {
		t.Errorf("head: %d %q", rec.Code, rec.Body.String())
	}
	// What is not there, a folder, other methods and other addresses go to the next handler.
	for _, c := range [][2]string{{"GET", "/plugins/p/none.js"}, {"GET", "/plugins/p/data"}, {"POST", "/plugins/p/colorizer.js"},
		{"GET", "/plugins/q/colorizer.js"}, {"GET", "/index.html"}, {"GET", "/plugins/p/../colorizer.js"}} {
		if rec := get(c[0], c[1]); rec.Code != http.StatusTeapot {
			t.Errorf("%v: %d", c, rec.Code)
		}
	}
	if linked {
		if rec := get("GET", "/plugins/p/link/secret.txt"); rec.Code != http.StatusTeapot {
			t.Errorf("a link out of the folder was followed: %d %q", rec.Code, rec.Body.String())
		}
	}
	// No folder: everything goes on.
	none := pluginFileHandler("", next)
	rec = httptest.NewRecorder()
	none.ServeHTTP(rec, httptest.NewRequest("GET", "/plugins/p/colorizer.js", nil))
	if rec.Code != http.StatusTeapot {
		t.Errorf("no folder: %d", rec.Code)
	}
}
