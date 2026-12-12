// session.go: what is remembered between two runs: where the window was, and
// what the user interface was showing. The user interface part (folder, tabs,
// cursors ...) is opaque to Go: it is JSON that frontend/js/app.js writes and
// reads. Only Go knows where the file lives.

package main

import (
	"encoding/json"
	"os"
	"path/filepath"
)

// maxSessionUI is the largest user interface part that is kept.
const maxSessionUI = 1 << 20

// Session is the content of session.json.
type Session struct {
	Window *windowState    `json:"window,omitempty"`
	UI     json.RawMessage `json:"ui,omitempty"`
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
	if len(s.UI) > maxSessionUI || (len(s.UI) > 0 && !json.Valid(s.UI)) {
		s.UI = nil
	}
	return s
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
