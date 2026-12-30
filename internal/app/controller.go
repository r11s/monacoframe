// controller.go: the controller on the Go side. FileService is what the user
// interface calls (see frontend/js/backend.js). It shows the dialogs of the
// system and hands the work to the model (model.go).
//
// Every method answers with a Result and never with a Go error: Wails does not
// promise what an error looks like in JavaScript, a field does.

package app

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"

	"monacoframe/internal/files"
	"monacoframe/internal/platform"
	"monacoframe/internal/problem"
	"monacoframe/internal/store"
)

// Result is the answer of all methods of FileService.
type Result struct {
	Path      string `json:"path"`
	Name      string `json:"name"`
	Text      string `json:"text"`
	BOM       bool   `json:"bom"`
	Stamp     string `json:"stamp"`     // which content the file has (see files.Document)
	Binary    bool   `json:"binary"`    // the file is no text: the interface shows it as hex (hex.go)
	Size      int64  `json:"size"`      // the size of a binary file
	Image     string `json:"image"`     // a picture (image.go): its bytes as base64, then Text is empty
	Mime      string `json:"mime"`      // the type of the picture
	Err       string `json:"err"`       // code of an error, "" if all is well
	Detail    string `json:"detail"`    // number or text for the sentence of the error
	Cancelled bool   `json:"cancelled"` // the user closed the dialog
}

// FileService is registered with Wails in run.go. There is one for all windows (windows.go);
// a method that has to know its window takes the context of the call as its first parameter, which
// Wails fills in (the user interface does not pass it, see backend.js).
type FileService struct {
	version string // what Help > About shows: the number, the time of the build and the commit (cmd/monacoframe/version.go)
	app     *application.App
	web     *WebService // knows the folder of each window

	mu      sync.Mutex
	lastDir string // the folder of the last dialog

	sessionFile  string // where the session is kept, "" for nowhere
	settingsFile string // where the settings are kept, "" for nowhere
	recentFile   string // where the folders and files opened last are kept (recent.go), "" for nowhere
	themesDir    string // the color schemes of the user (themes.go), "" for nowhere
	pluginsDir   string // the plugins of the user (plugins.go), "" for nowhere
	pluginsFile  string // which plugins are switched off (plugininstall.go), "" for nowhere
	bundled      fs.FS  // the plugins that come with the program (frontend/plugins), nil for none

	// all protected by mu
	session   store.Session   // the last one, from the file
	windows   []*winState     // the windows that are open, the oldest first
	quitting  bool            // the program is to end: the windows are asked one after the other
	asked     map[string]bool // the windows that were asked while quitting
	forceQuit atomic.Bool     // the program ends now, Go does not ask again
}

// fail turns an error into a Result.
func fail(err error, name string) Result {
	var ce *problem.Error
	if errors.As(err, &ce) {
		return Result{Err: ce.Code, Detail: ce.Detail, Name: name}
	}
	// An error of the system (no right, file missing): its text is the message.
	return Result{Err: "system", Detail: err.Error(), Name: name}
}

func fromDocument(doc files.Document) Result {
	return Result{Path: doc.Path, Name: doc.Name, Text: doc.Text, BOM: doc.BOM, Stamp: doc.Stamp}
}

// read reads a file for the user interface: a picture (by its ending) as bytes, anything else as text.
func (s *FileService) read(path string) Result {
	if files.ImageMime(path) != "" {
		pic, err := files.ReadPicture(path)
		if err != nil {
			return fail(err, filepath.Base(path))
		}
		s.remember(pic.Path)
		return Result{Path: pic.Path, Name: pic.Name, Mime: pic.Mime, Image: base64.StdEncoding.EncodeToString(pic.Data)}
	}
	doc, err := files.ReadDocument(path)
	if err != nil {
		var ce *problem.Error
		if errors.As(err, &ce) && ce.Code == problem.Binary {
			result := binaryResult(path)
			if result.Err == "" {
				s.remember(result.Path)
			}
			return result
		}
		return fail(err, filepath.Base(path))
	}
	s.remember(doc.Path)
	return fromDocument(doc)
}

// StartFiles reads the files that this window is to open at its start (the command line), one
// Result each.
func (s *FileService) StartFiles(ctx context.Context) []Result {
	results := []Result{}
	ws := s.windowOf(ctx)
	if ws == nil {
		return results
	}
	s.mu.Lock()
	paths := slices.Clone(ws.startFiles)
	s.mu.Unlock()
	for _, path := range paths {
		results = append(results, s.read(path))
	}
	return results
}

// StartFolder is the folder that this window is to show at its start, if there is one.
func (s *FileService) StartFolder(ctx context.Context) Result {
	ws := s.windowOf(ctx)
	if ws == nil {
		return Result{}
	}
	s.mu.Lock()
	folder := ws.startFolder
	s.mu.Unlock()
	if folder == "" {
		return Result{}
	}
	s.rememberDir(folder)
	return Result{Path: folder, Name: filepath.Base(folder)}
}

