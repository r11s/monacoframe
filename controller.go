// controller.go: the controller on the Go side. FileService is what the user
// interface calls (see frontend/js/backend.js). It shows the dialogs of the
// system and hands the work to the model (model.go).
//
// Every method answers with a Result and never with a Go error: Wails does not
// promise what an error looks like in JavaScript, a field does.

package main

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"log"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// Result is the answer of all methods of FileService.
type Result struct {
	Path      string `json:"path"`
	Name      string `json:"name"`
	Text      string `json:"text"`
	BOM       bool   `json:"bom"`
	Stamp     string `json:"stamp"`     // which content the file has (see Document)
	Binary    bool   `json:"binary"`    // the file is no text: the interface shows it as hex (hex.go)
	Size      int64  `json:"size"`      // the size of a binary file
	Image     string `json:"image"`     // a picture (image.go): its bytes as base64, then Text is empty
	Mime      string `json:"mime"`      // the type of the picture
	Err       string `json:"err"`       // code of an error, "" if all is well
	Detail    string `json:"detail"`    // number or text for the sentence of the error
	Cancelled bool   `json:"cancelled"` // the user closed the dialog
}

// FileService is registered with Wails in main.go.
type FileService struct {
	args []string // the command line without the name of the program

	app *application.App
	win *application.WebviewWindow

	mu      sync.Mutex
	lastDir string // the folder of the last dialog

	ready      atomic.Bool // the user interface is running and answers on closing
	allowClose atomic.Bool // the user interface said: close now

	sessionFile  string        // where the session is kept, "" for nowhere
	settingsFile string        // where the settings are kept, "" for nowhere
	recentFile   string        // where the folders and files opened last are kept (recent.go), "" for nowhere
	themesDir    string        // the color schemes of the user (themes.go), "" for nowhere
	session      Session       // the last one, from the file (mu protects it)
	memory       *windowMemory // where the window is
	placed       sync.Once     // the window is put where it was, once
	windowTimer  *time.Timer   // waits a moment after the window moved (mu protects it)
}

// attach tells the service about the application and the window, which are
// created after it. It also takes over the closing of the window.
func (s *FileService) attach(app *application.App, win *application.WebviewWindow, memory *windowMemory) {
	s.app, s.win, s.memory = app, win, memory
	// The window does not close by itself: the user interface asks about
	// unsaved changes first and then calls Quit. If the interface does not
	// run (not ready), the window closes at once, so it never gets stuck.
	win.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		if s.ready.Load() && !s.allowClose.Load() {
			e.Cancel()
			app.Event.Emit("app:closing")
		}
	})
}

// fail turns an error into a Result.
func fail(err error, name string) Result {
	var ce *CodeError
	if errors.As(err, &ce) {
		return Result{Err: ce.Code, Detail: ce.Detail, Name: name}
	}
	// An error of the system (no right, file missing): its text is the message.
	return Result{Err: "system", Detail: err.Error(), Name: name}
}

func fromDocument(doc Document) Result {
	return Result{Path: doc.Path, Name: doc.Name, Text: doc.Text, BOM: doc.BOM, Stamp: doc.Stamp}
}

