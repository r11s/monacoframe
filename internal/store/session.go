// Package store is what MonacoFrame remembers between two runs, in files in the folder for the settings of the user:
//
//	session.go   which windows there were, where each one was, and what its user interface was showing. The user
//	             interface part (folder, tabs, cursors ...) is opaque to Go: it is JSON that frontend/js/app/session.js
//	             writes and reads. Only Go knows where the file lives.
//	settings.go  the settings (also JSON of the user interface)
//	recent.go    the folders and files opened last
package store

import (
	"cmp"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"slices"

	"monacoframe/internal/files"
)

// MaxSessionUI is the largest user interface part of one window that is kept.
const MaxSessionUI = 1 << 20

// MaxWindows is the largest number of windows that are kept and brought back.
const MaxWindows = 12

// WindowState is where a window was. The position and size are those of the window when it was not maximised.
type WindowState struct {
	X         int  `json:"x"`
	Y         int  `json:"y"`
	Width     int  `json:"width"`
	Height    int  `json:"height"`
	Maximised bool `json:"maximised"`
}

// The smallest size of a window that is remembered: a smaller one is not a size that a person chose.
const (
	MinWidth  = 480
	MinHeight = 320
)

// Usable reports whether the saved state fits a window of MonacoFrame.
func Usable(w *WindowState) bool {
	return w != nil && w.Width >= MinWidth && w.Height >= MinHeight
}

// WindowRecord is what is remembered of one window.
type WindowRecord struct {
	ID     string          `json:"id"`               // names the window in the file, and in the user interface
	Window *WindowState    `json:"window,omitempty"` // where it was
	UI     json.RawMessage `json:"ui,omitempty"`     // what it showed
	Seen   int64           `json:"seen,omitempty"`   // when it was used last (milliseconds since 1970)
}

// Session is the content of session.json.
type Session struct {
	Windows []WindowRecord `json:"windows,omitempty"`

	// The two fields of the time with one window only. They are read, and turned into
	// a record in Windows (see LoadSession); they are never written.
	Window *WindowState    `json:"window,omitempty"`
	UI     json.RawMessage `json:"ui,omitempty"`
}

// NewID makes the name of a window: random, so that two programs never use the same.
func NewID() string {
	var b [6]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "w" + hex.EncodeToString(b[:])
	}
	return hex.EncodeToString(b[:])
}

// ConfigDir is the folder for the settings of the user (Windows:
// %AppData%\MonacoFrame, Linux: ~/.config/MonacoFrame, macOS:
// ~/Library/Application Support/MonacoFrame). "" if there is none.
func ConfigDir() string {
	dir, err := os.UserConfigDir()
	if err != nil || dir == "" {
		return ""
	}
	return filepath.Join(dir, "MonacoFrame")
}

// SessionPath is the place of session.json, "" if there is none.
func SessionPath() string {
	if dir := ConfigDir(); dir != "" {
		return filepath.Join(dir, "session.json")
	}
	return ""
}

// LoadSession reads the file. A missing or damaged file gives an empty session:
// not remembering is better than not starting.
func LoadSession(path string) Session {
	var s Session
	if path == "" {
		return s
	}
	data, err := os.ReadFile(path)
	if err != nil || json.Unmarshal(data, &s) != nil {
		return Session{}
	}
	return s.tidy()
}

// tidy makes the session usable: the old form with one window becomes one record, every record
// has a name that is used once and a user interface part that fits, and there are not too many.
func (s Session) tidy() Session {
	if len(s.Windows) == 0 && (s.Window != nil || len(s.UI) > 0) {
		s.Windows = []WindowRecord{{Window: s.Window, UI: s.UI}}
	}
	s.Window, s.UI = nil, nil
	used := map[string]bool{}
	for i := range s.Windows {
		rec := &s.Windows[i]
		if len(rec.UI) > MaxSessionUI || (len(rec.UI) > 0 && !json.Valid(rec.UI)) {
			rec.UI = nil
		}
		if !Usable(rec.Window) {
			rec.Window = nil
		}
		if rec.ID == "" || used[rec.ID] {
			rec.ID = NewID()
		}
		used[rec.ID] = true
	}
	if len(s.Windows) > MaxWindows {
		// The ones used last are kept.
		slices.SortStableFunc(s.Windows, func(a, b WindowRecord) int { return cmp.Compare(b.Seen, a.Seen) })
		s.Windows = s.Windows[:MaxWindows]
	}
	return s
}

// Restore modes: which windows come back at the start (setting restoreWindows).
const (
	RestoreAll  = "all"  // every window that was open
	RestoreLast = "last" // the window that was used last
	RestoreNone = "none" // none: one empty window
)

// ToRestore picks the records for the windows of the start.
func ToRestore(windows []WindowRecord, mode string) []WindowRecord {
	switch mode {
	case RestoreNone:
		return nil
	case RestoreLast:
		if i := Newest(windows); i >= 0 {
			return []WindowRecord{windows[i]}
		}
		return nil
	}
	return slices.Clone(windows)
}

// Newest is the index of the record that was used last (the first of equals), -1 if there is none.
func Newest(windows []WindowRecord) int {
	best := -1
	for i, rec := range windows {
		if best < 0 || rec.Seen > windows[best].Seen {
			best = i
		}
	}
	return best
}

// RestoreMode reads the setting restoreWindows from the text of settings.json. Anything else than
// "last" and "none" means all.
func RestoreMode(settingsText string) string {
	var s struct {
		RestoreWindows string `json:"restoreWindows"`
	}
	if json.Unmarshal([]byte(settingsText), &s) != nil {
		return RestoreAll
	}
	switch s.RestoreWindows {
	case RestoreLast, RestoreNone:
		return s.RestoreWindows
	}
	return RestoreAll
}

// SaveSession writes the file (through the same safe way as a text file).
func SaveSession(path string, s Session) error {
	if path == "" {
		return nil
	}
	data, err := json.MarshalIndent(s, "", "  ")
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	return files.WriteDocument(path, string(data)+"\n", false)
}
