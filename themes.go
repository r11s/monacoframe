// themes.go: the color schemes of the user. They are files in ~/.monacoframe/themes: in "vim" the
// colors of the groups of a color scheme of Vim, in "monaco" what Monaco's defineTheme takes. This
// file only reads the folder and makes a new file; what is in the files is the business of the
// user interface (schemeimport.js).
//
// The folder is made when the first file is made, not before. Only normal files that end in .json are
// read (a link is followed), at most maxThemeFiles of each kind and maxThemeBytes of each file.

package main

import (
	"errors"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"unicode/utf8"
)

const (
	maxThemeFiles = 50        // of each kind
	maxThemeBytes = 64 * 1024 // of a file
)

// themeKinds are the two folders in themes/.
var themeKinds = []string{"vim", "monaco"}

// themesPath is the folder of the color schemes of the user, "" if the home folder is not known.
func themesPath() string {
	home, err := os.UserHomeDir()
	if err != nil || home == "" {
		return ""
	}
	return filepath.Join(home, ".monacoframe", "themes")
}

// ThemeFile is a file of the folder. Err is a code like "tooLarge" if it cannot be used.
type ThemeFile struct {
	Kind   string `json:"kind"` // "vim" or "monaco"
	File   string `json:"file"` // the name with ".json"
	Path   string `json:"path"`
	Text   string `json:"text"`
	Err    string `json:"err"`
	Detail string `json:"detail"`
}

// ThemesResult is the content of the folder.
type ThemesResult struct {
	Dir    string      `json:"dir"`   // where the folder is (or will be), "" if there is none
	Files  []ThemeFile `json:"files"` // vim first, then monaco, each by name
	Cut    bool        `json:"cut"`   // there were more files than maxThemeFiles in a kind
	Err    string      `json:"err"`
	Detail string      `json:"detail"`
}

// listThemes reads the files of both kinds. A missing folder is no error.
func listThemes(dir string) ThemesResult {
	result := ThemesResult{Dir: dir, Files: []ThemeFile{}}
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
			if count == maxThemeFiles {
				result.Cut = true
				break
			}
			count++
			file := ThemeFile{Kind: kind, File: name, Path: path}
			if info.Size() > maxThemeBytes {
				file.Err, file.Detail = errTooLarge, name
			} else if data, err := os.ReadFile(path); err != nil {
				file.Err, file.Detail = "system", err.Error()
			} else if !utf8.Valid(data) {
				file.Err, file.Detail = errNotUTF8, name
			} else {
				file.Text = strings.TrimPrefix(string(data), "\xef\xbb\xbf")
			}
			result.Files = append(result.Files, file)
		}
	}
	return result
}

// createTheme makes a new file in themes/<kind>, and the folders if they are not there. It never
// replaces a file: a name that is taken gives "exists". It gives the path of the file.
func createTheme(dir, kind, file, text string) (string, error) {
	if dir == "" {
		return "", errors.New("the home folder is not known")
	}
	known := false
	for _, k := range themeKinds {
		known = known || k == kind
	}
	if !known || !strings.HasSuffix(strings.ToLower(file), ".json") || strings.HasPrefix(file, ".") {
		return "", &CodeError{errBadName, file}
	}
	if err := checkName(file); err != nil {
		return "", err
	}
	if len(text) > maxThemeBytes {
		return "", &CodeError{errTooLarge, file}
	}
	folder := filepath.Join(dir, kind)
	if err := os.MkdirAll(folder, 0o755); err != nil {
		return "", err
	}
	path := filepath.Join(folder, file)
	f, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err != nil {
		if os.IsExist(err) {
			return "", &CodeError{errExists, file}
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

// ThemeFiles gives the color schemes of the user (the files of ~/.monacoframe/themes).
func (s *FileService) ThemeFiles() ThemesResult {
	return listThemes(s.themesDir)
}

// CreateTheme makes a new color scheme file: kind "vim" or "monaco", file with ".json". The answer has
// its path, or an error ("exists", "badName", "tooLarge" ...).
func (s *FileService) CreateTheme(kind, file, text string) Result {
	path, err := createTheme(s.themesDir, kind, file, text)
	if err != nil {
		return fail(err, file)
	}
	return Result{Path: path, Name: file}
}
