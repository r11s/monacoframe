// closing.go: closing one window and quitting the program (see the description in windows.go).

package main

import (
	"context"
	"slices"
	"time"

	"monacoframe/internal/store"
)

// CloseInfo is the answer of CloseInfo: what the user interface needs to ask the right question.
type CloseInfo struct {
	Windows  int  `json:"windows"`  // how many windows are open
	Quitting bool `json:"quitting"` // the whole program is to end (all windows close one after the other)
	Later    bool `json:"later"`    // ... and this is not the first window that is asked
}

// CloseInfo says how the window is closed.
func (s *FileService) CloseInfo(ctx context.Context) CloseInfo {
	s.mu.Lock()
	defer s.mu.Unlock()
	info := CloseInfo{Quitting: s.quitting, Later: s.quitting && len(s.asked) > 1}
	for _, ws := range s.windows {
		if !ws.closing {
			info.Windows++
		}
	}
	return info
}

// QuitAll starts the end of the whole program (File > Quit): every window is asked, one after the other,
// beginning with this one.
func (s *FileService) QuitAll(ctx context.Context) {
	s.startQuit(s.windowOf(ctx))
}

// CancelClose is called by a window whose user said "Cancel" to the question about closing: a
// quit that is under way ends.
func (s *FileService) CancelClose() {
	s.mu.Lock()
	s.quitting = false
	s.asked = nil
	s.mu.Unlock()
}

// startQuit begins the end of the program, with window first (nil: the one in front).
func (s *FileService) startQuit(first *winState) {
	s.mu.Lock()
	s.quitting = true
	s.asked = map[string]bool{}
	s.mu.Unlock()
	s.askNext(first)
}

// askNext asks the next window to close. If there is none the program ends.
func (s *FileService) askNext(prefer *winState) {
	if prefer == nil {
		prefer = s.currentWindow()
	}
	s.mu.Lock()
	if !s.quitting { // the user said "Cancel" in the meantime
		s.mu.Unlock()
		return
	}
	var next *winState
	for _, ws := range append([]*winState{prefer}, s.windows...) {
		if ws != nil && !ws.closing && ws.ready.Load() && !s.asked[ws.id] && slices.Contains(s.windows, ws) {
			next = ws
			break
		}
	}
	if next != nil {
		s.asked[next.id] = true
	}
	s.mu.Unlock()
	if next == nil {
		s.forceQuit.Store(true)
		s.write()
		s.app.Quit()
		return
	}
	next.bringToFront()
	s.app.Event.Emit("app:closing", next.id)
}

// shouldQuit is asked when the whole program is to end from outside of the windows (Cmd+Q and the
// Dock on macOS). The user interfaces ask about unsaved changes first.
func (s *FileService) shouldQuit() bool {
	if s.forceQuit.Load() {
		return true
	}
	ready := false
	s.mu.Lock()
	for _, ws := range s.windows {
		ready = ready || ws.ready.Load()
	}
	s.mu.Unlock()
	if !ready {
		return true
	}
	s.startQuit(nil)
	return false
}

// CloseWindow ends the window, after its user interface has settled unsaved changes. The last
// window ends the program. While the program is quitting, the next window is asked.
func (s *FileService) CloseWindow(ctx context.Context) {
	ws := s.windowOf(ctx)
	if ws == nil {
		return
	}
	ws.allowClose.Store(true)
	ws.memory.note()
	s.mu.Lock()
	others := 0
	for _, other := range s.windows {
		if other != ws && !other.closing {
			others++
		}
	}
	quitting := s.quitting
	ws.closing = true
	if !quitting && others > 0 {
		// The user closed this window on purpose: it does not come back.
		s.session.Windows = slices.DeleteFunc(s.session.Windows, func(rec store.WindowRecord) bool { return rec.ID == ws.id })
	}
	s.mu.Unlock()

	if others == 0 {
		s.forceQuit.Store(true)
		s.write()
		s.app.Quit()
		return
	}
	if !quitting {
		s.write()
	}
	// Not inside the call of this window: it ends with the window.
	go func() {
		time.Sleep(30 * time.Millisecond)
		ws.win.Close()
		if quitting {
			s.askNext(nil)
		}
	}()
}
