// controller.go: the controller on the Go side. FileService is what the user
// interface calls (see frontend/js/backend.js). It shows the dialogs of the
// system and hands the work to the model (model.go).
//
// Every method answers with a Result and never with a Go error: Wails does not
// promise what an error looks like in JavaScript, a field does.

package main

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// Result is the answer of all methods of FileService.
type Result struct {
	Path      string `json:"path"`
	Name      string `json:"name"`
	Text      string `json:"text"`
	BOM       bool   `json:"bom"`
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
}

// attach tells the service about the application and the window, which are
// created after it. It also takes over the closing of the window.
func (s *FileService) attach(app *application.App, win *application.WebviewWindow) {
	s.app, s.win = app, win
	// The window does not close by itself: the user interface asks about
	// unsaved changes first and then calls AllowClose. If the interface does not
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
	return Result{Path: doc.Path, Name: doc.Name, Text: doc.Text, BOM: doc.BOM}
}

// StartFiles reads the files named on the command line, one Result each.
// Folders among them are left to StartFolder.
func (s *FileService) StartFiles() []Result {
	results := []Result{}
	for _, arg := range s.args {
		if isFolder(arg) {
			continue
		}
		doc, err := readDocument(arg)
		if err != nil {
			results = append(results, fail(err, filepath.Base(arg)))
			continue
		}
		s.remember(doc.Path)
		results = append(results, fromDocument(doc))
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

// ReadFile reads the file with this path (a click in the file tree).
func (s *FileService) ReadFile(path string) Result {
	doc, err := readDocument(path)
	if err != nil {
		return fail(err, filepath.Base(path))
	}
	s.remember(doc.Path)
	return fromDocument(doc)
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
	doc, err := readDocument(path)
	if err != nil {
		return fail(err, filepath.Base(path))
	}
	s.remember(doc.Path)
	return fromDocument(doc)
}

// Save writes the text into the file with this path.
func (s *FileService) Save(path, text string, withBOM bool) Result {
	if err := writeDocument(path, text, withBOM); err != nil {
		return fail(err, filepath.Base(path))
	}
	return Result{Path: path, Name: filepath.Base(path)}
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
	return Result{Path: abs, Name: filepath.Base(abs)}
}

// SetTitle sets the title of the window.
func (s *FileService) SetTitle(text string) { s.win.SetTitle(text) }

// Ready is called by the user interface when it has started.
func (s *FileService) Ready() { s.ready.Store(true) }

// AllowClose lets the next closing of the window through.
func (s *FileService) AllowClose() { s.allowClose.Store(true) }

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