// read reads a file for the user interface: a picture (by its ending) as bytes, anything else as text.
func (s *FileService) read(path string) Result {
	if imageMime(path) != "" {
		pic, err := readPicture(path)
		if err != nil {
			return fail(err, filepath.Base(path))
		}
		s.remember(pic.Path)
		return Result{Path: pic.Path, Name: pic.Name, Mime: pic.Mime, Image: base64.StdEncoding.EncodeToString(pic.Data)}
	}
	doc, err := readDocument(path)
	if err != nil {
		var ce *CodeError
		if errors.As(err, &ce) && ce.Code == errBinary {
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

// StartFiles reads the files named on the command line, one Result each.
// Folders among them are left to StartFolder.
func (s *FileService) StartFiles() []Result {
	results := []Result{}
	for _, arg := range s.args {
		if isFolder(arg) {
			continue
		}
		results = append(results, s.read(arg))
	}
	return results
}

// StartFolder is the first folder named on the command line, if there is one.
func (s *FileService) StartFolder() Result {
	for _, arg := range s.args {
		if isFolder(arg) {
			abs, _ := filepath.Abs(arg)
			s.rememberDir(abs)
			return Result{Path: abs, Name: filepath.Base(abs)}
		}
	}
	return Result{}
}

// OpenFolderDialog lets the user choose a folder for the file tree.
func (s *FileService) OpenFolderDialog() Result {
	path, err := s.app.Dialog.OpenFile().
		CanChooseFiles(false).
		CanChooseDirectories(true).
		AttachToWindow(s.win).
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
	Entries []Entry `json:"entries"`
	Err     string  `json:"err"`
	Detail  string  `json:"detail"`
}

// ListDir lists a folder for the file tree.
func (s *FileService) ListDir(path string) ListResult {
	entries, err := listDirectory(path)
	if err != nil {
		failed := fail(err, filepath.Base(path))
		return ListResult{Entries: []Entry{}, Err: failed.Err, Detail: failed.Detail}
	}
	return ListResult{Entries: entries}
}

// FilesResult is the answer of ListFiles.
type FilesResult struct {
	Files  []string `json:"files"` // relative to the folder, "/" as separator
	Cut    bool     `json:"cut"`   // the folder has more files than maxFiles
	Err    string   `json:"err"`
	Detail string   `json:"detail"`
}

// ListFiles lists all files below a folder for Quick Open.
func (s *FileService) ListFiles(root string) FilesResult {
	files, cut, err := listFiles(root, maxFiles)
	if err != nil {
		failed := fail(err, filepath.Base(root))
		return FilesResult{Files: []string{}, Err: failed.Err, Detail: failed.Detail}
	}
	return FilesResult{Files: files, Cut: cut}
}

// The context menu of the file tree. Each of these gives a Result: Path is the path of the new
// or changed item, Err the error ("exists", "badName" ...).

// CreateFile makes an empty file in a folder.
func (s *FileService) CreateFile(dir, name string) Result {
	path, err := createFile(dir, name)
	if err != nil {
		return fail(err, name)
	}
	return Result{Path: path, Name: name}
}

// CreateFolder makes a folder in a folder.
func (s *FileService) CreateFolder(dir, name string) Result {
	path, err := createFolder(dir, name)
	if err != nil {
		return fail(err, name)
	}
	return Result{Path: path, Name: name}
}

// Rename gives a file or folder another name.
func (s *FileService) Rename(path, name string) Result {
	target, err := renamePath(path, name)
	if err != nil {
		return fail(err, name)
	}
	return Result{Path: target, Name: filepath.Base(target)}
}

// Copy copies a file or folder into a folder.
func (s *FileService) Copy(path, dir string) Result {
	target, err := copyInto(path, dir)
	if err != nil {
		return fail(err, filepath.Base(path))
	}
	return Result{Path: target, Name: filepath.Base(target)}
}

// Move moves a file or folder into a folder.
func (s *FileService) Move(path, dir string) Result {
	target, err := moveInto(path, dir)
	if err != nil {
		return fail(err, filepath.Base(path))
	}
	return Result{Path: target, Name: filepath.Base(target)}
}

// Trash puts a file or folder into the trash of the system. If that does not work the error is
// "noTrash" and the user interface asks whether to delete it for good (Delete).
func (s *FileService) Trash(path string) Result {
	if err := moveToTrash(path); err != nil {
		return fail(err, filepath.Base(path))
	}
	return Result{Path: path, Name: filepath.Base(path)}
}

// Delete deletes a file or folder for good.
func (s *FileService) Delete(path string) Result {
	if err := removePath(path); err != nil {
		return fail(err, filepath.Base(path))
	}
	return Result{Path: path, Name: filepath.Base(path)}
}

// Reveal shows a file or folder in the file manager of the system.
func (s *FileService) Reveal(path string) Result {
	if err := reveal(path); err != nil {
		return fail(err, filepath.Base(path))
	}
	return Result{Path: path, Name: filepath.Base(path)}
}

// ReadFile reads the file with this path (a click in the file tree).
func (s *FileService) ReadFile(path string) Result {
	return s.read(path)
}

// OpenDialog lets the user choose a file and reads it.
func (s *FileService) OpenDialog() Result {
	path, err := s.app.Dialog.OpenFile().
		CanChooseFiles(true).
		CanChooseDirectories(false).
		AttachToWindow(s.win).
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
	if err := checkUnchanged(path, stamp); err != nil {
		return fail(err, filepath.Base(path))
	}
	if err := writeDocument(path, text, withBOM); err != nil {
		return fail(err, filepath.Base(path))
	}
	return Result{Path: path, Name: filepath.Base(path), Stamp: stampOf(encodeText(text, withBOM))}
}

// SaveAs lets the user choose a name and writes the text there. name is the
// proposal for the file name, "" for a file without a name.
func (s *FileService) SaveAs(name, text string, withBOM bool) Result {
	if name == "" {
		name = "untitled.txt"
	}
	path, err := s.app.Dialog.SaveFile().
		AttachToWindow(s.win).
		SetDirectory(s.dir()).
		SetFilename(name).
		PromptForSingleSelection()
	if cancelled(path, err) {
		return Result{Cancelled: true}
	}
	if err != nil {
		return fail(err, name)
	}
	if err := writeDocument(path, text, withBOM); err != nil {
		return fail(err, filepath.Base(path))
	}
	s.remember(path)
	abs, _ := filepath.Abs(path)
	return Result{Path: abs, Name: filepath.Base(abs), Stamp: stampOf(encodeText(text, withBOM))}
}

// SetTitle sets the title of the window.
func (s *FileService) SetTitle(text string) { s.win.SetTitle(text) }

// LoadSession gives the part of the last session that belongs to the user
// interface, as JSON ("" if there is none). The user interface asks once at the
// start; this is also where the window is put where it was.
func (s *FileService) LoadSession() string {
	s.placed.Do(s.placeWindow)
	s.mu.Lock()
	defer s.mu.Unlock()
	return string(s.session.UI)
}

// SaveSession keeps the part of the session that belongs to the user
// interface, together with the place of the window.
func (s *FileService) SaveSession(ui string) {
	if len(ui) > maxSessionUI || !json.Valid([]byte(ui)) {
		return
	}
	// The window is asked outside of the lock: it answers through its own thread.
	state, known := s.memory.current()
	s.mu.Lock()
	s.session.UI = json.RawMessage(ui)
	s.mu.Unlock()
	s.write(state, known)
}

// write puts the session into its file, with the window as given.
func (s *FileService) write(state windowState, known bool) {
	s.mu.Lock()
	if known {
		s.session.Window = &state
	}
	snapshot := s.session
	s.mu.Unlock()
	if err := saveSession(s.sessionFile, snapshot); err != nil {
		log.Print(err)
	}
}

// windowMoved is called when the window moved or changed its size. A moment
// later the place is written, so a crash does not lose it. It only uses what
// the window memory already knows (last), never the window itself.
func (s *FileService) windowMoved() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.windowTimer != nil {
		s.windowTimer.Stop()
	}
	s.windowTimer = time.AfterFunc(time.Second, func() {
		state, known := s.memory.last()
		s.write(state, known)
	})
}

// shutdown is called by Wails at the very end, on every way out of the
// program. It writes the place of the window as it was last.
func (s *FileService) shutdown() {
	state, known := s.memory.last()
	s.write(state, known)
}

// shouldQuit is asked when the whole program is to end from outside of the
// window (Cmd+Q and the Dock on macOS). The user interface asks about unsaved
// changes first; it ends the program with Quit.
func (s *FileService) shouldQuit() bool {
	if !s.ready.Load() || s.allowClose.Load() {
		return true
	}
	s.app.Event.Emit("app:closing")
	return false
}

// Quit ends the program, after the user interface has settled unsaved changes.
func (s *FileService) Quit() {
	s.allowClose.Store(true)
	s.app.Quit()
}

// LoadSettings gives the settings of the user as JSON text ("" if there are
// none yet).
func (s *FileService) LoadSettings() string { return loadSettings(s.settingsFile) }

// SaveSettings keeps the settings (a JSON text).
func (s *FileService) SaveSettings(text string) {
	if err := saveSettings(s.settingsFile, text); err != nil {
		log.Print(err)
	}
}

// placeWindow puts the window where it was, if that is still on a screen.
func (s *FileService) placeWindow() {
	s.mu.Lock()
	saved := s.session.Window
	s.mu.Unlock()
	if !usable(saved) {
		return
	}
	var areas []application.Rect
	for _, screen := range s.app.Screen.GetAll() {
		areas = append(areas, screen.WorkArea)
	}
	// Without information about the screens: believe the saved place.
	if len(areas) == 0 || onScreen(*saved, areas) {
		s.win.SetBounds(application.Rect{X: saved.X, Y: saved.Y, Width: saved.Width, Height: saved.Height})
	} else {
		s.win.SetSize(standardWidth, standardHeight)
		s.win.Center()
	}
	if saved.Maximised {
		s.win.Maximise()
	}
	s.memory.note()
}

// Ready is called by the user interface when it has started.
func (s *FileService) Ready() { s.ready.Store(true) }

// Version is the version number and the build, for the title and later for an
// About dialog.
func (s *FileService) Version() string { return describe(version, built, commit) }

// cancelled: did the user close the dialog? On Windows that is an error, on the
// other systems an empty path.
func cancelled(path string, err error) bool {
	if err != nil {
		return strings.Contains(strings.ToLower(err.Error()), "cancel")
	}
	return path == ""
}

// isFolder: does the path name an existing folder?
func isFolder(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.IsDir()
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
