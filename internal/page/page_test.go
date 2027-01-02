package page

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"monacoframe/internal/problem"
)

func TestResourcePath(t *testing.T) {
	root := t.TempDir()
	folder := filepath.Join(root, "proj")
	doc := filepath.Join(folder, "docs", "a.md")
	base := doc
	ok := func(ref, want string) {
		t.Helper()
		got, err := ResourcePath(folder, doc, base, ref)
		if err != nil || got != filepath.Join(folder, filepath.FromSlash(want)) {
			t.Errorf("%q: got %q, %v; want %q", ref, got, err, want)
		}
	}
	bad := func(ref string) {
		t.Helper()
		if got, err := ResourcePath(folder, doc, base, ref); codeOf(err) != ErrOutside {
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
	if _, err := ResourcePath(folder, "relative.md", base, "a.png"); codeOf(err) != ErrOutside {
		t.Errorf("relative doc: got %v", err)
	}
}

// A link named like a picture must not lead to a file outside the folder.
func TestResourcePathLinks(t *testing.T) {
	base := t.TempDir()
	folder := filepath.Join(base, "proj")
	outside := filepath.Join(base, "other")
	for _, dir := range []string{folder, outside} {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	doc := filepath.Join(folder, "a.md")
	write := func(path string) {
		if err := os.WriteFile(path, []byte("x"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	write(filepath.Join(outside, "secret.txt"))
	write(filepath.Join(outside, "secret.png"))
	write(filepath.Join(folder, "real.png"))
	if os.Symlink(filepath.Join(outside, "secret.txt"), filepath.Join(folder, "leak.png")) != nil {
		t.Skip("no links here")
	}
	if err := os.Symlink(filepath.Join(folder, "real.png"), filepath.Join(folder, "same.png")); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outside, filepath.Join(folder, "dirlink")); err != nil {
		t.Fatal(err)
	}
	for _, ref := range []string{"leak.png", "dirlink/secret.png"} {
		if got, err := ResourcePath(folder, doc, doc, ref); codeOf(err) != ErrOutside {
			t.Errorf("%q: got %q, %v; want refused", ref, got, err)
		}
	}
	if got, err := ResourcePath(folder, doc, doc, "same.png"); err != nil || got != filepath.Join(folder, "same.png") {
		t.Errorf("link inside the folder: got %q, %v", got, err)
	}
	if _, err := ResourcePath(folder, doc, doc, "missing.png"); err != nil {
		t.Errorf("a file that is not there: %v", err)
	}
}

func TestResourcePathWithoutFolder(t *testing.T) {
	doc := filepath.Join(t.TempDir(), "d", "a.html")
	if got, err := ResourcePath("", doc, doc, "x.png"); err != nil || got != filepath.Join(filepath.Dir(doc), "x.png") {
		t.Errorf("beside the page: %q, %v", got, err)
	}
	if _, err := ResourcePath("", doc, doc, "../x.png"); codeOf(err) != ErrOutside {
		t.Errorf("above the page: got %v", err)
	}
	// A style sheet in a subfolder refers to files beside itself.
	sheet := filepath.Join(filepath.Dir(doc), "css", "s.css")
	if got, err := ResourcePath("", doc, sheet, "../img/b.png"); err != nil || got != filepath.Join(filepath.Dir(doc), "img", "b.png") {
		t.Errorf("from a style sheet: %q, %v", got, err)
	}
}

func TestCheckURL(t *testing.T) {
	for _, address := range []string{"http://example.com", "https://example.com/a?b=c&d#e", " https://example.com ", "HTTPS://EXAMPLE.COM", "mailto:me@example.com"} {
		if err := CheckURL(address); err != nil {
			t.Errorf("%q: %v", address, err)
		}
	}
	for _, address := range []string{"", "file:///etc/passwd", "javascript:alert(1)", "ftp://example.com", "C:\\Windows\\calc.exe", "https://", "mailto:", "data:text/html,x", "//example.com", "\x7f", "ssh://x"} {
		if err := CheckURL(address); err == nil {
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
		if got := FileURL(in); got != want {
			t.Errorf("FileURL(%q) = %q, want %q", in, got, want)
		}
	}
}

func codeOf(err error) string {
	var pe *problem.Error
	if errors.As(err, &pe) {
		return pe.Code
	}
	return ""
}
