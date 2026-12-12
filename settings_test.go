package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestSettingsRoundTrip(t *testing.T) {
	path := filepath.Join(t.TempDir(), "sub", "settings.json")
	if got := loadSettings(path); got != "" {
		t.Errorf("missing file: %q", got)
	}
	if err := saveSettings(path, `{"fontSize":16,"theme":"dark"}`); err != nil {
		t.Fatal(err)
	}
	if got := loadSettings(path); got != "{\"fontSize\":16,\"theme\":\"dark\"}\n" {
		t.Errorf("read back: %q", got)
	}
}

func TestSettingsRefuseBadInput(t *testing.T) {
	path := filepath.Join(t.TempDir(), "settings.json")
	if err := saveSettings(path, "{not json"); err == nil {
		t.Error("invalid JSON was accepted")
	}
	if _, err := os.Stat(path); err == nil {
		t.Error("a file was written")
	}
	os.WriteFile(path, []byte("{broken"), 0o644)
	if got := loadSettings(path); got != "" {
		t.Errorf("damaged file: %q", got)
	}
	if err := saveSettings("", `{}`); err != nil || loadSettings("") != "" {
		t.Error("no path must be harmless")
	}
}
