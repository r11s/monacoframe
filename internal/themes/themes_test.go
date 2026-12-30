package themes

import (
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	"monacoframe/internal/problem"
)

func TestListThemesFilters(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "themes")
	vim := filepath.Join(dir, "vim")
	if err := os.MkdirAll(filepath.Join(vim, "folder.json"), 0o755); err != nil {
		t.Fatal(err)
	}
	write := func(name, text string) {
		if err := os.WriteFile(filepath.Join(vim, name), []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	write("b.json", "{}")
	write("A.JSON", "{}")
	write("note.txt", "x")
	write(".hidden.json", "{}")
	write("bom.json", "\xef\xbb\xbf{\"x\":1}")
	write("bad.json", "\xff\xfe")
	write("huge.json", strings.Repeat(" ", MaxBytes+1))
	got := List(dir)
	names := []string{}
	byName := map[string]File{}
	for _, f := range got.Files {
		names = append(names, f.File)
		byName[f.File] = f
	}
	if fmt.Sprint(names) != "[A.JSON b.json bad.json bom.json huge.json]" {
		t.Fatalf("files: %v", names)
	}
	if byName["bom.json"].Text != "{\"x\":1}" {
		t.Errorf("BOM: %q", byName["bom.json"].Text)
	}
	if byName["bad.json"].Err != problem.NotUTF8 || byName["huge.json"].Err != problem.TooLarge {
		t.Errorf("errors: %+v %+v", byName["bad.json"], byName["huge.json"])
	}
	if byName["b.json"].Err != "" || byName["b.json"].Kind != "vim" || byName["b.json"].Path != filepath.Join(vim, "b.json") {
		t.Errorf("b.json: %+v", byName["b.json"])
	}
}

func TestListThemesLimitAndLinks(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "themes")
	monaco := filepath.Join(dir, "monaco")
	if err := os.MkdirAll(monaco, 0o755); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < MaxFiles+5; i++ {
		if err := os.WriteFile(filepath.Join(monaco, fmt.Sprintf("t%03d.json", i)), []byte("{}"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	got := List(dir)
	if len(got.Files) != MaxFiles || !got.Cut {
		t.Fatalf("limit: %d files, cut %v", len(got.Files), got.Cut)
	}
	if runtime.GOOS == "windows" {
		return // links need rights there
	}
	other := filepath.Join(t.TempDir(), "elsewhere.json")
	os.WriteFile(other, []byte("{\"linked\":true}"), 0o644)
	vim := filepath.Join(dir, "vim")
	os.MkdirAll(vim, 0o755)
	if err := os.Symlink(other, filepath.Join(vim, "link.json")); err != nil {
		t.Skip(err)
	}
	os.Symlink(filepath.Join(vim, "nothing"), filepath.Join(vim, "broken.json"))
	got = List(dir)
	found := false
	for _, f := range got.Files {
		if f.File == "broken.json" {
			t.Error("a broken link is no file")
		}
		if f.File == "link.json" {
			found = f.Text == "{\"linked\":true}"
		}
	}
	if !found {
		t.Error("a link to a file is followed")
	}
}
