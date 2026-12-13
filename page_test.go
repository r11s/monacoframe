package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestResourcePath(t *testing.T) {
	root := t.TempDir()
	folder := filepath.Join(root, "proj")
	doc := filepath.Join(folder, "docs", "a.md")
	base := doc
	ok := func(ref, want string) {
		t.Helper()
		got, err := resourcePath(folder, doc, base, ref)
		if err != nil || got != filepath.Join(folder, filepath.FromSlash(want)) {
			t.Errorf("%q: got %q, %v; want %q", ref, got, err, want)
		}
	}
	bad := func(ref string) {
		t.Helper()
		if got, err := resourcePath(folder, doc, base, ref); codeOf(err) != errOutside {
			t.Errorf("%q: got %q, %v; want refused", ref, got, err)
		}
	}
	ok("pic.png", "docs/pic.png")
	ok("./img/pic.PNG", "docs/img/pic.PNG")
	ok("../top.css", "top.css")
	ok("sub%20dir/x.jpg#frag", "docs/sub dir/x.jpg")
	ok("pic.png?x=1", "docs/pic.png")
	ok("/assets/logo.svg", "assets/logo.svg") // from the opened folder
	bad("")
	bad("https://example.com/x.png")
	bad("//example.com/x.png")
	bad("data:image/png;base64,AAAA")
	bad("C:/Windows/x.png")
	bad("../../outside.png") // out of the folder
	bad("../../../etc/passwd.png")
	bad("notes.txt") // not a kind of file a page gets
	bad("script.js")
	bad("x")
	if _, err := resourcePath(folder, "relative.md", base, "a.png"); codeOf(err) != errOutside {
		t.Errorf("relative doc: got %v", err)
	}
}

func TestResourcePathWithoutFolder(t *testing.T) {
	doc := filepath.Join(t.TempDir(), "d", "a.html")
	if got, err := resourcePath("", doc, doc, "x.png"); err != nil || got != filepath.Join(filepath.Dir(doc), "x.png") {
		t.Errorf("beside the page: %q, %v", got, err)
	}
	if _, err := resourcePath("", doc, doc, "../x.png"); codeOf(err) != errOutside {
		t.Errorf("above the page: got %v", err)
	}
	// A style sheet in a subfolder refers to files beside itself.
	sheet := filepath.Join(filepath.Dir(doc), "css", "s.css")
	if got, err := resourcePath("", doc, sheet, "../img/b.png"); err != nil || got != filepath.Join(filepath.Dir(doc), "img", "b.png") {
		t.Errorf("from a style sheet: %q, %v", got, err)
	}
}

func TestPageResource(t *testing.T) {
	dir := t.TempDir()
	doc := filepath.Join(dir, "a.md")
	if err := os.WriteFile(filepath.Join(dir, "p.png"), []byte{1, 2, 3}, 0o644); err != nil {
		t.Fatal(err)
	}
	s := &FileService{}
	got := s.PageResource(doc, doc, "p.png", dir)
	if got.Err != "" || got.Type != "image/png" || len(got.Data) != 3 || got.Path != filepath.Join(dir, "p.png") {
		t.Errorf("unexpected: %+v", got)
	}
	if got := s.PageResource(doc, doc, "missing.png", dir); got.Err == "" {
		t.Errorf("missing file: want an error")
	}
	if got := s.PageResource(doc, doc, "../x.png", dir); got.Err != errOutside {
		t.Errorf("outside: got %+v", got)
	}
	big := filepath.Join(dir, "big.png")
	if err := os.WriteFile(big, make([]byte, maxResource+1), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := s.PageResource(doc, doc, "big.png", dir); got.Err != errResourceBig {
		t.Errorf("too big: got %+v", got)
	}
	// A folder with the ending of a picture is no file.
	if err := os.Mkdir(filepath.Join(dir, "d.png"), 0o755); err != nil {
		t.Fatal(err)
	}
	if got := s.PageResource(doc, doc, "d.png", dir); got.Err == "" {
		t.Errorf("folder: want an error")
	}
}

func TestCheckURL(t *testing.T) {
	for _, address := range []string{"http://example.com", "https://example.com/a?b=c&d#e", " https://example.com ", "HTTPS://EXAMPLE.COM", "mailto:me@example.com"} {
		if err := checkURL(address); err != nil {
			t.Errorf("%q: %v", address, err)
		}
	}
	for _, address := range []string{"", "file:///etc/passwd", "javascript:alert(1)", "ftp://example.com", "C:\\Windows\\calc.exe", "https://", "mailto:", "data:text/html,x", "//example.com", "\x7f", "ssh://x"} {
		if err := checkURL(address); err == nil {
			t.Errorf("%q: want an error", address)
		}
	}
}

func TestFileURL(t *testing.T) {
	for in, want := range map[string]string{
		"/home/x/a b.html": "file:///home/x/a%20b.html",
		"/home/x/ü.html":   "file:///home/x/%C3%BC.html",
		"C:/dir/a.html":    "file:///C:/dir/a.html",
	} {
		if got := fileURL(in); got != want {
			t.Errorf("fileURL(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestOpenInBrowserRefuses(t *testing.T) {
	dir := t.TempDir()
	txt := filepath.Join(dir, "a.txt")
	if err := os.WriteFile(txt, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	folder := filepath.Join(dir, "d.html")
	if err := os.Mkdir(folder, 0o755); err != nil {
		t.Fatal(err)
	}
	var s FileService
	for name, path := range map[string]string{"text file": txt, "relative": "a.html", "folder": folder} {
		if r := s.OpenInBrowser(path); r.Err != errNotHTML {
			t.Errorf("%s: err = %q, want %q", name, r.Err, errNotHTML)
		}
	}
	if r := s.OpenInBrowser(filepath.Join(dir, "missing.html")); r.Err == "" {
		t.Error("a missing file must give an error")
	}
}
