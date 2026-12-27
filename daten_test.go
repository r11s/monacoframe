package main

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

// project makes <temp>/proj/.monacoframe/<folder>/<file> with a text and gives the path of the file.
func project(t *testing.T, folder, file, text string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "proj", ".monacoframe", folder, file)
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(text), 0o644); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestValidDatenName(t *testing.T) {
	good := []string{"kunden", "a", "a-b", "k2", "9", "con-x", strings.Repeat("x", 50)}
	bad := []string{"", "Kunden", "a_b", "a--b", "-a", "a-", "a b", "kündigung", "con", "nul", "com1", "lpt9", "a.b", strings.Repeat("x", 51)}
	for _, name := range good {
		if !validDatenName(name) {
			t.Errorf("%q should be a name", name)
		}
	}
	for _, name := range bad {
		if validDatenName(name) {
			t.Errorf("%q should not be a name", name)
		}
	}
}

func TestReadDaten(t *testing.T) {
	s := &FileService{}
	path := project(t, "tabellen", "kunden.tabelle.json", "\ufeff{\"api\": 1}\n")
	got := s.ReadDaten(path)
	if got.Err != "" || got.Text != "{\"api\": 1}\n" || !got.BOM {
		t.Errorf("read: %+v", got)
	}
	// Unlike ReadFile it leaves the folder of the next dialog alone.
	if s.lastDir != "" {
		t.Errorf("lastDir was set: %q", s.lastDir)
	}
	for _, c := range []struct{ folder, file string }{
		{"daten", "x.daten.json"}, {"abfragen", "x.abfrage.json"}, {"formulare", "x.formular.json"}, {"vorlagen", "x.vorlage.json"},
	} {
		if got := s.ReadDaten(project(t, c.folder, c.file, "{}")); got.Err != "" {
			t.Errorf("%s/%s: %+v", c.folder, c.file, got)
		}
	}
}

func TestReadDatenMissing(t *testing.T) {
	s := &FileService{}
	path := project(t, "tabellen", "kunden.tabelle.json", "{}")
	home := filepath.Dir(filepath.Dir(path))
	// No file in a folder that is there, and no folder at all: "missing", not an error of the system.
	for name, missing := range map[string]string{
		"no file":   filepath.Join(home, "tabellen", "andere.tabelle.json"),
		"no folder": filepath.Join(home, "daten", "kunden.daten.json"),
	} {
		if got := s.ReadDaten(missing); got.Err != errMissing || got.Name != filepath.Base(missing) {
			t.Errorf("%s: %+v", name, got)
		}
	}
	// A path that is not allowed stays an error, whether the file is there or not.
	if got := s.ReadDaten(filepath.Join(home, "tabellen", "Gross.tabelle.json")); got.Err == "" || got.Err == errMissing {
		t.Errorf("a name that is not allowed: %+v", got)
	}
}

func TestReadDatenRefuses(t *testing.T) {
	s := &FileService{}
	other := t.TempDir()
	cases := map[string]string{
		"wrong ending":     project(t, "tabellen", "kunden.daten.json", "{}"),
		"wrong folder":     project(t, "sonst", "kunden.tabelle.json", "{}"),
		"upper case":       project(t, "tabellen", "Kunden.tabelle.json", "{}"),
		"underscore":       project(t, "tabellen", "ab_c.tabelle.json", "{}"),
		"device name":      project(t, "tabellen", "nul.tabelle.json", "{}"),
		"no name":          project(t, "tabellen", ".tabelle.json", "{}"),
		"not .monacoframe": filepath.Join(other, "x", "tabellen", "a.tabelle.json"),
		"relative":         filepath.Join("proj", ".monacoframe", "tabellen", "a.tabelle.json"),
		"outside by ..":    filepath.Join(project(t, "tabellen", "a.tabelle.json", "{}"), "..", "..", "..", "x.txt"),
	}
	for name, path := range cases {
		if got := s.ReadDaten(path); got.Err == "" {
			t.Errorf("%s: read %q: %+v", name, path, got)
		}
	}
	// Not valid text: the same errors as for a file that is opened.
	if got := s.ReadDaten(project(t, "daten", "bin.daten.json", "a\x00b")); got.Err != errBinary {
		t.Errorf("binary: %+v", got)
	}
	if got := s.ReadDaten(project(t, "daten", "latin.daten.json", "caf\xe9")); got.Err != errNotUTF8 {
		t.Errorf("not utf-8: %+v", got)
	}
	// A missing file is an error (the interface says the table does not exist).
	missing := filepath.Join(filepath.Dir(project(t, "tabellen", "da.tabelle.json", "{}")), "fehlt.tabelle.json")
	if got := s.ReadDaten(missing); got.Err == "" {
		t.Errorf("missing file was read: %+v", got)
	}
}

func TestReadDatenLinks(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("links need a right on Windows")
	}
	s := &FileService{}
	// .monacoframe is a link to a folder somewhere else: not used.
	elsewhere := t.TempDir()
	if err := os.MkdirAll(filepath.Join(elsewhere, "tabellen"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(elsewhere, "tabellen", "a.tabelle.json"), []byte("{}"), 0o644); err != nil {
		t.Fatal(err)
	}
	proj := filepath.Join(t.TempDir(), "proj")
	if err := os.MkdirAll(proj, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(elsewhere, filepath.Join(proj, ".monacoframe")); err != nil {
		t.Skip("no links here:", err)
	}
	if got := s.ReadDaten(filepath.Join(proj, ".monacoframe", "tabellen", "a.tabelle.json")); got.Err != errOutside {
		t.Errorf("link as .monacoframe: %+v", got)
	}
	// A folder inside it is a link.
	real := t.TempDir()
	if err := os.WriteFile(filepath.Join(real, "a.tabelle.json"), []byte("{}"), 0o644); err != nil {
		t.Fatal(err)
	}
	proj2 := filepath.Join(t.TempDir(), "proj", ".monacoframe")
	if err := os.MkdirAll(proj2, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(real, filepath.Join(proj2, "tabellen")); err != nil {
		t.Skip("no links here:", err)
	}
	if got := s.ReadDaten(filepath.Join(proj2, "tabellen", "a.tabelle.json")); got.Err != errOutside {
		t.Errorf("link as folder: %+v", got)
	}
}
