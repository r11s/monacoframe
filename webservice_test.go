package main

import (
	"context"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func testWeb(t *testing.T) (*WebService, *[]string) {
	t.Helper()
	s := newWebService()
	opened := []string{}
	s.browser = func(address string) error {
		opened = append(opened, address)
		return nil
	}
	t.Cleanup(s.close)
	return s, &opened
}

func TestPageName(t *testing.T) {
	for in, want := range map[string]string{
		"a.go":            "a.go.html",
		"my file.md":      "my file.md.html",
		"a/b\\c:d*e?.txt": "a_b_c_d_e_.txt.html",
		"..hidden":        "hidden.html",
		"":                "page.html",
		"ü.go":            "ü.go.html",
	} {
		if got := pageName(in); got != want {
			t.Errorf("pageName(%q) = %q, want %q", in, got, want)
		}
	}
	if got := pageName(strings.Repeat("x", 300)); len(got) > 90 {
		t.Errorf("name too long: %d", len(got))
	}
}

func TestShowPage(t *testing.T) {
	s, opened := testWeb(t)
	r := s.ShowPage("/p/a.go", "a.go", "<pre>hello</pre>")
	if r.Err != "" || !r.Started || len(*opened) != 1 {
		t.Fatalf("show: %+v %v", r, *opened)
	}
	address := (*opened)[0]
	if !strings.HasPrefix(address, "http://localhost:") || !strings.HasSuffix(address, "/a.go.html") {
		t.Fatalf("address: %s", address)
	}
	resp, err := http.Get(strings.Replace(address, "localhost", "127.0.0.1", 1))
	if err == nil {
		defer resp.Body.Close()
		// The host name must be one of ours: 127.0.0.1 is.
		body, _ := io.ReadAll(resp.Body)
		if resp.StatusCode != 200 || string(body) != "<pre>hello</pre>" {
			t.Errorf("page: %d %q", resp.StatusCode, body)
		}
	} else {
		t.Errorf("get: %v", err)
	}
	// The same file again replaces the page and the server is not started again.
	r = s.ShowPage("/p/a.go", "a.go", "<pre>again</pre>")
	if r.Err != "" || r.Started {
		t.Fatalf("second: %+v", r)
	}
	if (*opened)[1] != address {
		t.Errorf("another address for the same file: %s", (*opened)[1])
	}
	// The pages are gone when the program ends.
	dir := s.exports
	s.close()
	if _, err := os.Stat(dir); err == nil {
		t.Error("the folder of the pages was not removed")
	}
	if s.server.Port() != 0 {
		t.Error("the server still runs")
	}
}

func TestShowPageTooBig(t *testing.T) {
	s, opened := testWeb(t)
	r := s.ShowPage("x", "x", strings.Repeat("a", maxPage+1))
	if r.Err != errPageTooBig || len(*opened) != 0 {
		t.Errorf("too big: %+v", r)
	}
}

func TestOpenInBrowser(t *testing.T) {
	s, opened := testWeb(t)
	root := t.TempDir()
	site := filepath.Join(root, "shop")
	other := t.TempDir()
	for file, text := range map[string]string{
		filepath.Join(root, "index.html"): "<p>root</p>",
		filepath.Join(site, "page.html"):  "<p>shop</p>",
		filepath.Join(root, "notes.md"):   "# Notes",
		filepath.Join(other, "out.html"):  "<p>out</p>",
		filepath.Join(other, "out.txt"):   "out",
	} {
		if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(file, []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	// No folder: an HTML file opens as a file of the system, anything else says why not.
	if r := s.OpenInBrowser(context.Background(), filepath.Join(other, "out.html")); r.Err != "" || r.Started || !strings.HasPrefix((*opened)[0], "file://") {
		t.Errorf("without folder, html: %+v %v", r, *opened)
	}
	if r := s.OpenInBrowser(context.Background(), filepath.Join(other, "out.txt")); r.Err != errNoFolder {
		t.Errorf("without folder, text: %+v", r)
	}
	s.setFolder(root)
	if r := s.OpenInBrowser(context.Background(), filepath.Join(root, "notes.md")); r.Err != "" || !r.Started || !strings.HasSuffix((*opened)[1], "/notes.md") || !strings.HasPrefix((*opened)[1], "http://localhost:") {
		t.Errorf("md: %+v %v", r, *opened)
	}
	if r := s.OpenInBrowser(context.Background(), filepath.Join(site, "page.html")); r.Err != "" || r.Started || !strings.HasPrefix((*opened)[2], "http://shop.localhost:") {
		t.Errorf("site: %+v %v", r, *opened)
	}
	if r := s.OpenInBrowser(context.Background(), filepath.Join(other, "out.html")); r.Err != "" || !strings.HasPrefix((*opened)[3], "file://") {
		t.Errorf("outside, html: %+v %v", r, *opened)
	}
	if r := s.OpenInBrowser(context.Background(), filepath.Join(other, "out.txt")); r.Err != errWebOutside {
		t.Errorf("outside, text: %+v", r)
	}
	if r := s.OpenInBrowser(context.Background(), "relative.html"); r.Err != errNoName {
		t.Errorf("relative: %+v", r)
	}
	if r := s.OpenInBrowser(context.Background(), filepath.Join(root, "missing.html")); r.Err == "" {
		t.Error("a missing file must give an error")
	}
	// The server shows the Markdown file as a page.
	resp, err := http.Get(strings.Replace((*opened)[1], "localhost", "127.0.0.1", 1))
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode != 200 || !strings.Contains(string(body), "md.js") {
		t.Errorf("markdown page: %d %q", resp.StatusCode, body)
	}
}
