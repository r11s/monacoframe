package main

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

// Packages (daten/FORMAT.md, "Paket"): a .zip file or a folder with paket.json and the folders of .monacoframe
// (tabellen, daten, abfragen, formulare, vorlagen). Export writes a .zip from files of a project; import reads a
// folder or a .zip. What is in the package is not trusted: only files with the names of a table, a query ... in
// the right folder are looked at, nothing is ever written from here (the user interface writes the files into the
// project, after it asked the person), and the size of everything is limited, whatever the zip says.

const (
	errPaket         = "paket" // the package cannot be used: Detail says why
	maxPaketFiles    = 1000    // files in a package
	maxPaketBytes    = 200 << 20
	maxPaketManifest = 64 << 10
)

// paketChosen: the folders and .zip files that the person chose in a dialog (PaketOpen). PaketRead reads only from them,
// so a page cannot ask for any file of the computer.
var paketChosen = struct {
	sync.Mutex
	paths []string
}{}

func paketRemember(p string) {
	paketChosen.Lock()
	defer paketChosen.Unlock()
	for _, known := range paketChosen.paths {
		if known == p {
			return
		}
	}
	paketChosen.paths = append(paketChosen.paths, p)
	if len(paketChosen.paths) > 8 {
		paketChosen.paths = paketChosen.paths[1:]
	}
}

func paketIsChosen(p string) bool {
	paketChosen.Lock()
	defer paketChosen.Unlock()
	for _, known := range paketChosen.paths {
		if known == p {
			return true
		}
	}
	return false
}

func paketForget(p string) {
	paketChosen.Lock()
	defer paketChosen.Unlock()
	for i, known := range paketChosen.paths {
		if known == p {
			paketChosen.paths = append(paketChosen.paths[:i], paketChosen.paths[i+1:]...)
			return
		}
	}
}

type paketEntry struct {
	Rel  string `json:"rel"`
	Size int64  `json:"size"`
}

type paketListing struct {
	Manifest string       `json:"manifest"`       // the text of paket.json
	Entries  []paketEntry `json:"entries"`        // the files that can be imported, sorted
	Ignored  int          `json:"ignored"`        // what else is in the package (not looked at)
	Root     string       `json:"root,omitempty"` // the folder in the zip that holds the package, if it is not the top
	Project  bool         `json:"project"`        // not a package but a project folder (or its .monacoframe): there is no paket.json
}

func paketErr(detail string) error { return &CodeError{errPaket, detail} }

// paketRel checks the name of a file of a package: <folder>/<name><ending> of one of the five kinds. It gives the folder.
func paketRel(rel string) (folder string, ok bool) {
	parts := strings.Split(rel, "/")
	if len(parts) != 2 {
		return "", false
	}
	ending, known := datenFolders[parts[0]]
	if !known || !strings.HasSuffix(parts[1], ending) || !validDatenName(strings.TrimSuffix(parts[1], ending)) {
		return "", false
	}
	return parts[0], true
}

// openPaket opens src (a folder or a .zip). close must be called when done.
func openPaket(src string) (fs.FS, func(), error) {
	stat, err := os.Stat(src)
	if err != nil {
		return nil, func() {}, err
	}
	if stat.IsDir() {
		return os.DirFS(src), func() {}, nil
	}
	if !strings.HasSuffix(strings.ToLower(src), ".zip") {
		return nil, func() {}, paketErr("a folder or a .zip file is needed")
	}
	archive, err := zip.OpenReader(src)
	if err != nil {
		return nil, func() {}, paketErr("no valid ZIP file")
	}
	return archive, func() { archive.Close() }, nil
}

// realDir: is name a real folder in dir of fsys (not a link to one)? The type of a directory entry says it without
// following links.
func realDir(fsys fs.FS, dir, name string) bool {
	entries, err := fs.ReadDir(fsys, dir)
	if err != nil {
		return false
	}
	for _, entry := range entries {
		if entry.Name() == name {
			return entry.IsDir()
		}
	}
	return false
}

// hasDatenFolder: does dir of fsys have one of the folders of the tables (tabellen, daten ...), as a real folder?
func hasDatenFolder(fsys fs.FS, dir string) bool {
	for name := range datenFolders {
		if realDir(fsys, dir, name) {
			return true
		}
	}
	return false
}

