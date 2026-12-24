// session.go: what is remembered between two runs: which windows there were,
// where each one was, and what its user interface was showing. The user
// interface part (folder, tabs, cursors ...) is opaque to Go: it is JSON that
// frontend/js/app.js writes and reads. Only Go knows where the file lives.

package main

import (
	"cmp"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"slices"
)

// maxSessionUI is the largest user interface part of one window that is kept.
const maxSessionUI = 1 << 20

// maxWindows is the largest number of windows that are kept and brought back.
const maxWindows = 12

// WindowRecord is what is remembered of one window.
type WindowRecord struct {
	ID     string          `json:"id"`               // names the window in the file, and in the user interface
	Window *windowState    `json:"window,omitempty"` // where it was
	UI     json.RawMessage `json:"ui,omitempty"`     // what it showed
	Seen   int64           `json:"seen,omitempty"`   // when it was used last (milliseconds since 1970)
}

// Session is the content of session.json.
type Session struct {
	Windows []WindowRecord `json:"windows,omitempty"`

	// The two fields of the time with one window only. They are read, and turned into
	// a record in Windows (see loadSession); they are never written.
	Window *windowState    `json:"window,omitempty"`
	UI     json.RawMessage `json:"ui,omitempty"`
}

// newID makes the name of a window: random, so that two programs never use the same.
func newID() string {
	var b [6]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "w" + hex.EncodeToString(b[:])
	}
	return hex.EncodeToString(b[:])
}

// configDir is the folder for the settings of the user (Windows:
// %AppData%\MonacoFrame, Linux: ~/.config/MonacoFrame, macOS:
// ~/Library/Application Support/MonacoFrame). "" if there is none.
func configDir() string {
	dir, err := os.UserConfigDir()
	if err != nil || dir == "" {
		return ""
	}
	return filepath.Join(dir, "MonacoFrame")
}

// sessionPath is the place of session.json, "" if there is none.
func sessionPath() string {
	if dir := configDir(); dir != "" {
		return filepath.Join(dir, "session.json")
	}
	return ""
}

// loadSession reads the file. A missing or damaged file gives an empty session:
// not remembering is better than not starting.
func loadSession(path string) Session {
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
		if len(rec.UI) > maxSessionUI || (len(rec.UI) > 0 && !json.Valid(rec.UI)) {
			rec.UI = nil
		}
		if !usable(rec.Window) {
			rec.Window = nil
		}
		if rec.ID == "" || used[rec.ID] {
			rec.ID = newID()
		}
		used[rec.ID] = true
	}
	if len(s.Windows) > maxWindows {
		// The ones used last are kept.
		slices.SortStableFunc(s.Windows, func(a, b WindowRecord) int { return cmp.Compare(b.Seen, a.Seen) })
		s.Windows = s.Windows[:maxWindows]
	}
	return s
}

// Restore modes: which windows come back at the start (setting restoreWindows).
const (
	restoreAll  = "all"  // every window that was open
	restoreLast = "last" // the window that was used last
	restoreNone = "none" // none: one empty window
)

// toRestore picks the records for the windows of the start.
func toRestore(windows []WindowRecord, mode string) []WindowRecord {
	switch mode {
	case restoreNone:
		return nil
	case restoreLast:
		if i := newest(windows); i >= 0 {
			return []WindowRecord{windows[i]}
		}
		return nil
	}
	return slices.Clone(windows)
}

// newest is the index of the record that was used last (the first of equals), -1 if there is none.
func newest(windows []WindowRecord) int {
	best := -1
	for i, rec := range windows {
		if best < 0 || rec.Seen > windows[best].Seen {
			best = i
		}
	}
	return best
}

// restoreMode reads the setting restoreWindows from the text of settings.json. Anything else than
// "last" and "none" means all.
func restoreMode(settingsText string) string {
	var s struct {
		RestoreWindows string `json:"restoreWindows"`
	}
	if json.Unmarshal([]byte(settingsText), &s) != nil {
		return restoreAll
	}
	switch s.RestoreWindows {
	case restoreLast, restoreNone:
		return s.RestoreWindows
	}
	return restoreAll
}

// saveSession writes the file (through the same safe way as a text file).
func saveSession(path string, s Session) error {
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
	return writeDocument(path, string(data)+"\n", false)
}
