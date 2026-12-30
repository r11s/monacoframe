package store

import (
	"os"
	"path/filepath"
	"testing"
)

func TestSettingsRoundTrip(t *testing.T) {
	path := filepath.Join(t.TempDir(), "sub", "settings.json")
	if got := LoadSettings(path); got != "" {
		t.Errorf("missing file: %q", got)
	}
	if err := SaveSettings(path, `{"fontSize":16,"theme":"dark"}`); err != nil {
		t.Fatal(err)
	}
	if got := LoadSettings(path); got != "{\"fontSize\":16,\"theme\":\"dark\"}\n" {
		t.Errorf("read back: %q", got)
	}
}

func TestSettingsRefuseBadInput(t *testing.T) {
	path := filepath.Join(t.TempDir(), "settings.json")
	if err := SaveSettings(path, "{not json"); err == nil {
		t.Error("invalid JSON was accepted")
	}
	if _, err := os.Stat(path); err == nil {
		t.Error("a file was written")
	}
	os.WriteFile(path, []byte("{broken"), 0o644)
	if got := LoadSettings(path); got != "" {
		t.Errorf("damaged file: %q", got)
	}
	if err := SaveSettings("", `{}`); err != nil || LoadSettings("") != "" {
		t.Error("no path must be harmless")
	}
}
