// fileops.go: what the context menu of the file tree does to files and folders: make, rename, copy, move, delete.
// The parts that differ between the systems (the trash) are in internal/platform.

package files

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"

	"monacoframe/internal/platform"
	"monacoframe/internal/problem"
)

// CheckName tells if the text can be the name of a file or folder here: not empty, not "." or "..",
// no separator. (A name with a "/" would mean a path; the user types one name at a time.)
// Windows is stricter about some characters and about a dot or blank at the end.
func CheckName(name string) error {
	bad := name == "" || name == "." || name == ".." || strings.ContainsAny(name, "/\\\x00")
	if !bad && runtime.GOOS == "windows" {
		bad = strings.ContainsAny(name, `<>:"|?*`) || strings.TrimRight(name, " .") != name
		for _, r := range name {
			bad = bad || r < 32
		}
	}
	if bad {
		return problem.New(problem.BadName, name)
	}
	return nil
}

// IsFolder: does the path name an existing folder?
func IsFolder(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.IsDir()
}

func exists(path string) bool {
	_, err := os.Lstat(path)
	return err == nil
}

// folderOf makes sure that dir is a folder; it gives its full path.
func folderOf(dir string) (string, error) {
	dir, err := filepath.Abs(dir)
	if err != nil {
		return "", err
	}
	info, err := os.Stat(dir)
	if err != nil {
		return "", err
	}
	if !info.IsDir() {
		return "", fmt.Errorf("%s is not a folder", filepath.Base(dir))
	}
	return dir, nil
}

// CreateFile makes an empty file in a folder. A name that is taken gives "exists".
func CreateFile(dir, name string) (string, error) {
	if err := CheckName(name); err != nil {
		return "", err
	}
	dir, err := folderOf(dir)
	if err != nil {
		return "", err
	}
	path := filepath.Join(dir, name)
	file, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err != nil {
		if errors.Is(err, fs.ErrExist) {
			return "", problem.New(problem.Exists, name)
		}
		return "", err
	}
	return path, file.Close()
}

// CreateFolder makes a folder in a folder.
func CreateFolder(dir, name string) (string, error) {
	if err := CheckName(name); err != nil {
		return "", err
	}
	dir, err := folderOf(dir)
	if err != nil {
		return "", err
	}
	path := filepath.Join(dir, name)
	if err := os.Mkdir(path, 0o755); err != nil {
		if errors.Is(err, fs.ErrExist) {
			return "", problem.New(problem.Exists, name)
		}
		return "", err
	}
	return path, nil
}

// RenamePath gives a file or folder another name (in the same folder). A name that is taken
// gives "exists"; a change of upper and lower case only is allowed (on systems that do not tell
// the two apart, the new name "is" the old file).
func RenamePath(path, name string) (string, error) {
	if err := CheckName(name); err != nil {
		return "", err
	}
	path, err := filepath.Abs(path)
	if err != nil {
		return "", err
	}
	target := filepath.Join(filepath.Dir(path), name)
	if target == path {
		return path, nil
	}
	old, err := os.Lstat(path)
	if err != nil {
		return "", err
	}
	if now, err := os.Lstat(target); err == nil && !(os.SameFile(old, now) && strings.EqualFold(filepath.Base(path), name)) {
		return "", problem.New(problem.Exists, name)
	}
	if err := os.Rename(path, target); err != nil {
		return "", err
	}
	return target, nil
}

// within tells if path is dir itself or lies below it. Links are resolved first.
func within(path, dir string) bool {
	real := func(p string) string {
		if r, err := filepath.EvalSymlinks(p); err == nil {
			return r
		}
		return p
	}
	rel, err := filepath.Rel(real(dir), real(path))
	return err == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator))
}

// copyName is the name for a copy of an item that is put into a folder where the name is taken:
// "a.txt" -> "a copy.txt", "a copy 2.txt" ... (a folder has no extension).
func copyName(dir, name string, isDir bool) string {
	if !exists(filepath.Join(dir, name)) {
		return name
	}
	stem, ext := name, ""
	if !isDir {
		if ext = filepath.Ext(name); ext == name { // ".env": no extension
			ext = ""
		}
		stem = strings.TrimSuffix(name, ext)
	}
	for n := 1; ; n++ {
		suffix := " copy"
		if n > 1 {
			suffix = fmt.Sprintf(" copy %d", n)
		}
		if candidate := stem + suffix + ext; !exists(filepath.Join(dir, candidate)) {
			return candidate
		}
	}
}