// OpenFolderDialog lets the user choose a folder for the file tree.
func (s *FileService) OpenFolderDialog(ctx context.Context) Result {
	path, err := s.app.Dialog.OpenFile().
		CanChooseFiles(false).
		CanChooseDirectories(true).
		AttachToWindow(s.windowOf(ctx).win).
		SetTitle("MonacoFrame").
		SetDirectory(s.dir()).
		PromptForSingleSelection()
	if cancelled(path, err) {
		return Result{Cancelled: true}
	}
	if err != nil {
		return fail(err, "")
	}
	abs, _ := filepath.Abs(path)
	s.rememberDir(abs)
	return Result{Path: abs, Name: filepath.Base(abs)}
}

// ListResult is the answer of ListDir.
type ListResult struct {
	Entries []files.Entry `json:"entries"`
	Err     string        `json:"err"`
	Detail  string        `json:"detail"`
}

// ListDir lists a folder for the file tree.
func (s *FileService) ListDir(path string) ListResult {
	entries, err := files.ListDirectory(path)
	if err != nil {
		failed := fail(err, filepath.Base(path))
		return ListResult{Entries: []files.Entry{}, Err: failed.Err, Detail: failed.Detail}
	}
	return ListResult{Entries: entries}
}

// FilesResult is the answer of ListFiles.
type FilesResult struct {
	Files  []string `json:"files"` // relative to the folder, "/" as separator
	Cut    bool     `json:"cut"`   // the folder has more files than files.MaxFiles
	Err    string   `json:"err"`
	Detail string   `json:"detail"`
}

// ListFiles lists all files below a folder for Quick Open.
func (s *FileService) ListFiles(root string) FilesResult {
	list, cut, err := files.ListFiles(root, files.MaxFiles)
	if err != nil {
		failed := fail(err, filepath.Base(root))
		return FilesResult{Files: []string{}, Err: failed.Err, Detail: failed.Detail}
	}
	return FilesResult{Files: list, Cut: cut}
}

// The context menu of the file tree. Each of these gives a Result: Path is the path of the new
// or changed item, Err the error ("exists", "badName" ...).

// CreateFile makes an empty file in a folder.
func (s *FileService) CreateFile(dir, name string) Result {
	path, err := files.CreateFile(dir, name)
	if err != nil {
		return fail(err, name)
	}
	return Result{Path: path, Name: name}
}

// CreateFolder makes a folder in a folder.
func (s *FileService) CreateFolder(dir, name string) Result {
	path, err := files.CreateFolder(dir, name)
	if err != nil {
		return fail(err, name)
	}
	return Result{Path: path, Name: name}
}

// Rename gives a file or folder another name.
func (s *FileService) Rename(path, name string) Result {
	target, err := files.RenamePath(path, name)
	if err != nil {
		return fail(err, name)
	}
	return Result{Path: target, Name: filepath.Base(target)}
}

// Copy copies a file or folder into a folder.
func (s *FileService) Copy(path, dir string) Result {
	target, err := files.CopyInto(path, dir)
	if err != nil {
		return fail(err, filepath.Base(path))
	}
	return Result{Path: target, Name: filepath.Base(target)}
}

// Move moves a file or folder into a folder.
func (s *FileService) Move(path, dir string) Result {
	target, err := files.MoveInto(path, dir)
	if err != nil {
		return fail(err, filepath.Base(path))
	}
	return Result{Path: target, Name: filepath.Base(target)}
}

// Trash puts a file or folder into the platform.Trash of the system. If that does not work the error is
// "noTrash" and the user interface asks whether to delete it for good (Delete).
func (s *FileService) Trash(path string) Result {
	if err := files.MoveToTrash(path); err != nil {
		return fail(err, filepath.Base(path))
	}
	return Result{Path: path, Name: filepath.Base(path)}
}

// Delete deletes a file or folder for good.
func (s *FileService) Delete(path string) Result {
	if err := files.RemovePath(path); err != nil {
		return fail(err, filepath.Base(path))
	}
	return Result{Path: path, Name: filepath.Base(path)}
}

// Reveal shows a file or folder in the file manager of the system.
func (s *FileService) Reveal(path string) Result {
	if err := platform.Reveal(path); err != nil {
		return fail(err, filepath.Base(path))
	}
	return Result{Path: path, Name: filepath.Base(path)}
}

// ReadFile reads the file with this path (a click in the file tree).
func (s *FileService) ReadFile(path string) Result {
	return s.read(path)
}

// OpenDialog lets the user choose a file and reads it.
func (s *FileService) OpenDialog(ctx context.Context) Result {
	path, err := s.app.Dialog.OpenFile().
		CanChooseFiles(true).
		CanChooseDirectories(false).
		AttachToWindow(s.windowOf(ctx).win).
		SetTitle("MonacoFrame").
		SetDirectory(s.dir()).
		PromptForSingleSelection()
	if cancelled(path, err) {
		return Result{Cancelled: true}
	}
	if err != nil {
		return fail(err, "")
	}
	return s.read(path)
}

