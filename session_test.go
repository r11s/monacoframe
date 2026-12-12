package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func TestSessionRoundTrip(t *testing.T) {
	path := filepath.Join(t.TempDir(), "sub", "session.json")
	in := Session{
		Window: &windowState{X: 10, Y: 20, Width: 900, Height: 600, Maximised: true},
		UI:     json.RawMessage(`{"folder":"C:\\work","tabs":[{"path":"a.go","line":3}]}`),
	}
	if err := saveSession(path, in); err != nil {
		t.Fatal(err)
	}
	out := loadSession(path)
	if out.Window == nil || *out.Window != *in.Window {
		t.Errorf("window: %+v", out.Window)
	}
	var a, b any
	json.Unmarshal(in.UI, &a)
	json.Unmarshal(out.UI, &b)
	if !strings.Contains(string(out.UI), `"folder"`) || a == nil || b == nil {
		t.Errorf("ui: %s", out.UI)
	}
}

func TestSessionTolerant(t *testing.T) {
	dir := t.TempDir()
	if s := loadSession(filepath.Join(dir, "missing.json")); s.Window != nil || s.UI != nil {
		t.Errorf("missing: %+v", s)
	}
	bad := filepath.Join(dir, "bad.json")
	os.WriteFile(bad, []byte("{not json"), 0o644)
	if s := loadSession(bad); s.Window != nil || s.UI != nil {
		t.Errorf("damaged: %+v", s)
	}
	if s := loadSession(""); s.Window != nil {
		t.Errorf("no path: %+v", s)
	}
	if err := saveSession("", Session{}); err != nil {
		t.Errorf("no path: %v", err)
	}
}

func TestUsableAndOnScreen(t *testing.T) {
	if usable(nil) || usable(&windowState{Width: 100, Height: 100}) {
		t.Error("too small must not be usable")
	}
	if !usable(&windowState{Width: 800, Height: 600}) {
		t.Error("normal size must be usable")
	}
	screens := []application.Rect{{X: 0, Y: 0, Width: 1920, Height: 1080}}
	if !onScreen(windowState{X: 100, Y: 100, Width: 800, Height: 600}, screens) {
		t.Error("window on the screen")
	}
	if onScreen(windowState{X: 3000, Y: 100, Width: 800, Height: 600}, screens) {
		t.Error("window on a missing screen")
	}
	if onScreen(windowState{X: 100, Y: 2000, Width: 800, Height: 600}, screens) {
		t.Error("window below the screen")
	}
	// Half off the left edge, title bar still reachable.
	if !onScreen(windowState{X: -500, Y: 10, Width: 800, Height: 600}, screens) {
		t.Error("window partly left of the screen")
	}
}