// copyTree copies a file, a link or a folder with everything in it. Nothing may be at dst.
func copyTree(src, dst string) error {
	info, err := os.Lstat(src)
	if err != nil {
		return err
	}
	switch {
	case info.Mode()&os.ModeSymlink != 0:
		target, err := os.Readlink(src)
		if err != nil {
			return err
		}
		return os.Symlink(target, dst)
	case info.IsDir():
		if err := os.Mkdir(dst, 0o755); err != nil {
			return err
		}
		items, err := os.ReadDir(src)
		if err != nil {
			return err
		}
		for _, item := range items {
			if err := copyTree(filepath.Join(src, item.Name()), filepath.Join(dst, item.Name())); err != nil {
				return err
			}
		}
		return os.Chmod(dst, info.Mode().Perm())
	case info.Mode().IsRegular():
		in, err := os.Open(src)
		if err != nil {
			return err
		}
		defer in.Close()
		out, err := os.OpenFile(dst, os.O_WRONLY|os.O_CREATE|os.O_EXCL, info.Mode().Perm())
		if err != nil {
			return err
		}
		if _, err := io.Copy(out, in); err != nil {
			out.Close()
			return err
		}
		return out.Close()
	}
	return fmt.Errorf("%s: cannot be copied", filepath.Base(src))
}

// CopyInto copies a file or folder into a folder, also into the folder it is in (then the copy
// has another name, see copyName). A folder cannot be copied into itself.
func CopyInto(src, dir string) (string, error) {
	src, err := filepath.Abs(src)
	if err != nil {
		return "", err
	}
	dir, err = folderOf(dir)
	if err != nil {
		return "", err
	}
	info, err := os.Lstat(src)
	if err != nil {
		return "", err
	}
	if info.IsDir() && within(dir, src) {
		return "", problem.New(problem.Inside, filepath.Base(src))
	}
	target := filepath.Join(dir, copyName(dir, filepath.Base(src), info.IsDir()))
	if err := copyTree(src, target); err != nil {
		os.RemoveAll(target) // what was made so far; the name was free
		return "", err
	}
	return target, nil
}

// crossDevice: the item is on another drive, so renaming is not possible.
func crossDevice(err error) bool {
	return errors.Is(err, syscall.EXDEV) || (runtime.GOOS == "windows" && errors.Is(err, syscall.Errno(17)))
}

// MoveInto moves a file or folder into a folder. The same folder changes nothing; a name that is
// taken gives "exists"; a folder cannot go into itself.
func MoveInto(src, dir string) (string, error) {
	src, err := filepath.Abs(src)
	if err != nil {
		return "", err
	}
	dir, err = folderOf(dir)
	if err != nil {
		return "", err
	}
	info, err := os.Lstat(src)
	if err != nil {
		return "", err
	}
	if info.IsDir() && within(dir, src) {
		return "", problem.New(problem.Inside, filepath.Base(src))
	}
	target := filepath.Join(dir, filepath.Base(src))
	if target == src {
		return src, nil
	}
	if exists(target) {
		return "", problem.New(problem.Exists, filepath.Base(src))
	}
	err = os.Rename(src, target)
	if err != nil && crossDevice(err) {
		// Another drive: copy, then delete the original.
		if err = copyTree(src, target); err != nil {
			os.RemoveAll(target)
			return "", err
		}
		err = os.RemoveAll(src)
	}
	if err != nil {
		return "", err
	}
	return target, nil
}

// RemovePath deletes a file or a folder with everything in it, for good. A link is removed, not
// what it points to.
func RemovePath(path string) error {
	path, err := filepath.Abs(path)
	if err != nil {
		return err
	}
	if filepath.Dir(path) == path {
		return problem.New(problem.BadName, path) // the root of a drive
	}
	return os.RemoveAll(path)
}

// MoveToTrash puts a file or folder into the trash of the system (platform.Trash() of platform_*.go).
// If that is not possible the error is "noTrash": the user can then delete it for good.
func MoveToTrash(path string) error {
	path, err := filepath.Abs(path)
	if err != nil {
		return err
	}
	if _, err := os.Lstat(path); err != nil {
		return err
	}
	if err := platform.Trash(path); err != nil {
		return problem.New(problem.NoTrash, err.Error())
	}
	return nil
}
