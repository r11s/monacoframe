// windows.go: several windows in one program. Every window has its own folder and tabs (its own
// user interface); they share the settings, the lists of recent folders and files, and the
// color schemes. A call from the user interface says which window it comes from (the context of
// the call, see windowOf); an event that is meant for one window carries the name of the window
// (events reach all windows).
//
// windowSet (below) is everything the program knows about its windows: the list, the session that is kept in a file,
// the placing, and (closing.go) closing and quitting. FileService only passes the calls of the windows on to it
// (windowservice.go). Closing and quitting are in closing.go, the start of the program in launch.go.
//
// Closing: the close button closes one window. The window asks about its unsaved changes first
// (the user interface does that), then CloseWindow ends it. Quit (File > Quit, Cmd+Q) goes
// through all windows, one after the other, and keeps all of them in the session. The last window
// closes the program.

package app

import (
	"context"
	"encoding/json"
	"log"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"

	"monacoframe/internal/problem"
	"monacoframe/internal/store"
)

// cascadeStep is how far a new window lies from the one it was opened from.
const cascadeStep = 36

// errors of the windows (texts: err_<code> in i18n.js)
const (
	errNotFolder      = "notFolder"      // the path is no folder
	errTooManyWindows = "tooManyWindows" // store.MaxWindows windows are open
)

// winState is a window with what Go knows about it.
type winState struct {
	id      string // the name in the session, and the name the user interface knows
	win     *application.WebviewWindow
	memory  *windowMemory
	initial *store.WindowState // where it is put when the user interface starts, nil: where the system put it

	ready      atomic.Bool // the user interface is running and answers on closing
	allowClose atomic.Bool // the user interface said: close now
	placed     sync.Once   // the window is put where it was, once

	// protected by windowSet.mu:
	folder      string      // the folder in the file tree, "" for none
	startFolder string      // the folder this window is to show at its start (command line, "in new window")
	startFiles  []string    // the files it is to open at its start
	closing     bool        // CloseWindow has been called
	timer       *time.Timer // waits a moment after the window moved
}

// bringToFront shows the window in front of the others.
func (ws *winState) bringToFront() {
	if ws.win.IsMinimised() {
		ws.win.UnMinimise()
	}
	ws.win.Show()
	ws.win.Focus()
}

// cascade is where a window lies that is opened from a window with this state.
func cascade(from store.WindowState) store.WindowState {
	from.X += cascadeStep
	from.Y += cascadeStep
	from.Maximised = false
	return from
}

// sameFolderPath: do both paths name the same folder?
func sameFolderPath(a, b string) bool {
	if a == "" || b == "" {
		return false
	}
	a, b = filepath.Clean(a), filepath.Clean(b)
	if a == b || (runtime.GOOS == "windows" && strings.EqualFold(a, b)) {
		return true
	}
	oa, errA := os.Stat(a)
	ob, errB := os.Stat(b)
	return errA == nil && errB == nil && os.SameFile(oa, ob)
}

// folderListener is told which folder each window shows (the web server needs it for View > Open in Browser) and
// when a window has closed.
type folderListener interface {
	setWindowFolder(id uint, path string)
	forgetWindow(id uint)
}

// windowSet is the windows of the program with the session. Its methods lock mu themselves; the ones that say
// "the caller holds mu" do not.
type windowSet struct {
	app         *application.App
	sessionFile string         // where the session is kept, "" for nowhere
	folders     folderListener // nil for none

	mu        sync.Mutex
	session   store.Session   // the last one, from the file
	windows   []*winState     // the windows that are open, the oldest first
	quitting  bool            // the program is to end: the windows are asked one after the other
	asked     map[string]bool // the windows that were asked while quitting
	forceQuit atomic.Bool     // the program ends now, Go does not ask again
}

