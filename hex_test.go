package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestBinaryResult(t *testing.T) {
	path := filepath.Join(t.TempDir(), "f.bin")
	if err := os.WriteFile(path, make([]byte, 1234), 0o644); err != nil {
		t.Fatal(err)
	}
	res := binaryResult(path)
	if res.Err != "" || !res.Binary || res.Size != 1234 || res.Name != "f.bin" || !filepath.IsAbs(res.Path) {
		t.Errorf("unexpected: %+v", res)
	}
	if res := binaryResult(filepath.Join(t.TempDir(), "none")); res.Err == "" {
		t.Errorf("missing file: want an error")
	}
}
