// themes.go: the methods of FileService for the color schemes of the user (the files are read and made by
// internal/themes).

package main

import "monacoframe/internal/themes"

// ThemeFiles gives the color schemes of the user (the files of ~/.monacoframe/themes).
func (s *FileService) ThemeFiles() themes.Listing {
	return themes.List(s.themesDir)
}

// CreateTheme makes a new color scheme file: kind "vim" or "monaco", file with ".json". The answer has
// its path, or an error ("exists", "badName", "tooLarge" ...).
func (s *FileService) CreateTheme(kind, file, text string) Result {
	path, err := themes.Create(s.themesDir, kind, file, text)
	if err != nil {
		return fail(err, file)
	}
	return Result{Path: path, Name: file}
}
