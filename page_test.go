package main

import (
	"os"
	"path/filepath"
	"testing"

	"monacoframe/internal/page"
)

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
	if got := s.PageResource(doc, doc, "../x.png", dir); got.Err != page.ErrOutside {
		t.Errorf("outside: got %+v", got)
	}
	big := filepath.Join(dir, "big.png")
	if err := os.WriteFile(big, make([]byte, page.MaxResource+1), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := s.PageResource(doc, doc, "big.png", dir); got.Err != page.ErrResourceBig {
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
