package files

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	"monacoframe/internal/problem"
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
	var ce *problem.Error
	if errors.As(err, &ce) {
		return ce.Code
	}
	return ""
}

func TestReadPlain(t *testing.T) {
	doc, err := ReadDocument(write(t, "a.txt", []byte("héllo\r\nwelt\n")))
	if err != nil {
		t.Fatal(err)
	}
	if doc.Text != "héllo\r\nwelt\n" || doc.BOM || doc.Name != "a.txt" {
		t.Errorf("unexpected: %+v", doc)
	}
}

func TestReadBOM(t *testing.T) {
	doc, err := ReadDocument(write(t, "a.txt", append(bytes.Clone(bom), "abc"...)))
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
		"folder":    {t.TempDir(), problem.IsDir},
		"too large": {big, problem.TooLarge},
		"binary":    {write(t, "b.bin", []byte{'a', 0, 'b'}), problem.Binary},
		"latin1":    {write(t, "l.txt", []byte{'a', 0xE9, 'b'}), problem.NotUTF8},
		"utf16":     {write(t, "u.txt", []byte{0xFF, 0xFE, 'a', 0}), problem.Binary},
	}
	for name, c := range cases {
		_, err := ReadDocument(c.path)
		if got := codeOf(err); got != c.code {
			t.Errorf("%s: code %q, want %q (err %v)", name, got, c.code, err)
		}
	}
	if _, err := ReadDocument(filepath.Join(t.TempDir(), "missing")); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("missing file: %v", err)
	}
}

func TestRoundTrip(t *testing.T) {
	path := filepath.Join(t.TempDir(), "new.txt")
	for _, withBOM := range []bool{false, true} {
		text := "zeile 1\r\nzeile 2 ä€\r\n"
		if err := WriteDocument(path, text, withBOM); err != nil {
			t.Fatal(err)
		}
		doc, err := ReadDocument(path)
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
		if err := WriteDocument(path, "x", false); err != nil {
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
	if err := WriteDocument(path, "new", false); err != nil {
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
	if err := WriteDocument(link, "new", false); err != nil {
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
		if got := codeOf(WriteDocument(path, "new", false)); got != problem.ReadOnly {
			t.Errorf("read-only: %q", got)
		}
	}
	if got := codeOf(WriteDocument(t.TempDir(), "x", false)); got != problem.IsDir {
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
	entries, err := ListDirectory(dir)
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
	entries, err := ListDirectory(dir)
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
	if _, err := ListDirectory(write(t, "f.txt", []byte("x"))); err == nil {
		t.Error("a file is not a folder")
	}
	if _, err := ListDirectory(filepath.Join(t.TempDir(), "missing")); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("missing: %v", err)
	}
}

func TestStampAndCheckUnchanged(t *testing.T) {
	path := write(t, "a.txt", []byte("eins\n"))
	doc, err := ReadDocument(path)
	if err != nil || doc.Stamp == "" {
		t.Fatalf("read: %+v %v", doc, err)
	}
	if err := CheckUnchanged(path, doc.Stamp); err != nil {
		t.Errorf("unchanged file: %v", err)
	}
	// Touched, content the same: no problem.
	os.Chtimes(path, time.Now().Add(time.Hour), time.Now().Add(time.Hour))
	if err := CheckUnchanged(path, doc.Stamp); err != nil {
		t.Errorf("touched file: %v", err)
	}
	// Changed by someone else.
	os.WriteFile(path, []byte("zwei\n"), 0o644)
	if got := codeOf(CheckUnchanged(path, doc.Stamp)); got != problem.Changed {
		t.Errorf("changed file: code %q", got)
	}
	// No stamp, gone file: no reason to refuse.
	if err := CheckUnchanged(path, ""); err != nil {
		t.Errorf("no stamp: %v", err)
	}
	if err := CheckUnchanged(filepath.Join(t.TempDir(), "gone"), doc.Stamp); err != nil {
		t.Errorf("gone file: %v", err)
	}
}

func TestStampAfterWriteMatchesRead(t *testing.T) {
	path := filepath.Join(t.TempDir(), "w.txt")
	for _, withBOM := range []bool{false, true} {
		text := "zeile\r\nzwei ä\r\n"
		if err := WriteDocument(path, text, withBOM); err != nil {
			t.Fatal(err)
		}
		doc, err := ReadDocument(path)
		if err != nil {
			t.Fatal(err)
		}
		if doc.Stamp != StampOf(EncodeText(text, withBOM)) {
			t.Errorf("bom=%v: stamp of what was written differs from the stamp of what is read", withBOM)
		}
	}
}

func TestListFiles(t *testing.T) {
	root := t.TempDir()
	write := func(rel string) {
		full := filepath.Join(root, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(full, []byte("x"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	for _, rel := range []string{"a.go", "src/b.go", "src/deep/c.txt", ".git/config", "node_modules/m/index.js", "src/node_modules/x.js", "empty/.keep"} {
		write(rel)
	}
	if err := os.MkdirAll(filepath.Join(root, "emptydir"), 0o755); err != nil {
		t.Fatal(err)
	}
	files, cut, err := ListFiles(root, 100)
	if err != nil || cut {
		t.Fatalf("err %v cut %v", err, cut)
	}
	want := []string{"a.go", "empty/.keep", "src/b.go", "src/deep/c.txt"}
	if strings.Join(files, "|") != strings.Join(want, "|") {
		t.Fatalf("got %v, want %v", files, want)
	}

	// The limit cuts the list off and says so.
	files, cut, err = ListFiles(root, 2)
	if err != nil || !cut || len(files) != 2 {
		t.Fatalf("limit: %v %v %v", files, cut, err)
	}

	// A file is not a folder; a missing folder is an error.
	if _, _, err := ListFiles(filepath.Join(root, "a.go"), 10); err == nil {
		t.Fatal("file as folder: no error")
	}
	if _, _, err := ListFiles(filepath.Join(root, "nothing"), 10); err == nil {
		t.Fatal("missing folder: no error")
	}
}

func TestListFilesLinks(t *testing.T) {
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "real.txt"), []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(filepath.Join(root, "dir"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(filepath.Join(root, "real.txt"), filepath.Join(root, "link.txt")); err != nil {
		t.Skip("no symlinks here:", err)
	}
	// A link to a folder (a loop) and a broken link are not followed.
	_ = os.Symlink(root, filepath.Join(root, "dir", "loop"))
	_ = os.Symlink(filepath.Join(root, "gone"), filepath.Join(root, "broken"))
	files, _, err := ListFiles(root, 100)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Join(files, "|") != "link.txt|real.txt" {
		t.Fatalf("got %v", files)
	}
}
