// Package themes is the color schemes of the user. They are files in ~/.monacoframe/themes: in "vim" the colors of
// the groups of a color scheme of Vim, in "monaco" what Monaco's defineTheme takes. This package only reads the
// folder and makes a new file; what is in the files is the business of the user interface (schemeimport.js).
//
// The folder is made when the first file is made, not before. Only normal files that end in .json are read (a link
// is followed), at most MaxFiles of each kind and MaxBytes of each file.
package themes

import (
	"errors"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"unicode/utf8"

	"monacoframe/internal/files"
	"monacoframe/internal/problem"
)

const (
	MaxFiles = 50        // of each kind
	MaxBytes = 64 * 1024 // of a file
)

// themeKinds are the two folders in themes/.
var themeKinds = []string{"vim", "monaco"}

// Path is the folder of the color schemes of the user, "" if the home folder is not known.
func Path() string {
	home, err := os.UserHomeDir()
	if err != nil || home == "" {
		return ""
	}
	return filepath.Join(home, ".monacoframe", "themes")
}

// File is a file of the folder. Err is a code like "tooLarge" if it cannot be used.
type File struct {
	Kind   string `json:"kind"` // "vim" or "monaco"
	File   string `json:"file"` // the name with ".json"
	Path   string `json:"path"`
	Text   string `json:"text"`
	Err    string `json:"err"`
	Detail string `json:"detail"`
}

// Listing is the content of the folder.
type Listing struct {
	Dir    string `json:"dir"`   // where the folder is (or will be), "" if there is none
	Files  []File `json:"files"` // vim first, then monaco, each by name
	Cut    bool   `json:"cut"`   // there were more files than MaxFiles in a kind
	Err    string `json:"err"`
	Detail string `json:"detail"`
}

// List reads the files of both kinds. A missing folder is no error.
func List(dir string) Listing {
	result := Listing{Dir: dir, Files: []File{}}
	if dir == "" {
		return result
	}
	for _, kind := range themeKinds {
		entries, err := os.ReadDir(filepath.Join(dir, kind))
		if err != nil {
			continue // not there (yet), or not readable: no schemes of this kind
		}
		sort.Slice(entries, func(i, j int) bool {
			return strings.ToLower(entries[i].Name()) < strings.ToLower(entries[j].Name())
		})
		count := 0
		for _, entry := range entries {
			name := entry.Name()
			if strings.HasPrefix(name, ".") || !strings.HasSuffix(strings.ToLower(name), ".json") {
				continue
			}
			path := filepath.Join(dir, kind, name)
			info, err := os.Stat(path) // a link is followed
			if err != nil || !info.Mode().IsRegular() {
				continue
			}
			if count == MaxFiles {
				result.Cut = true
				break
			}
			count++
			file := File{Kind: kind, File: name, Path: path}
			if info.Size() > MaxBytes {
				file.Err, file.Detail = problem.TooLarge, name
			} else if data, err := os.ReadFile(path); err != nil {
				file.Err, file.Detail = "system", err.Error()
			} else if !utf8.Valid(data) {
				file.Err, file.Detail = problem.NotUTF8, name
			} else {
				file.Text = strings.TrimPrefix(string(data), "\xef\xbb\xbf")
			}
			result.Files = append(result.Files, file)
		}
	}
	return result
}

// Create makes a new file in themes/<kind>, and the folders if they are not there. It never
// replaces a file: a name that is taken gives "exists". It gives the path of the file.
func Create(dir, kind, file, text string) (string, error) {
	if dir == "" {
		return "", errors.New("the home folder is not known")
	}
	known := false
	for _, k := range themeKinds {
		known = known || k == kind
	}
	if !known || !strings.HasSuffix(strings.ToLower(file), ".json") || strings.HasPrefix(file, ".") {
		return "", problem.New(problem.BadName, file)
	}
	if err := files.CheckName(file); err != nil {
		return "", err
	}
	if len(text) > MaxBytes {
		return "", problem.New(problem.TooLarge, file)
	}
	folder := filepath.Join(dir, kind)
	if err := os.MkdirAll(folder, 0o755); err != nil {
		return "", err
	}
	path := filepath.Join(folder, file)
	f, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err != nil {
		if os.IsExist(err) {
			return "", problem.New(problem.Exists, file)
		}
		return "", err
	}
	if _, err := f.WriteString(text); err != nil {
		f.Close()
		os.Remove(path)
		return "", err
	}
	if err := f.Close(); err != nil {
		os.Remove(path)
		return "", err
	}
	return path, nil
}