// Save writes the text into the file with this path. stamp is the stamp of the
// content that was read or written last: if the file has another content now,
// nothing is written and the error is "changed". An empty stamp skips the
// check (the user decided to overwrite).
func (s *FileService) Save(path, text string, withBOM bool, stamp string) Result {
	if err := files.CheckUnchanged(path, stamp); err != nil {
		return fail(err, filepath.Base(path))
	}
	if err := files.WriteDocument(path, text, withBOM); err != nil {
		return fail(err, filepath.Base(path))
	}
	return Result{Path: path, Name: filepath.Base(path), Stamp: files.StampOf(files.EncodeText(text, withBOM))}
}

// SaveAs lets the user choose a name and writes the text there. name is the
// proposal for the file name, "" for a file without a name.
func (s *FileService) SaveAs(ctx context.Context, name, text string, withBOM bool) Result {
	if name == "" {
		name = "untitled.txt"
	}
	path, err := s.app.Dialog.SaveFile().
		AttachToWindow(s.windowOf(ctx).win).
		SetDirectory(s.dir()).
		SetFilename(name).
		PromptForSingleSelection()
	if cancelled(path, err) {
		return Result{Cancelled: true}
	}
	if err != nil {
		return fail(err, name)
	}
	if err := files.WriteDocument(path, text, withBOM); err != nil {
		return fail(err, filepath.Base(path))
	}
	s.remember(path)
	abs, _ := filepath.Abs(path)
	return Result{Path: abs, Name: filepath.Base(abs), Stamp: files.StampOf(files.EncodeText(text, withBOM))}
}

// SetTitle sets the title of the window.
func (s *FileService) SetTitle(ctx context.Context, text string) {
	if ws := s.windowOf(ctx); ws != nil {
		ws.win.SetTitle(text)
	}
}

// LoadSession gives the part of the last session that belongs to the user interface of this
// window, as JSON ("" if there is none). The user interface asks once at the start; this is also
// where the window is put where it was.
func (s *FileService) LoadSession(ctx context.Context) string {
	ws := s.windowOf(ctx)
	if ws == nil {
		return ""
	}
	ws.placed.Do(func() { s.placeWindow(ws) })
	s.mu.Lock()
	defer s.mu.Unlock()
	return string(s.record(ws.id).UI)
}

// SaveSession keeps the part of the session that belongs to the user interface of this window,
// together with the places of all windows.
func (s *FileService) SaveSession(ctx context.Context, ui string) {
	if len(ui) > store.MaxSessionUI || !json.Valid([]byte(ui)) {
		return
	}
	ws := s.windowOf(ctx)
	if ws == nil {
		return
	}
	// The window is asked outside of the lock: it answers through its own thread.
	ws.memory.note()
	s.mu.Lock()
	if ws.closing { // closed on purpose: it must not come back
		s.mu.Unlock()
		return
	}
	rec := s.record(ws.id)
	rec.UI = json.RawMessage(ui)
	rec.Seen = time.Now().UnixMilli()
	s.mu.Unlock()
	s.write()
}

// LoadSettings gives the settings of the user as JSON text ("" if there are
// none yet).
func (s *FileService) LoadSettings() string { return store.LoadSettings(s.settingsFile) }

// SaveSettings keeps the settings (a JSON text).
func (s *FileService) SaveSettings(text string) {
	if err := store.SaveSettings(s.settingsFile, text); err != nil {
		log.Print(err)
		return
	}
	// The other windows take them over (the one that saved them finds nothing new).
	s.app.Event.Emit("settings:changed")
}

// Ready is called by the user interface when it has started.
func (s *FileService) Ready(ctx context.Context) {
	if ws := s.windowOf(ctx); ws != nil {
		ws.ready.Store(true)
	}
}

// Version is the version number and the build, for the title and later for an
// About dialog.
func (s *FileService) Version() string { return s.version }

// cancelled: did the user close the dialog? On Windows that is an error, on the
// other systems an empty path.
func cancelled(path string, err error) bool {
	if err != nil {
		return strings.Contains(strings.ToLower(err.Error()), "cancel")
	}
	return path == ""
}

// remember keeps the folder for the next dialog.
func (s *FileService) remember(path string) { s.rememberDir(filepath.Dir(path)) }

func (s *FileService) rememberDir(dir string) {
	s.mu.Lock()
	s.lastDir = dir
	s.mu.Unlock()
}

// dir is the folder where a dialog starts: the last one, or the current folder.
func (s *FileService) dir() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.lastDir != "" {
		return s.lastDir
	}
	wd, _ := os.Getwd()
	return wd
}