// paketRoot finds the folder with paket.json: the top of fsys, or the one folder in it that has one (a zip of a
// folder). It gives fsys looked at from there and the name of the folder ("" for the top).
// A chosen folder (not a zip) without paket.json can also be a project: its .monacoframe folder, or the .monacoframe
// folder itself, is then looked at as a package without paket.json (the name of the folder is ".monacoframe" or "").
func paketRoot(fsys fs.FS) (fs.FS, string, error) {
	root, top, err := paketRootPackage(fsys)
	if err == nil {
		return root, top, nil
	}
	if _, isZip := fsys.(*zip.ReadCloser); isZip {
		return nil, "", err
	}
	if realDir(fsys, ".", ".monacoframe") && hasDatenFolder(fsys, ".monacoframe") {
		sub, serr := fs.Sub(fsys, ".monacoframe")
		return sub, ".monacoframe", serr
	}
	if hasDatenFolder(fsys, ".") {
		return fsys, "", nil
	}
	return nil, "", paketErr("neither paket.json nor a .monacoframe folder with tables is in it")
}

func paketRootPackage(fsys fs.FS) (fs.FS, string, error) {
	if stat, err := fs.Stat(fsys, "paket.json"); err == nil && stat.Mode().IsRegular() {
		return fsys, "", nil
	}
	entries, err := fs.ReadDir(fsys, ".")
	if err != nil {
		return nil, "", paketErr("paket.json is missing")
	}
	found := ""
	for _, entry := range entries {
		name := entry.Name()
		if !entry.IsDir() || name == "__MACOSX" || strings.HasPrefix(name, ".") {
			continue
		}
		if stat, err := fs.Stat(fsys, name+"/paket.json"); err == nil && stat.Mode().IsRegular() {
			if found != "" {
				return nil, "", paketErr("more than one package in it")
			}
			found = name
		}
	}
	if found == "" {
		return nil, "", paketErr("paket.json is missing")
	}
	sub, err := fs.Sub(fsys, found)
	return sub, found, err
}

// listPaket reads paket.json and lists the files that can be imported (checked: name, folder, size, count).
func listPaket(fsys fs.FS) (paketListing, error) {
	var listing paketListing
	root, top, err := paketRoot(fsys)
	if err != nil {
		return listing, err
	}
	listing.Root = top
	if info, serr := fs.Stat(root, "paket.json"); serr != nil || !info.Mode().IsRegular() {
		// a project: no paket.json, the manifest is made up
		listing.Project = true
		listing.Manifest = `{"api": 1}`
	} else {
		if info.Size() > maxPaketManifest {
			return listing, paketErr("paket.json is too large")
		}
		raw, err := readLimited(root, "paket.json", maxPaketManifest)
		if err != nil {
			return listing, err
		}
		text, _, err := decodePaketText("paket.json", raw)
		if err != nil {
			return listing, err
		}
		listing.Manifest = text
	}
	listing.Entries = []paketEntry{}
	var total int64
	err = fs.WalkDir(root, ".", func(name string, entry fs.DirEntry, err error) error {
		if err != nil {
			return paketErr(name + " cannot be read")
		}
		if name == "." || name == "paket.json" {
			return nil
		}
		if entry.IsDir() {
			if _, known := datenFolders[name]; !known {
				listing.Ignored++
				return fs.SkipDir
			}
			return nil
		}
		if _, ok := paketRel(name); !ok || !entry.Type().IsRegular() {
			listing.Ignored++
			return nil
		}
		stat, err := entry.Info()
		if err != nil {
			return paketErr(name + " cannot be read")
		}
		if stat.Size() > maxSize {
			return paketErr(name + " is too large")
		}
		total += stat.Size()
		if len(listing.Entries) >= maxPaketFiles {
			return paketErr("the package has too many files")
		}
		if total > maxPaketBytes {
			return paketErr("the package is too large")
		}
		listing.Entries = append(listing.Entries, paketEntry{Rel: name, Size: stat.Size()})
		return nil
	})
	if err != nil {
		return listing, err
	}
	sort.Slice(listing.Entries, func(i, j int) bool { return listing.Entries[i].Rel < listing.Entries[j].Rel })
	return listing, nil
}

// readLimited reads a plain file of fsys of at most limit bytes (a zip can lie about its size).
func readLimited(fsys fs.FS, name string, limit int64) ([]byte, error) {
	stat, err := fs.Stat(fsys, name)
	if err != nil || !stat.Mode().IsRegular() {
		return nil, paketErr(name + " is missing")
	}
	if stat.Size() > limit {
		return nil, paketErr(name + " is too large")
	}
	in, err := fsys.Open(name)
	if err != nil {
		return nil, paketErr(name + " cannot be read")
	}
	defer in.Close()
	data, err := io.ReadAll(io.LimitReader(in, limit+1))
	if err != nil {
		return nil, paketErr(name + " cannot be read")
	}
	if int64(len(data)) > limit {
		return nil, paketErr(name + " is too large")
	}
	return data, nil
}

