package main

import (
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func TestThemesMissingFolder(t *testing.T) {
	dir := filepath.Join(t.TempDir(), ".monacoframe", "themes")
	s := &FileService{themesDir: dir}
	got := s.ThemeFiles()
	if got.Err != "" || len(got.Files) != 0 || got.Dir != dir {
		t.Fatalf("missing folder: %+v", got)
	}
	if _, err := os.Stat(dir); err == nil {
		t.Fatal("reading must not make the folder")
	}
	if got := (&FileService{}).ThemeFiles(); got.Dir != "" || len(got.Files) != 0 {
		t.Fatalf("no folder known: %+v", got)
	}
}

func TestCreateThemeMakesFoldersAndNeverReplaces(t *testing.T) {
	dir := filepath.Join(t.TempDir(), ".monacoframe", "themes")
	s := &FileService{themesDir: dir}
	r := s.CreateTheme("vim", "desert-own.json", "{\"a\":1}\n")
	if r.Err != "" || r.Path != filepath.Join(dir, "vim", "desert-own.json") {
		t.Fatalf("create: %+v", r)
	}
	if data, _ := os.ReadFile(r.Path); string(data) != "{\"a\":1}\n" {
		t.Fatalf("content: %q", data)
	}
	if again := s.CreateTheme("vim", "desert-own.json", "other"); again.Err != errExists {
		t.Fatalf("second time: %+v", again)
	}
	if data, _ := os.ReadFile(r.Path); string(data) != "{\"a\":1}\n" {
		t.Fatalf("the file was replaced: %q", data)
	}
	// The other kind has its own folder.
	if r := s.CreateTheme("monaco", "desert-own.json", "{}"); r.Err != "" {
		t.Fatalf("monaco: %+v", r)
	}
	got := s.ThemeFiles()
	if len(got.Files) != 2 || got.Files[0].Kind != "vim" || got.Files[1].Kind != "monaco" {
		t.Fatalf("list: %+v", got.Files)
	}
}

func TestCreateThemeRefusesBadNames(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "themes")
	s := &FileService{themesDir: dir}
	for _, c := range []struct{ kind, file string }{
		{"other", "a.json"}, {"vim", "a.txt"}, {"vim", "../a.json"}, {"vim", "sub/a.json"},
		{"vim", ".json"}, {"vim", ".hidden.json"}, {"vim", ""}, {"", "a.json"}, {"vim", `a\b.json`},
	} {
		if r := s.CreateTheme(c.kind, c.file, "{}"); r.Err != errBadName {
			t.Errorf("%q %q: %+v", c.kind, c.file, r)
		}
	}
	if r := s.CreateTheme("vim", "big.json", strings.Repeat("x", maxThemeBytes+1)); r.Err != errTooLarge {
		t.Errorf("too large: %+v", r)
	}
	if _, err := os.Stat(dir); err == nil {
		entries, _ := os.ReadDir(filepath.Join(dir, "vim"))
		if len(entries) != 0 {
			t.Errorf("a refused file left something: %v", entries)
		}
	}
	if r := (&FileService{}).CreateTheme("vim", "a.json", "{}"); r.Err == "" {
		t.Error("without a home folder it must fail")
	}
}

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
	write("huge.json", strings.Repeat(" ", maxThemeBytes+1))
	got := listThemes(dir)
	names := []string{}
	byName := map[string]ThemeFile{}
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
	if byName["bad.json"].Err != errNotUTF8 || byName["huge.json"].Err != errTooLarge {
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
	for i := 0; i < maxThemeFiles+5; i++ {
		if err := os.WriteFile(filepath.Join(monaco, fmt.Sprintf("t%03d.json", i)), []byte("{}"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	got := listThemes(dir)
	if len(got.Files) != maxThemeFiles || !got.Cut {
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
	got = listThemes(dir)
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
