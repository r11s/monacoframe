// windowservice.go: the methods of FileService that the user interface calls about its window: opening and closing
// windows, the folder, the session, the start. They only pass the call on to windowSet (windows.go, closing.go,
// launch.go), which knows the windows; what needs a dialog or the lists of recent files is done here.

package app

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"

	"monacoframe/internal/problem"
	"monacoframe/internal/store"
)

// opened is the answer of a call that opened a window: the folder it shows.
func opened(folder string, err error) Result {
	if err != nil {
		return fail(err, "")
	}
	return Result{Path: folder, Name: filepath.Base(folder)}
}

// NewWindow opens another window, without a folder.
func (s *FileService) NewWindow(ctx context.Context) Result {
	return opened("", s.windows.openWindow(s.windows.windowOf(ctx), "", nil))
}

// OpenFolderInNewWindow lets the user choose a folder and shows it in a window of its own. If a
// window shows it already, that one comes to the front.
func (s *FileService) OpenFolderInNewWindow(ctx context.Context) Result {
	from := s.windows.windowOf(ctx)
	path, err := s.app.Dialog.OpenFile().
		CanChooseFiles(false).
		CanChooseDirectories(true).
		AttachToWindow(from.win).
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
	return opened(abs, s.windows.openWindow(from, abs, nil))
}

// OpenFolderWindow shows a folder (from the list of recent folders) in a window of its own.
func (s *FileService) OpenFolderWindow(ctx context.Context, path string) Result {
	abs, err := filepath.Abs(path)
	if err != nil {
		return fail(err, filepath.Base(path))
	}
	info, err := os.Stat(abs)
	if err != nil {
		return fail(err, filepath.Base(abs))
	}
	if !info.IsDir() {
		return fail(problem.New(errNotFolder, abs), filepath.Base(abs))
	}
	s.rememberDir(abs)
	return opened(abs, s.windows.openWindow(s.windows.windowOf(ctx), abs, nil))
}

// SetFolder tells the folder of the file tree of the window, "" when there is none. The web server
// (View > Open in Browser) and the check "this folder is open already" need it.
func (s *FileService) SetFolder(ctx context.Context, path string) {
	if ws := s.windows.windowOf(ctx); ws != nil {
		s.windows.setFolder(ws, path)
	}
}

// WindowKey is the name of the window. Events for one window carry it.
func (s *FileService) WindowKey(ctx context.Context) string {
	if ws := s.windows.windowOf(ctx); ws != nil {
		return ws.id
	}
	return ""
}

// SetTitle sets the title of the window.
func (s *FileService) SetTitle(ctx context.Context, text string) {
	if ws := s.windows.windowOf(ctx); ws != nil {
		ws.win.SetTitle(text)
	}
}

// Ready is called by the user interface when it has started.
func (s *FileService) Ready(ctx context.Context) {
	if ws := s.windows.windowOf(ctx); ws != nil {
		ws.ready.Store(true)
	}
}

// StartFiles reads the files that this window is to open at its start (the command line), one
// Result each.
func (s *FileService) StartFiles(ctx context.Context) []Result {
	results := []Result{}
	ws := s.windows.windowOf(ctx)
	if ws == nil {
		return results
	}
	for _, path := range s.windows.startFiles(ws) {
		results = append(results, s.read(path))
	}
	return results
}

// StartFolder is the folder that this window is to show at its start, if there is one.
func (s *FileService) StartFolder(ctx context.Context) Result {
	ws := s.windows.windowOf(ctx)
	if ws == nil {
		return Result{}
	}
	folder := s.windows.startFolder(ws)
	if folder == "" {
		return Result{}
	}
	s.rememberDir(folder)
	return Result{Path: folder, Name: filepath.Base(folder)}
}

// LoadSession gives the part of the last session that belongs to the user interface of this
// window, as JSON ("" if there is none). The user interface asks once at the start; this is also
// where the window is put where it was.
func (s *FileService) LoadSession(ctx context.Context) string {
	ws := s.windows.windowOf(ctx)
	if ws == nil {
		return ""
	}
	ws.placed.Do(func() { s.windows.placeWindow(ws) })
	return s.windows.ui(ws)
}

// SaveSession keeps the part of the session that belongs to the user interface of this window,
// together with the places of all windows.
func (s *FileService) SaveSession(ctx context.Context, ui string) {
	if len(ui) > store.MaxSessionUI || !json.Valid([]byte(ui)) {
		return
	}
	ws := s.windows.windowOf(ctx)
	if ws == nil {
		return
	}
	// The window is asked outside of the lock: it answers through its own thread.
	ws.memory.note()
	if s.windows.setUI(ws, ui) {
		s.windows.write()
	}
}

// CloseInfo says how the window is closed.
func (s *FileService) CloseInfo(ctx context.Context) CloseInfo { return s.windows.closeInfo() }

// QuitAll starts the end of the whole program (File > Quit): every window is asked, one after the other,
// beginning with this one.
func (s *FileService) QuitAll(ctx context.Context) { s.windows.startQuit(s.windows.windowOf(ctx)) }

// CancelClose is called by a window whose user said "Cancel" to the question about closing: a
// quit that is under way ends.
func (s *FileService) CancelClose() { s.windows.cancelClose() }

// CloseWindow ends the window, after its user interface has settled unsaved changes. The last
// window ends the program. While the program is quitting, the next window is asked.
func (s *FileService) CloseWindow(ctx context.Context) {
	if ws := s.windows.windowOf(ctx); ws != nil {
		s.windows.closeWindow(ws)
	}
}