// decodePaketText makes the text of a file of a package: UTF-8, without zero bytes; a BOM is taken off and reported.
func decodePaketText(name string, data []byte) (string, bool, error) {
	if bytes.IndexByte(data, 0) >= 0 {
		return "", false, paketErr(name + " is no text")
	}
	hasBOM := bytes.HasPrefix(data, bom)
	if hasBOM {
		data = data[len(bom):]
	}
	if !utf8.Valid(data) {
		return "", false, paketErr(name + " is not UTF-8")
	}
	return string(data), hasBOM, nil
}

// readPaketEntry reads one file of the package in src.
func readPaketEntry(src, rel string) (Document, error) {
	if _, ok := paketRel(rel); !ok {
		return Document{}, paketErr(rel + " is not a file of a package")
	}
	fsys, closer, err := openPaket(src)
	if err != nil {
		return Document{}, err
	}
	defer closer()
	root, _, err := paketRoot(fsys)
	if err != nil {
		return Document{}, err
	}
	data, err := readLimited(root, rel, maxSize)
	if err != nil {
		return Document{}, err
	}
	text, hasBOM, err := decodePaketText(rel, data)
	if err != nil {
		return Document{}, err
	}
	return Document{Name: path.Base(rel), Text: text, BOM: hasBOM, Stamp: stampOf(data)}, nil
}

// PaketOpen lets the person choose a package: a .zip file (kind "zip") or a folder (any other kind, "project"): a package
// folder or a project folder whose .monacoframe has tables. The answer has the
// path in Path and, in Text, the listing as JSON (paketListing); Cancelled if the dialog was closed. Only a package that
// was chosen like this can be read with PaketRead.
func (s *FileService) PaketOpen(ctx context.Context, kind string) Result {
	dialog := s.app.Dialog.OpenFile().
		AttachToWindow(s.windowOf(ctx).win).
		SetTitle("MonacoFrame").
		SetDirectory(s.dir())
	if kind == "zip" {
		dialog = dialog.CanChooseFiles(true).CanChooseDirectories(false).AddFilter("ZIP", "*.zip")
	} else {
		dialog = dialog.CanChooseFiles(false).CanChooseDirectories(true)
	}
	chosen, err := dialog.PromptForSingleSelection()
	if cancelled(chosen, err) {
		return Result{Cancelled: true}
	}
	if err != nil {
		return fail(err, "")
	}
	abs, _ := filepath.Abs(chosen)
	s.rememberDir(filepath.Dir(abs))
	return openPaketResult(abs)
}

// openPaketResult lists the package at abs and remembers it.
func openPaketResult(abs string) Result {
	fsys, closer, err := openPaket(abs)
	if err != nil {
		return fail(err, filepath.Base(abs))
	}
	defer closer()
	listing, err := listPaket(fsys)
	if err != nil {
		return fail(err, filepath.Base(abs))
	}
	encoded, err := json.Marshal(listing)
	if err != nil {
		return fail(err, filepath.Base(abs))
	}
	paketRemember(abs)
	return Result{Path: abs, Name: filepath.Base(abs), Text: string(encoded)}
}

// PaketRead reads one file of a package that PaketOpen gave (rel as in the listing). Text and BOM as ReadDaten.
func (s *FileService) PaketRead(src, rel string) Result {
	if !paketIsChosen(src) {
		return Result{Err: errPaket, Detail: "this package was not chosen", Name: rel}
	}
	doc, err := readPaketEntry(src, rel)
	if err != nil {
		return fail(err, rel)
	}
	return Result{Path: rel, Name: doc.Name, Text: doc.Text, BOM: doc.BOM, Stamp: doc.Stamp}
}

// PaketClose forgets a package (the page is done with it).
func (s *FileService) PaketClose(src string) {
	paketForget(src)
}

// PaketExport lets the person choose where to write the .zip and writes the package: the files of paths (each one a file of
// the tables of a project, see checkDatenPath), without the data files if withData is false, and paket.json with the title.
// The answer has the .zip in Path and the number of files in Detail; Cancelled if the dialog was closed.
func (s *FileService) PaketExport(ctx context.Context, title string, withData bool, paths []string) Result {
	if _, err := paketSources(paths, withData); err != nil {
		return fail(err, "")
	}
	proposal := paketFileName(title)
	dst, err := s.app.Dialog.SaveFile().
		AttachToWindow(s.windowOf(ctx).win).
		SetDirectory(s.dir()).
		SetFilename(proposal).
		PromptForSingleSelection()
	if cancelled(dst, err) {
		return Result{Cancelled: true}
	}
	if err != nil {
		return fail(err, proposal)
	}
	if !strings.HasSuffix(strings.ToLower(dst), ".zip") {
		dst += ".zip"
	}
	abs, _ := filepath.Abs(dst)
	count, err := writePaket(abs, title, withData, paths)
	if err != nil {
		return fail(err, filepath.Base(abs))
	}
	s.rememberDir(filepath.Dir(abs))
	return Result{Path: abs, Name: filepath.Base(abs), Detail: fmt.Sprint(count)}
}

