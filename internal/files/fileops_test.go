package files

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	"monacoframe/internal/problem"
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

func TestCheckName(t *testing.T) {
	for _, name := range []string{"a.txt", ".env", "Makefile", "a b", "ä.go", "x.tar.gz"} {
		if err := CheckName(name); err != nil {
			t.Errorf("%q: %v", name, err)
		}
	}
	for _, name := range []string{"", ".", "..", "a/b", `a\b`, "a\x00b"} {
		if codeOf(CheckName(name)) != problem.BadName {
			t.Errorf("%q should be a bad name", name)
		}
	}
	if runtime.GOOS == "windows" {
		for _, name := range []string{"a:b", "a?", "a.", "a "} {
			if codeOf(CheckName(name)) != problem.BadName {
				t.Errorf("%q should be a bad name on Windows", name)
			}
		}
	}
}

func TestCreate(t *testing.T) {
	root := tree(t)
	path, err := CreateFile(root, "new.txt")
	if err != nil || path != filepath.Join(root, "new.txt") || content(t, path) != "" {
		t.Fatalf("CreateFile: %q %v", path, err)
	}
	if _, err := CreateFile(root, "new.txt"); codeOf(err) != problem.Exists {
		t.Errorf("a name that is taken: %v", err)
	}
	if _, err := CreateFile(root, "a/b"); codeOf(err) != problem.BadName {
		t.Errorf("a path as a name: %v", err)
	}
	if _, err := CreateFile(filepath.Join(root, "a.txt"), "x"); err == nil {
		t.Error("a file is no folder")
	}
	if _, err := CreateFile(filepath.Join(root, "gone"), "x"); err == nil {
		t.Error("a folder that is not there")
	}
	dir, err := CreateFolder(root, "made")
	if err != nil || !IsFolder(dir) {
		t.Fatalf("CreateFolder: %q %v", dir, err)
	}
	if _, err := CreateFolder(root, "made"); codeOf(err) != problem.Exists {
		t.Errorf("folder name taken: %v", err)
	}
	if _, err := CreateFolder(root, "a.txt"); codeOf(err) != problem.Exists {
		t.Errorf("folder name taken by a file: %v", err)
	}
}

func TestRename(t *testing.T) {
	root := tree(t)
	path, err := RenamePath(filepath.Join(root, "a.txt"), "z.txt")
	if err != nil || path != filepath.Join(root, "z.txt") || content(t, path) != "A" || exists(filepath.Join(root, "a.txt")) {
		t.Fatalf("rename: %q %v", path, err)
	}
	if same, err := RenamePath(path, "z.txt"); err != nil || same != path {
		t.Errorf("the same name changes nothing: %q %v", same, err)
	}
	if _, err := RenamePath(path, "sub"); codeOf(err) != problem.Exists {
		t.Errorf("a name that is taken: %v", err)
	}
	if _, err := RenamePath(path, "x/y"); codeOf(err) != problem.BadName {
		t.Errorf("a bad name: %v", err)
	}
	if _, err := RenamePath(filepath.Join(root, "gone"), "x"); err == nil {
		t.Error("an item that is not there")
	}
	// A folder keeps what is in it.
	dir, err := RenamePath(filepath.Join(root, "sub"), "renamed")
	if err != nil || content(t, filepath.Join(dir, "deep", "c.txt")) != "C" {
		t.Errorf("folder: %q %v", dir, err)
	}
	// Only upper and lower case: works where the two are the same name, and where they are not.
	up, err := RenamePath(path, "Z.txt")
	if err != nil || content(t, up) != "A" {
		t.Errorf("case only: %q %v", up, err)
	}
}

func TestCopyName(t *testing.T) {
	root := t.TempDir()
	for _, name := range []string{"a.txt", "a copy.txt", ".env", "dir.v1", "noext"} {
		if err := os.WriteFile(filepath.Join(root, name), nil, 0o644); err != nil {
			t.Fatal(err)
		}
	}
	for _, c := range []struct {
		name  string
		isDir bool
		want  string
	}{
		{"a.txt", false, "a copy 2.txt"},
		{"b.txt", false, "b.txt"},
		{".env", false, ".env copy"},
		{"dir.v1", true, "dir.v1 copy"},
		{"noext", false, "noext copy"},
	} {
		if got := copyName(root, c.name, c.isDir); got != c.want {
			t.Errorf("copyName(%q) = %q, want %q", c.name, got, c.want)
		}
	}
}

