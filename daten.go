package main

import (
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

// The files of the tables of a project (daten/FORMAT.md) are in <project>/.monacoframe/<folder>/<name><ending>.
// The user interface reads them with ReadDaten; this file knows which paths it may read.

// datenFolders: the folders of .monacoframe and the ending of the files in each.
var datenFolders = map[string]string{
	"tabellen":  ".tabelle.json",
	"daten":     ".daten.json",
	"abfragen":  ".abfrage.json",
	"formulare": ".formular.json",
	"vorlagen":  ".vorlage.json",
}

// errMissing: there is no such file (a table without data has no data file yet).
const errMissing = "missing"

var datenNameRe = regexp.MustCompile(`^[a-z0-9]+(-[a-z0-9]+)*$`)

// Names of devices: Windows cannot make a file with such a name, whatever its ending is.
var datenDevices = map[string]bool{
	"con": true, "prn": true, "aux": true, "nul": true,
	"com1": true, "com2": true, "com3": true, "com4": true, "com5": true, "com6": true, "com7": true, "com8": true, "com9": true,
	"lpt1": true, "lpt2": true, "lpt3": true, "lpt4": true, "lpt5": true, "lpt6": true, "lpt7": true, "lpt8": true, "lpt9": true,
}

// validDatenName tells if name can be the name of a table (or a query ...): lowercase letters and digits with
// single hyphens between them, 1 to 50 characters, not the name of a device.
func validDatenName(name string) bool {
	return len(name) >= 1 && len(name) <= 50 && datenNameRe.MatchString(name) && !datenDevices[name]
}

// checkDatenPath checks that path is <something>/.monacoframe/<folder>/<name><ending> with a valid name, and that
// neither .monacoframe nor the folder is a link (a link could lead out of the project).
func checkDatenPath(path string) error {
	if !filepath.IsAbs(path) {
		return &CodeError{errBadName, path}
	}
	path = filepath.Clean(path)
	file := filepath.Base(path)
	folderPath := filepath.Dir(path)
	folder := filepath.Base(folderPath)
	home := filepath.Dir(folderPath)
	ending, known := datenFolders[folder]
	if !known || filepath.Base(home) != ".monacoframe" || !strings.HasSuffix(file, ending) {
		return &CodeError{errBadName, file}
	}
	if !validDatenName(strings.TrimSuffix(file, ending)) {
		return &CodeError{errBadName, file}
	}
	for _, dir := range []string{home, folderPath} {
		info, err := os.Lstat(dir)
		if err != nil {
			return err
		}
		if info.Mode()&os.ModeSymlink != 0 || !info.IsDir() {
			return &CodeError{errOutside, filepath.Base(dir)}
		}
	}
	return nil
}

// ReadDaten reads a file of the tables of a project: only a path that checkDatenPath allows. Unlike ReadFile it
// remembers nothing (the next dialog starts where it started).
func (s *FileService) ReadDaten(path string) Result {
	err := checkDatenPath(path)
	var doc Document
	if err == nil {
		doc, err = readDocument(path)
	}
	if errors.Is(err, fs.ErrNotExist) {
		// No such file (or folder): a table that has no data yet has no data file (daten/FORMAT.md); the page can tell it from a real error.
		return Result{Err: errMissing, Name: filepath.Base(path)}
	}
	if err != nil {
		return fail(err, filepath.Base(path))
	}
	return fromDocument(doc)
}
