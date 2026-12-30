//go:build !windows && !darwin

package platform

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// tree makes a folder with a few items: a.txt, sub/b.txt, sub/deep/c.txt, and gives its path.
func tree(t *testing.T) string {
	t.Helper()
	root := t.TempDir()
	for name, text := range map[string]string{"a.txt": "A", "sub/b.txt": "B", "sub/deep/c.txt": "C"} {
		path := filepath.Join(root, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	return root
}

func content(t *testing.T, path string) string {
	t.Helper()
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	return string(data)
}

func exists(t *testing.T, path string) bool {
	t.Helper()
	_, err := os.Lstat(path)
	return err == nil
}

func TestTrashXDG(t *testing.T) {
	root := tree(t)
	data := t.TempDir() // takes the place of ~/.local/share
	first := filepath.Join(root, "a.txt")
	if err := trashXDG(first, data); err != nil {
		t.Fatal(err)
	}
	if exists(t, first) || content(t, filepath.Join(data, "Trash", "files", "a.txt")) != "A" {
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
	if content(t, filepath.Join(data, "Trash", "files", "a.txt.2")) != "second" || !exists(t, filepath.Join(data, "Trash", "info", "a.txt.2.trashinfo")) {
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
	if err := trashXDG(dir, data); err != nil || exists(t, dir) || content(t, filepath.Join(data, "Trash", "files", "sub", "deep", "c.txt")) != "C" {
		t.Errorf("a folder: %v", err)
	}
}
