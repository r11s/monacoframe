//go:build !windows && !darwin

package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestTrashXDG(t *testing.T) {
	root := tree(t)
	data := t.TempDir() // takes the place of ~/.local/share
	first := filepath.Join(root, "a.txt")
	if err := trashXDG(first, data); err != nil {
		t.Fatal(err)
	}
	if exists(first) || content(t, filepath.Join(data, "Trash", "files", "a.txt")) != "A" {
		t.Fatal("the file is in the trash")
	}
	info := content(t, filepath.Join(data, "Trash", "info", "a.txt.trashinfo"))
	if !strings.HasPrefix(info, "[Trash Info]\nPath="+first+"\nDeletionDate=") {
		t.Errorf("the info file: %q", info)
	}
	// The same name again, and a name with blanks (the path is written as in a URL).
	os.WriteFile(first, []byte("second"), 0o644)
	if err := trashXDG(first, data); err != nil {
		t.Fatal(err)
	}
	if content(t, filepath.Join(data, "Trash", "files", "a.txt.2")) != "second" || !exists(filepath.Join(data, "Trash", "info", "a.txt.2.trashinfo")) {
		t.Error("a second item with the same name has another name")
	}
	spaced := filepath.Join(root, "a b.txt")
	os.WriteFile(spaced, []byte("x"), 0o644)
	if err := trashXDG(spaced, data); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(content(t, filepath.Join(data, "Trash", "info", "a b.txt.trashinfo")), "Path="+root+"/a%20b.txt\n") {
		t.Error("blanks are written as %20")
	}
	// A folder with its content.
	dir := filepath.Join(root, "sub")
	if err := trashXDG(dir, data); err != nil || exists(dir) || content(t, filepath.Join(data, "Trash", "files", "sub", "deep", "c.txt")) != "C" {
		t.Errorf("a folder: %v", err)
	}
	// Trash is "noTrash" for the user interface when it does not work.
	t.Setenv("XDG_DATA_HOME", filepath.Join(first, "no", "folder")) // below a file: cannot be made
	if err := moveToTrash(filepath.Join(root, "gone")); err == nil {
		t.Error("an item that is not there")
	}
}
