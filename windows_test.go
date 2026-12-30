package main

import (
	"os"
	"path/filepath"
	"reflect"
	"testing"

	"monacoframe/internal/store"
)

func TestCascade(t *testing.T) {
	got := cascade(store.WindowState{X: 100, Y: 50, Width: 900, Height: 600, Maximised: true})
	want := store.WindowState{X: 100 + cascadeStep, Y: 50 + cascadeStep, Width: 900, Height: 600}
	if got != want {
		t.Errorf("cascade: %+v, want %+v", got, want)
	}
}

func TestSplitArgs(t *testing.T) {
	dir := t.TempDir()
	sub := filepath.Join(dir, "site")
	other := filepath.Join(dir, "other")
	os.Mkdir(sub, 0o755)
	os.Mkdir(other, 0o755)
	file := filepath.Join(dir, "a.txt")
	os.WriteFile(file, []byte("x"), 0o644)

	folder, files := splitArgs([]string{"site", "a.txt", "other", "", "-psn_0_12345", "missing.txt"}, dir)
	if folder != sub {
		t.Errorf("folder %q, want %q (the first one)", folder, sub)
	}
	want := []string{file, filepath.Join(dir, "missing.txt")}
	if !reflect.DeepEqual(files, want) {
		t.Errorf("files %v, want %v", files, want)
	}
	if folder, files := splitArgs(nil, dir); folder != "" || len(files) != 0 {
		t.Errorf("no arguments: %q %v", folder, files)
	}
	// Absolute paths stay as they are, with or without a working folder.
	if folder, files := splitArgs([]string{other, file}, "/elsewhere"); folder != other || len(files) != 1 || files[0] != file {
		t.Errorf("absolute: %q %v", folder, files)
	}
}

func TestSameFolderPath(t *testing.T) {
	dir := t.TempDir()
	sub := filepath.Join(dir, "a")
	os.Mkdir(sub, 0o755)
	if !sameFolderPath(sub, sub+string(filepath.Separator)) || !sameFolderPath(sub, filepath.Join(dir, ".", "a")) {
		t.Error("the same folder, written differently")
	}
	if sameFolderPath(sub, dir) || sameFolderPath("", "") || sameFolderPath(sub, "") {
		t.Error("different folders, or none")
	}
}

func TestWebFolderPerWindow(t *testing.T) {
	s := newWebService()
	s.setWindowFolder(1, "/one")
	s.setWindowFolder(2, "/two")
	if got := s.webFolder(); got != "/two" {
		t.Errorf("the folder opened last is the web folder: %q", got)
	}
	// A call without a window changes nothing.
	s.activate(t.Context())
	if got := s.webFolder(); got != "/two" {
		t.Errorf("call without window: %q", got)
	}
	s.forgetWindow(2)
	s.mu.Lock()
	_, known := s.folders[2]
	s.mu.Unlock()
	if known {
		t.Error("closed window still known")
	}
}
