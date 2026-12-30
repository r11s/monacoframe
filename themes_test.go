package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"monacoframe/internal/problem"
	"monacoframe/internal/themes"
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
	if again := s.CreateTheme("vim", "desert-own.json", "other"); again.Err != problem.Exists {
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
		if r := s.CreateTheme(c.kind, c.file, "{}"); r.Err != problem.BadName {
			t.Errorf("%q %q: %+v", c.kind, c.file, r)
		}
	}
	if r := s.CreateTheme("vim", "big.json", strings.Repeat("x", themes.MaxBytes+1)); r.Err != problem.TooLarge {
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
