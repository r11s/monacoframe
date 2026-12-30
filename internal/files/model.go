// Package files reads and writes text files, lists folders, and does what the context menu of the file tree does to
// files and folders (make, rename, copy, move, delete). It also reads pictures and the sections of a binary file for
// the hex view. It knows nothing about windows, dialogs or Wails, so it can be tested on its own.
//
//	model.go    a text file: reading, writing, the list of a folder
//	fileops.go  make, rename, copy, move, trash, delete
//	image.go    pictures
//	hex.go      the sections of a binary file
//
// A name is the last part of a path. Every function that makes a new item gives its path.
package files

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"unicode/utf8"

	"monacoframe/internal/problem"
)

// maxSize is the largest file that is opened. Monaco is slow with very large
// files; this is the limit until there is a better answer. A variable, so that
// the tests can make it small.
var maxSize int64 = 20 << 20

// The UTF-8 byte order mark at the start of some files (mostly from Windows).
var bom = []byte{0xEF, 0xBB, 0xBF}

// Document is a text file that was read.
type Document struct {
	Path string // the full path
	Name string // the name of the file
	Text string // the content without the byte order mark
	BOM  bool   // the file had a byte order mark: it is written again

	// Stamp tells which content was read (a hash of the bytes of the file). On
	// saving, a file with another stamp was changed by someone else meanwhile.
	Stamp string
}

// ReadDocument reads a text file. Folders, binary files, files that are not
// UTF-8 and files above maxSize give a *problem.Error.
func ReadDocument(path string) (Document, error) {
	path, err := filepath.Abs(path)
	if err != nil {
		return Document{}, err
	}
	info, err := os.Stat(path)
	if err != nil {
		return Document{}, err
	}
	name := filepath.Base(path)
	if info.IsDir() {
		return Document{}, problem.New(problem.IsDir, name)
	}
	if info.Size() > maxSize {
		return Document{}, problem.New(problem.TooLarge, fmt.Sprint(info.Size()))
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return Document{}, err
	}
	// A text file has no zero bytes. (UTF-16 files have them, so they land here
	// too: they are not supported yet.)
	if bytes.IndexByte(data, 0) >= 0 {
		return Document{}, problem.New(problem.Binary, name)
	}
	stamp := StampOf(data)
	hasBOM := bytes.HasPrefix(data, bom)
	if hasBOM {
		data = data[len(bom):]
	}
	if !utf8.Valid(data) {
		return Document{}, problem.New(problem.NotUTF8, name)
	}
	return Document{Path: path, Name: name, Text: string(data), BOM: hasBOM, Stamp: stamp}, nil
}