// createWindow opens a window for the record.
func (s *windowSet) createWindow(rec store.WindowRecord, folder string, paths []string) *winState {
	options := application.WebviewWindowOptions{
		Title:     "MonacoFrame",
		Width:     standardWidth,
		Height:    standardHeight,
		MinWidth:  store.MinWidth,
		MinHeight: store.MinHeight,
		URL:       "/",
	}
	// The window as it was when closed. If it is not on any screen now, placeWindow puts it right.
	if store.Usable(rec.Window) {
		options.InitialPosition = application.WindowXY
		options.X, options.Y = rec.Window.X, rec.Window.Y
		options.Width, options.Height = rec.Window.Width, rec.Window.Height
	}
	ws := &winState{id: rec.ID, initial: rec.Window, startFolder: folder, startFiles: paths}
	// The window is known to the program before it exists for the system: its user interface asks
	// for it as soon as it runs.
	win := s.app.Window.NewWithOptions(options)
	ws.win = win
	ws.memory = &windowMemory{win: win, minW: store.MinWidth, minH: store.MinHeight}
	if store.Usable(rec.Window) {
		ws.memory.load(*rec.Window)
	}
	s.mu.Lock()
	s.windows = append(s.windows, ws)
	s.record(ws.id)
	s.mu.Unlock()

	// The window does not close by itself: the user interface asks about unsaved changes first and
	// then calls CloseWindow. If the interface does not run (not ready), the window closes at once,
	// so it never gets stuck.
	win.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		if ws.ready.Load() && !ws.allowClose.Load() {
			e.Cancel()
			s.app.Event.Emit("app:closing", ws.id)
		}
	})
	win.OnWindowEvent(events.Common.WindowClosing, func(*application.WindowEvent) { s.windowGone(ws) })
	// The memory looks again on every move and resize.
	for _, event := range []events.WindowEventType{events.Common.WindowDidMove,
		events.Common.WindowDidResize, events.Common.WindowMaximise,
		events.Common.WindowUnMaximise} {
		win.OnWindowEvent(event, func(*application.WindowEvent) {
			ws.memory.note()
			s.windowMoved(ws)
		})
	}
	win.OnWindowEvent(events.Common.WindowFocus, func(*application.WindowEvent) { s.markSeen(ws) })
	return ws
}

// windowGone is called when a window has closed.
func (s *windowSet) windowGone(ws *winState) {
	s.mu.Lock()
	s.windows = slices.DeleteFunc(s.windows, func(other *winState) bool { return other == ws })
	if ws.timer != nil {
		ws.timer.Stop()
	}
	s.mu.Unlock()
	if s.folders != nil {
		s.folders.forgetWindow(ws.win.ID())
	}
}

// find is the record of the window in the session, nil if there is none (a window that was closed
// on purpose has none). The caller holds mu. The pointer is good until the next change of the list.
func (s *windowSet) find(id string) *store.WindowRecord {
	for i := range s.session.Windows {
		if s.session.Windows[i].ID == id {
			return &s.session.Windows[i]
		}
	}
	return nil
}

// record is the record of the window in the session; it is made if there is none. The caller holds mu.
func (s *windowSet) record(id string) *store.WindowRecord {
	if rec := s.find(id); rec != nil {
		return rec
	}
	s.session.Windows = append(s.session.Windows, store.WindowRecord{ID: id})
	return &s.session.Windows[len(s.session.Windows)-1]
}