// paketFileName: the proposal for the name of the .zip: the title as a name of a file.
func paketFileName(title string) string {
	var name strings.Builder
	dash := false
	for _, r := range strings.ToLower(title) {
		switch {
		case r >= 'a' && r <= 'z' || r >= '0' && r <= '9':
			name.WriteRune(r)
			dash = false
		case !dash && name.Len() > 0:
			name.WriteByte('-')
			dash = true
		}
	}
	out := strings.Trim(name.String(), "-")
	if len(out) > 50 {
		out = strings.Trim(out[:50], "-")
	}
	if out == "" {
		out = "paket"
	}
	return out + ".zip"
}

type paketSource struct{ rel, path string }

// paketSources checks the files for an export: each path is the file of a table of a project (a plain file), no
// file twice. Data files are left out if withData is false.
func paketSources(paths []string, withData bool) ([]paketSource, error) {
	if len(paths) > maxPaketFiles {
		return nil, paketErr("too many files")
	}
	seen := map[string]bool{}
	var out []paketSource
	for _, p := range paths {
		if err := checkDatenPath(p); err != nil {
			return nil, err
		}
		p = filepath.Clean(p)
		rel := filepath.Base(filepath.Dir(p)) + "/" + filepath.Base(p)
		if seen[rel] {
			return nil, paketErr(rel + " is twice in the list")
		}
		seen[rel] = true
		if !withData && strings.HasPrefix(rel, "daten/") {
			continue
		}
		info, err := os.Lstat(p)
		if err != nil {
			return nil, err
		}
		if !info.Mode().IsRegular() {
			return nil, paketErr(rel + " is no plain file")
		}
		out = append(out, paketSource{rel, p})
	}
	if len(out) == 0 {
		return nil, paketErr("nothing to write")
	}
	sort.Slice(out, func(i, j int) bool { return out[i].rel < out[j].rel })
	return out, nil
}

// writePaket writes the package into dst (a .zip): first into a file next to it, then it takes the place of dst. It gives the number of
// files that are in it (paket.json not counted).
func writePaket(dst, title string, withData bool, paths []string) (int, error) {
	sources, err := paketSources(paths, withData)
	if err != nil {
		return 0, err
	}
	title = strings.TrimSpace(title)
	if utf8.RuneCountInString(title) > 100 {
		title = string([]rune(title)[:100])
	}
	encodedTitle, _ := json.Marshal(title)
	manifest := fmt.Sprintf("{\"api\": 1, \"title\": %s, \"withData\": %t}\n", encodedTitle, withData)

	tmp := dst + ".tmp"
	out, err := os.OpenFile(tmp, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, 0o644)
	if err != nil {
		return 0, err
	}
	done := false
	defer func() {
		if !done {
			out.Close()
			os.Remove(tmp)
		}
	}()
	archive := zip.NewWriter(out)
	now := time.Now()
	add := func(name string, data []byte) error {
		header := &zip.FileHeader{Name: name, Method: zip.Deflate, Modified: now}
		header.SetMode(0o644)
		w, err := archive.CreateHeader(header)
		if err != nil {
			return err
		}
		_, err = w.Write(data)
		return err
	}
	if err := add("paket.json", []byte(manifest)); err != nil {
		return 0, err
	}
	var total int64
	for _, source := range sources {
		data, err := os.ReadFile(source.path)
		if err != nil {
			return 0, err
		}
		if int64(len(data)) > maxSize {
			return 0, &CodeError{errTooLarge, source.rel}
		}
		total += int64(len(data))
		if total > maxPaketBytes {
			return 0, paketErr("the package would be too large")
		}
		if err := add(source.rel, data); err != nil {
			return 0, err
		}
	}
	if err := archive.Close(); err != nil {
		return 0, err
	}
	if err := out.Close(); err != nil {
		return 0, err
	}
	if err := os.Rename(tmp, dst); err != nil {
		return 0, err
	}
	done = true
	return len(sources), nil
}