// StampOf is the stamp of the content of a file: its hash.
func StampOf(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

// EncodeText gives the bytes of a text file: UTF-8, with the byte order mark if
// the file had one.
func EncodeText(text string, withBOM bool) []byte {
	data := []byte(text)
	if withBOM {
		data = append(append([]byte{}, bom...), data...)
	}
	return data
}

// CheckUnchanged tells if the file still has the content with this stamp. It
// gives a *problem.Error "changed" if not. No stamp (a new file), a file that is
// gone and a file that cannot be read are no reason to refuse: writing then
// either works or reports its own error. Only the content counts, not the date:
// a program that touches the file without changing it is no problem.
func CheckUnchanged(path, stamp string) error {
	if stamp == "" {
		return nil
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return nil
	}
	if StampOf(data) != stamp {
		return problem.New(problem.Changed, filepath.Base(path))
	}
	return nil
}

// WriteDocument writes the text into the file. It is written to a temporary
// file in the same folder first and then renamed, so a failure in the middle
// does not destroy the old file. A link is followed: the file behind it is
// replaced, the link stays. The rights of an existing file are kept.
func WriteDocument(path, text string, withBOM bool) error {
	path, err := filepath.Abs(path)
	if err != nil {
		return err
	}
	if real, err := filepath.EvalSymlinks(path); err == nil {
		path = real
	}
	mode := os.FileMode(0o644)
	if info, err := os.Stat(path); err == nil {
		if info.IsDir() {
			return problem.New(problem.IsDir, filepath.Base(path))
		}
		if info.Mode().Perm()&0o200 == 0 {
			return problem.New(problem.ReadOnly, filepath.Base(path))
		}
		mode = info.Mode().Perm()
	}
	data := EncodeText(text, withBOM)

	tmp, err := os.CreateTemp(filepath.Dir(path), "."+filepath.Base(path)+".tmp-*")
	if err != nil {
		// No right to create files in the folder: write into the file itself.
		return os.WriteFile(path, data, mode)
	}
	tmpName := tmp.Name()
	fail := func(err error) error {
		tmp.Close()
		os.Remove(tmpName)
		return err
	}
	if _, err := tmp.Write(data); err != nil {
		return fail(err)
	}
	if err := tmp.Sync(); err != nil {
		return fail(err)
	}
	if err := tmp.Close(); err != nil {
		os.Remove(tmpName)
		return err
	}
	if err := os.Chmod(tmpName, mode); err != nil {
		os.Remove(tmpName)
		return err
	}
	if err := os.Rename(tmpName, path); err != nil {
		os.Remove(tmpName)
		return err
	}
	return nil
}

// --- Folders ---

// Entry is one item of a folder for the file tree.
type Entry struct {
	Name string `json:"name"`
	Path string `json:"path"`
	Dir  bool   `json:"dir"`
}

// hiddenNames are never shown in the tree: they hold thousands of files that
// nobody opens by hand, or belong to the system.
var hiddenNames = map[string]bool{
	".git": true, ".hg": true, ".svn": true, "node_modules": true, ".DS_Store": true,
}

// maxEntries is the most items of one folder that are listed. A folder with
// more is cut off (the tree does not page).
const maxEntries = 5000

// ListDirectory lists a folder: folders first, then files, each group sorted
// by name without regard to case. Links are followed (a link to a folder is a
// folder), broken links are left out.
func ListDirectory(path string) ([]Entry, error) {
	path, err := filepath.Abs(path)
	if err != nil {
		return nil, err
	}
	items, err := os.ReadDir(path)
	if err != nil {
		return nil, err
	}
	entries := make([]Entry, 0, len(items))
	for _, item := range items {
		if hiddenNames[item.Name()] {
			continue
		}
		full := filepath.Join(path, item.Name())
		dir := item.IsDir()
		if item.Type()&os.ModeSymlink != 0 {
			info, err := os.Stat(full)
			if err != nil {
				continue
			}
			dir = info.IsDir()
		}
		entries = append(entries, Entry{Name: item.Name(), Path: full, Dir: dir})
	}
	sort.SliceStable(entries, func(i, j int) bool {
		a, b := entries[i], entries[j]
		if a.Dir != b.Dir {
			return a.Dir
		}
		la, lb := strings.ToLower(a.Name), strings.ToLower(b.Name)
		if la != lb {
			return la < lb
		}
		return a.Name < b.Name
	})
	if len(entries) > maxEntries {
		entries = entries[:maxEntries]
	}
	return entries, nil
}

// MaxFiles is the most files ListFiles reports (Quick Open). A larger folder
// is cut off and the answer says so.
const MaxFiles = 20000

// ListFiles lists all files below a folder, as paths relative to it with "/"
// as separator, in the order of a walk (names sorted). The same names are left
// out as in the tree (.git, node_modules ...). Links to folders are not
// followed (a loop would never end); links to files are listed. The second
// value is true if the list was cut off at MaxFiles.
func ListFiles(root string, limit int) ([]string, bool, error) {
	root, err := filepath.Abs(root)
	if err != nil {
		return nil, false, err
	}
	info, err := os.Stat(root)
	if err != nil {
		return nil, false, err
	}
	if !info.IsDir() {
		return nil, false, fmt.Errorf("%s is not a folder", filepath.Base(root))
	}
	files := []string{}
	cut := false
	err = filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			if path == root {
				return err
			}
			if entry != nil && entry.IsDir() {
				return filepath.SkipDir // a folder that cannot be read
			}
			return nil
		}
		if path == root {
			return nil
		}
		if hiddenNames[entry.Name()] {
			if entry.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}
		if entry.IsDir() {
			return nil
		}
		if entry.Type()&os.ModeSymlink != 0 {
			target, err := os.Stat(path)
			if err != nil || target.IsDir() {
				return nil
			}
		} else if !entry.Type().IsRegular() {
			return nil
		}
		if len(files) >= limit {
			cut = true
			return filepath.SkipAll
		}
		rel, err := filepath.Rel(root, path)
		if err != nil {
			return nil
		}
		files = append(files, filepath.ToSlash(rel))
		return nil
	})
	if err != nil {
		return nil, false, err
	}
	return files, cut, nil
}