func TestCopy(t *testing.T) {
	root := tree(t)
	// Into the same folder: another name.
	copy1, err := CopyInto(filepath.Join(root, "a.txt"), root)
	if err != nil || filepath.Base(copy1) != "a copy.txt" || content(t, copy1) != "A" {
		t.Fatalf("copy in the same folder: %q %v", copy1, err)
	}
	copy2, _ := CopyInto(filepath.Join(root, "a.txt"), root)
	if filepath.Base(copy2) != "a copy 2.txt" {
		t.Errorf("second copy: %q", copy2)
	}
	// A folder with everything in it, into another folder, with the same name.
	other := t.TempDir()
	dir, err := CopyInto(filepath.Join(root, "sub"), other)
	if err != nil || filepath.Base(dir) != "sub" || content(t, filepath.Join(dir, "deep", "c.txt")) != "C" || content(t, filepath.Join(dir, "b.txt")) != "B" {
		t.Fatalf("copy of a folder: %q %v", dir, err)
	}
	if content(t, filepath.Join(root, "sub", "b.txt")) != "B" {
		t.Error("the original is still there")
	}
	// The rights are kept.
	if runtime.GOOS != "windows" {
		script := filepath.Join(root, "run.sh")
		os.WriteFile(script, []byte("#!/bin/sh\n"), 0o755)
		c, err := CopyInto(script, other)
		if info, serr := os.Stat(c); err != nil || serr != nil || info.Mode().Perm() != 0o755 {
			t.Errorf("rights of the copy: %v %v", err, serr)
		}
	}
	// Not into itself (or below it), not an item that is gone.
	if _, err := CopyInto(filepath.Join(root, "sub"), filepath.Join(root, "sub", "deep")); codeOf(err) != problem.Inside {
		t.Errorf("a folder into itself: %v", err)
	}
	if _, err := CopyInto(filepath.Join(root, "sub"), filepath.Join(root, "sub")); codeOf(err) != problem.Inside {
		t.Errorf("a folder into the same folder as itself: %v", err)
	}
	if _, err := CopyInto(filepath.Join(root, "gone"), other); err == nil {
		t.Error("an item that is not there")
	}
}

func TestMove(t *testing.T) {
	root := tree(t)
	other := t.TempDir()
	path, err := MoveInto(filepath.Join(root, "a.txt"), other)
	if err != nil || path != filepath.Join(other, "a.txt") || content(t, path) != "A" || exists(filepath.Join(root, "a.txt")) {
		t.Fatalf("move: %q %v", path, err)
	}
	if same, err := MoveInto(path, other); err != nil || same != path {
		t.Errorf("into the same folder changes nothing: %q %v", same, err)
	}
	os.WriteFile(filepath.Join(root, "a.txt"), []byte("again"), 0o644)
	if _, err := MoveInto(filepath.Join(root, "a.txt"), other); codeOf(err) != problem.Exists {
		t.Errorf("a name that is taken: %v", err)
	}
	if content(t, filepath.Join(root, "a.txt")) != "again" || content(t, path) != "A" {
		t.Error("nothing is overwritten")
	}
	dir, err := MoveInto(filepath.Join(root, "sub"), other)
	if err != nil || content(t, filepath.Join(dir, "deep", "c.txt")) != "C" || exists(filepath.Join(root, "sub")) {
		t.Errorf("a folder: %q %v", dir, err)
	}
	if _, err := MoveInto(dir, filepath.Join(dir, "deep")); codeOf(err) != problem.Inside {
		t.Errorf("a folder into itself: %v", err)
	}
}

func TestRemove(t *testing.T) {
	root := tree(t)
	if err := RemovePath(filepath.Join(root, "a.txt")); err != nil || exists(filepath.Join(root, "a.txt")) {
		t.Errorf("file: %v", err)
	}
	if err := RemovePath(filepath.Join(root, "sub")); err != nil || exists(filepath.Join(root, "sub")) {
		t.Errorf("folder: %v", err)
	}
	if err := RemovePath(filepath.VolumeName(root) + string(filepath.Separator)); codeOf(err) != problem.BadName {
		t.Errorf("the root of a drive: %v", err)
	}
	// A link is removed, not what it points to.
	if runtime.GOOS != "windows" {
		target := tree(t)
		link := filepath.Join(root, "link")
		if err := os.Symlink(target, link); err != nil {
			t.Fatal(err)
		}
		if err := RemovePath(link); err != nil || exists(link) || !exists(filepath.Join(target, "a.txt")) {
			t.Errorf("link: %v", err)
		}
	}
}

func TestWithin(t *testing.T) {
	root := tree(t)
	sub := filepath.Join(root, "sub")
	for _, c := range []struct {
		path, dir string
		want      bool
	}{
		{sub, sub, true},
		{filepath.Join(sub, "deep"), sub, true},
		{root, sub, false},
		{filepath.Join(root, "a.txt"), sub, false},
		{filepath.Join(root, "sub2"), sub, false}, // not a folder below, only the same start
	} {
		if got := within(c.path, c.dir); got != c.want {
			t.Errorf("within(%s, %s) = %v", strings.TrimPrefix(c.path, root), strings.TrimPrefix(c.dir, root), got)
		}
	}
}