// windowOf finds the window that made a call.
func (s *windowSet) windowOf(ctx context.Context) *winState {
	id := windowID(ctx)
	// A window that has just been made may not be in the list yet.
	for try := 0; try < 20; try++ {
		s.mu.Lock()
		for _, ws := range s.windows {
			if id != 0 && ws.win != nil && ws.win.ID() == id {
				s.mu.Unlock()
				return ws
			}
		}
		first := (*winState)(nil)
		if len(s.windows) > 0 {
			first = s.windows[0]
		}
		s.mu.Unlock()
		if id == 0 {
			return first // a call without a window (tests)
		}
		time.Sleep(10 * time.Millisecond)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if len(s.windows) > 0 {
		return s.windows[0]
	}
	return nil
}

// currentWindow is the window that has the focus, or the first one.
func (s *windowSet) currentWindow() *winState {
	var id uint
	if cur := s.app.Window.Current(); cur != nil {
		id = cur.ID()
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, ws := range s.windows {
		if id != 0 && ws.win != nil && ws.win.ID() == id && !ws.closing {
			return ws
		}
	}
	for _, ws := range s.windows {
		if !ws.closing {
			return ws
		}
	}
	return nil
}

// currentKey is the name of the window in front, "" if there is none.
func (s *windowSet) currentKey() string {
	if ws := s.currentWindow(); ws != nil {
		return ws.id
	}
	return ""
}

// windowWithFolder is the window that shows this folder, nil if there is none.
func (s *windowSet) windowWithFolder(path string) *winState {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, ws := range s.windows {
		if !ws.closing && sameFolderPath(ws.folder, path) {
			return ws
		}
	}
	return nil
}

// markSeen notes that the window was used just now.
func (s *windowSet) markSeen(ws *winState) {
	s.mu.Lock()
	if !ws.closing { // a window that was closed on purpose must not come back
		s.record(ws.id).Seen = time.Now().UnixMilli()
	}
	s.mu.Unlock()
	s.windowMoved(ws)
}

// openWindow opens a window of its own; from is the window it comes from (it gives size and place).
// A window that shows folder is used if there is one.
func (s *windowSet) openWindow(from *winState, folder string, paths []string) error {
	if folder != "" && len(paths) == 0 {
		if ws := s.windowWithFolder(folder); ws != nil {
			ws.bringToFront()
			return nil
		}
	}
	s.mu.Lock()
	full := len(s.windows) >= store.MaxWindows
	s.mu.Unlock()
	if full {
		return problem.New(errTooManyWindows, strconv.Itoa(store.MaxWindows))
	}
	rec := store.WindowRecord{ID: store.NewID(), Seen: time.Now().UnixMilli()}
	if from != nil {
		if state, known := from.memory.current(); known && store.Usable(&state) {
			placed := cascade(state)
			rec.Window = &placed
		}
	}
	s.createWindow(rec, folder, paths)
	return nil
}

// setFolder notes the folder of the file tree of a window ("" when there is none).
func (s *windowSet) setFolder(ws *winState, path string) {
	s.mu.Lock()
	ws.folder = path
	s.mu.Unlock()
	if s.folders != nil {
		s.folders.setWindowFolder(ws.win.ID(), path)
	}
}

// startFiles and startFolder are what the window is to open at its start.
func (s *windowSet) startFiles(ws *winState) []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return slices.Clone(ws.startFiles)
}

func (s *windowSet) startFolder(ws *winState) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return ws.startFolder
}

// ui is the part of the session that belongs to the user interface of the window, as JSON ("" if there is none).
func (s *windowSet) ui(ws *winState) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return string(s.record(ws.id).UI)
}

// setUI keeps that part (false: the window was closed on purpose, it must not come back).
func (s *windowSet) setUI(ws *winState, ui string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if ws.closing {
		return false
	}
	rec := s.record(ws.id)
	rec.UI = json.RawMessage(ui)
	rec.Seen = time.Now().UnixMilli()
	return true
}

// --- Placing and remembering the windows ---

// placeWindow puts the window where it was, if that is still on a screen.
func (s *windowSet) placeWindow(ws *winState) {
	saved := ws.initial
	if !store.Usable(saved) {
		return
	}
	var areas []application.Rect
	for _, screen := range s.app.Screen.GetAll() {
		areas = append(areas, screen.WorkArea)
	}
	// Without information about the screens: believe the saved place.
	if len(areas) == 0 || onScreen(*saved, areas) {
		ws.win.SetBounds(application.Rect{X: saved.X, Y: saved.Y, Width: saved.Width, Height: saved.Height})
	} else {
		ws.win.SetSize(standardWidth, standardHeight)
		ws.win.Center()
	}
	if saved.Maximised {
		ws.win.Maximise()
	}
	ws.memory.note()
}

// windowMoved is called when a window moved or changed its size. A moment later the places are
// written, so a crash does not lose them. It only uses what the window memory already knows
// (last), never the window itself.
func (s *windowSet) windowMoved(ws *winState) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if ws.timer != nil {
		ws.timer.Stop()
	}
	ws.timer = time.AfterFunc(time.Second, s.write)
}

// writeMu keeps two writes of the session file apart.
var writeMu sync.Mutex

// write puts the session into its file, with the windows as they were last.
func (s *windowSet) write() {
	s.mu.Lock()
	for _, ws := range s.windows {
		if rec := s.find(ws.id); rec != nil {
			if state, known := ws.memory.last(); known {
				placed := state
				rec.Window = &placed
			}
		}
	}
	snapshot := store.Session{Windows: slices.Clone(s.session.Windows)}
	s.mu.Unlock()
	writeMu.Lock()
	defer writeMu.Unlock()
	if err := store.SaveSession(s.sessionFile, snapshot); err != nil {
		log.Print(err)
	}
}

// shutdown is called by Wails at the very end, on every way out of the program. It writes the
// places of the windows as they were last.
func (s *windowSet) shutdown() {
	s.mu.Lock()
	for _, ws := range s.windows {
		if ws.timer != nil {
			ws.timer.Stop()
		}
	}
	s.mu.Unlock()
	s.write()
}
