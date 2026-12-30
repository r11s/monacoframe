// window.go: remembers position and size of the window.

package main

import (
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"

	"monacoframe/internal/store"
)

// Size of the main window at first, and the smallest allowed size.
const (
	standardWidth  = 1100
	standardHeight = 720
	titleHeight    = 32 // the window is grabbed at its title bar
)

// windowSource is what is needed from a window.
type windowSource interface {
	Bounds() application.Rect
	IsMaximised() bool
	IsMinimised() bool
	IsFullscreen() bool
}

// windowMemory keeps track of how the window was last. While maximised it
// keeps position and size from before.
type windowMemory struct {
	win        windowSource
	minW, minH int // anything smaller is not a size to remember

	mu    sync.Mutex
	state store.WindowState
	known bool
}

// note looks at how the window is now.
func (m *windowMemory) note() {
	if m.win.IsMinimised() || m.win.IsFullscreen() {
		return
	}
	// Outside of the lock: the window answers through its own thread.
	maximised := m.win.IsMaximised()
	var bounds application.Rect
	if !maximised {
		bounds = m.win.Bounds()
	}

	m.mu.Lock()
	defer m.mu.Unlock()
	if !maximised && bounds.Width >= m.minW && bounds.Height >= m.minH {
		m.state = store.WindowState{X: bounds.X, Y: bounds.Y, Width: bounds.Width, Height: bounds.Height}
		m.known = true
	}
	m.state.Maximised = maximised
}

// load takes over the remembered state.
func (m *windowMemory) load(state store.WindowState) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.state, m.known = state, true
}

// current looks at the window and returns the state, false if none is known.
// Not for use inside a hook of the window (see note).
func (m *windowMemory) current() (store.WindowState, bool) {
	m.note()
	return m.last()
}

// last returns the state from the last look, without asking the window.
func (m *windowMemory) last() (store.WindowState, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.state, m.known
}

// onScreen: is enough of the title bar on a screen to grab the window?
// Otherwise a screen from back then may be missing.
func onScreen(w store.WindowState, areas []application.Rect) bool {
	for _, a := range areas {
		width := min(w.X+w.Width, a.X+a.Width) - max(w.X, a.X)
		height := min(w.Y+titleHeight, a.Y+a.Height) - max(w.Y, a.Y)
		if width >= 100 && height >= titleHeight/2 {
			return true
		}
	}
	return false
}
