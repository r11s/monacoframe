// settings.go: the settings of the user (frontend/js/settings/settings.js). Go only keeps
// them as one JSON text in settings.json, next to session.json; what is in it
// is the business of the user interface.

package store

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"

	"monacoframe/internal/files"
)

// maxSettings is the largest settings text that is kept.
const maxSettings = 64 << 10

// SettingsPath is the place of settings.json, "" if there is none.
func SettingsPath() string {
	if dir := ConfigDir(); dir != "" {
		return filepath.Join(dir, "settings.json")
	}
	return ""
}

// LoadSettings gives the text of the file, "" if there is none or it is no
// JSON: then the user interface uses its defaults.
func LoadSettings(path string) string {
	if path == "" {
		return ""
	}
	data, err := os.ReadFile(path)
	if err != nil || len(data) > maxSettings || !json.Valid(data) {
		return ""
	}
	return string(data)
}

// SaveSettings writes the file, safely (see files.WriteDocument).
func SaveSettings(path, text string) error {
	if path == "" {
		return nil
	}
	if len(text) > maxSettings || !json.Valid([]byte(text)) {
		return errors.New("settings are not valid JSON")
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	return files.WriteDocument(path, text+"\n", false)
}
