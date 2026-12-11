package main

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"testing"
)

func write(t *testing.T, name string, data []byte) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), name)
	if err := os.WriteFile(path, data, 0o644); err != nil {
		t.Fatal(err)
	}
	return path
}

func codeOf(err error) string {
	var ce *CodeError
	if errors.As(err, &ce) {
		return ce.Code
	}
	return ""
}

func TestReadPlain(t *testing.T) {
	doc, err := readDocument(write(t, "a.txt", []byte("héllo\r\nwelt\n")))
	if err != nil {
		t.Fatal(err)
	}
	if doc.Text != "héllo\r\nwelt\n" || doc.BOM || doc.Name != "a.txt" {
		t.Errorf("unexpected: %+v", doc)
	}
}

func TestReadBOM(t *testing.T) {
	doc, err := readDocument(write(t, "a.txt", append(bytes.Clone(bom), "abc"...)))
	if err != nil {
		t.Fatal(err)
	}
	if doc.Text != "abc" || !doc.BOM {
		t.Errorf("unexpected: %+v", doc)
	}
}

func TestReadErrors(t *testing.T) {
	big := write(t, "big.txt", bytes.Repeat([]byte("x"), 100))
	old := maxSize
	maxSize = 50
	defer func() { maxSize = old }()
	cases := map[string]struct {
		path string
		code string
	}{
		"folder":    {t.TempDir(), errIsDir},
		"too large": {big, errTooLarge},
		"binary":    {write(t, "b.bin", []byte{'a', 0, 'b'}), errBinary},
		"latin1":    {write(t, "l.txt", []byte{'a', 0xE9, 'b'}), errNotUTF8},
		"utf16":     {write(t, "u.txt", []byte{0xFF, 0xFE, 'a', 0}), errBinary},
	}
	for name, c := range cases {
		_, err := readDocument(c.path)
		if got := codeOf(err); got != c.code {
			t.Errorf("%s: code %q, want %q (err %v)", name, got, c.code, err)
		}
	}
	if _, err := readDocument(filepath.Join(t.TempDir(), "missing")); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("missing file: %v", err)
	}
}

func TestRoundTrip(t *testing.T) {
	path := filepath.Join(t.TempDir(), "new.txt")
	for _, withBOM := range []bool{false, true} {
		text := "zeile 1\r\nzeile 2 ä€\r\n"
		if err := writeDocument(path, text, withBOM); err != nil {
			t.Fatal(err)
		}
		doc, err := readDocument(path)
		if err != nil {
			t.Fatal(err)
		}
		if doc.Text != text || doc.BOM != withBOM {
			t.Errorf("bom=%v: got %+v", withBOM, doc)
		}
	}
}

func TestWriteLeavesNoTempFiles(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "a.txt")
	for i := 0; i < 3; i++ {
		if err := writeDocument(path, "x", false); err != nil {
			t.Fatal(err)
		}
	}
	entries, _ := os.ReadDir(dir)
	if len(entries) != 1 {
		t.Errorf("%d entries in folder, want 1", len(entries))
	}
}

func TestWriteKeepsMode(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("no unix modes")
	}
	path := write(t, "run.sh", []byte("old"))
	os.Chmod(path, 0o755)
	if err := writeDocument(path, "new", false); err != nil {
		t.Fatal(err)
	}
	info, _ := os.Stat(path)
	if info.Mode().Perm() != 0o755 {
		t.Errorf("mode %v", info.Mode().Perm())
	}
}

func TestWriteFollowsLink(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("links need rights")
	}
	dir := t.TempDir()
	target := filepath.Join(dir, "target.txt")
	link := filepath.Join(dir, "link.txt")
	os.WriteFile(target, []byte("old"), 0o644)
	if err := os.Symlink(target, link); err != nil {
		t.Skip(err)
	}
	if err := writeDocument(link, "new", false); err != nil {
		t.Fatal(err)
	}
	if info, _ := os.Lstat(link); info.Mode()&os.ModeSymlink == 0 {
		t.Error("the link was replaced by a file")
	}
	if data, _ := os.ReadFile(target); string(data) != "new" {
		t.Errorf("target: %q", data)
	}
}

func TestWriteReadOnlyAndFolder(t *testing.T) {
	if runtime.GOOS != "windows" {
		path := write(t, "ro.txt", []byte("old"))
		os.Chmod(path, 0o444)
		if got := codeOf(writeDocument(path, "new", false)); got != errReadOnly {
			t.Errorf("read-only: %q", got)
		}
	}
	if got := codeOf(writeDocument(t.TempDir(), "x", false)); got != errIsDir {
		t.Errorf("folder: %q", got)
	}
}

func names(entries []Entry) []string {
	var out []string
	for _, e := range entries {
		n := e.Name
		if e.Dir {
			n += "/"
		}
		out = append(out, n)
	}
	return out
}

func TestListDirectory(t *testing.T) {
	dir := t.TempDir()
	for _, d := range []string{"src", "Docs", ".git", "node_modules", ".github"} {
		os.Mkdir(filepath.Join(dir, d), 0o755)
	}
	for _, f := range []string{"b.txt", "A.txt", "a.md", ".gitignore", ".DS_Store"} {
		os.WriteFile(filepath.Join(dir, f), []byte("x"), 0o644)
	}
	entries, err := listDirectory(dir)
	if err != nil {
		t.Fatal(err)
	}
	want := []string{".github/", "Docs/", "src/", ".gitignore", "a.md", "A.txt", "b.txt"}
	got := names(entries)
	if len(got) != len(want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("got %v, want %v", got, want)
		}
	}
	if entries[0].Path != filepath.Join(dir, ".github") {
		t.Errorf("path %q", entries[0].Path)
	}
}

func TestListDirectoryLinks(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("links need rights")
	}
	dir := t.TempDir()
	os.Mkdir(filepath.Join(dir, "real"), 0o755)
	os.WriteFile(filepath.Join(dir, "f.txt"), []byte("x"), 0o644)
	os.Symlink(filepath.Join(dir, "real"), filepath.Join(dir, "linkdir"))
	os.Symlink(filepath.Join(dir, "f.txt"), filepath.Join(dir, "linkfile"))
	os.Symlink(filepath.Join(dir, "nowhere"), filepath.Join(dir, "broken"))
	entries, err := listDirectory(dir)
	if err != nil {
		t.Fatal(err)
	}
	got := names(entries)
	want := []string{"linkdir/", "real/", "f.txt", "linkfile"}
	if len(got) != len(want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("got %v, want %v", got, want)
		}
	}
}

func TestListDirectoryErrors(t *testing.T) {
	if _, err := listDirectory(write(t, "f.txt", []byte("x"))); err == nil {
		t.Error("a file is not a folder")
	}
	if _, err := listDirectory(filepath.Join(t.TempDir(), "missing")); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("missing: %v", err)
	}
}
