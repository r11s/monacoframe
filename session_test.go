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
	in := Session{Windows: []WindowRecord{
		{ID: "a", Window: &windowState{X: 10, Y: 20, Width: 900, Height: 600, Maximised: true}, Seen: 5,
			UI: json.RawMessage(`{"folder":"C:\\work","tabs":[{"path":"a.go","line":3}]}`)},
		{ID: "b", UI: json.RawMessage(`{"folder":"C:\\other"}`), Seen: 9},
	}}
	if err := saveSession(path, in); err != nil {
		t.Fatal(err)
	}
	out := loadSession(path)
	if len(out.Windows) != 2 || out.Windows[0].ID != "a" || out.Windows[1].ID != "b" {
		t.Fatalf("windows: %+v", out.Windows)
	}
	if w := out.Windows[0].Window; w == nil || *w != *in.Windows[0].Window {
		t.Errorf("window: %+v", w)
	}
	if out.Windows[0].Seen != 5 || out.Windows[1].Seen != 9 {
		t.Errorf("seen: %+v", out.Windows)
	}
	if !strings.Contains(string(out.Windows[0].UI), `"folder"`) || !json.Valid(out.Windows[1].UI) {
		t.Errorf("ui: %s %s", out.Windows[0].UI, out.Windows[1].UI)
	}
	// The fields of the old form are never written.
	data, _ := os.ReadFile(path)
	var raw map[string]json.RawMessage
	json.Unmarshal(data, &raw)
	if _, old := raw["window"]; old {
		t.Errorf("old field written: %s", data)
	}
	if _, old := raw["ui"]; old {
		t.Errorf("old field written: %s", data)
	}
}

// A file of the time with one window becomes one record.
func TestSessionOldForm(t *testing.T) {
	path := filepath.Join(t.TempDir(), "session.json")
	old := `{"window":{"x":10,"y":20,"width":900,"height":600,"maximised":true},"ui":{"folder":"C:\\work"}}`
	if err := os.WriteFile(path, []byte(old), 0o644); err != nil {
		t.Fatal(err)
	}
	s := loadSession(path)
	if len(s.Windows) != 1 || s.Window != nil || s.UI != nil {
		t.Fatalf("session: %+v", s)
	}
	rec := s.Windows[0]
	if rec.ID == "" || rec.Window == nil || rec.Window.Width != 900 || !rec.Window.Maximised || !strings.Contains(string(rec.UI), "work") {
		t.Errorf("record: %+v", rec)
	}
	// Nothing to remember: no record.
	os.WriteFile(path, []byte(`{}`), 0o644)
	if s := loadSession(path); len(s.Windows) != 0 {
		t.Errorf("empty: %+v", s)
	}
}

func TestSessionTolerant(t *testing.T) {
	dir := t.TempDir()
	if s := loadSession(filepath.Join(dir, "missing.json")); len(s.Windows) != 0 {
		t.Errorf("missing: %+v", s)
	}
	bad := filepath.Join(dir, "bad.json")
	os.WriteFile(bad, []byte("{not json"), 0o644)
	if s := loadSession(bad); len(s.Windows) != 0 {
		t.Errorf("damaged: %+v", s)
	}
	if s := loadSession(""); len(s.Windows) != 0 {
		t.Errorf("no path: %+v", s)
	}
	if err := saveSession("", Session{}); err != nil {
		t.Errorf("no path: %v", err)
	}
}

// Names are made and used once; a damaged user interface part and a window that is too small go.
func TestSessionTidy(t *testing.T) {
	s := Session{Windows: []WindowRecord{
		{ID: "same", UI: json.RawMessage(`{"a":1}`)},
		{ID: "same", UI: json.RawMessage(`{not json`), Window: &windowState{Width: 10, Height: 10}},
		{UI: json.RawMessage(strings.Repeat(" ", maxSessionUI+1))},
	}}.tidy()
	seen := map[string]bool{}
	for _, rec := range s.Windows {
		if rec.ID == "" || seen[rec.ID] {
			t.Errorf("name %q", rec.ID)
		}
		seen[rec.ID] = true
	}
	if s.Windows[1].UI != nil || s.Windows[1].Window != nil || s.Windows[2].UI != nil || s.Windows[0].UI == nil {
		t.Errorf("parts: %+v", s.Windows)
	}
	many := make([]WindowRecord, maxWindows+5)
	for i := range many {
		many[i] = WindowRecord{ID: newID(), Seen: int64(i)}
	}
	kept := Session{Windows: many}.tidy().Windows
	if len(kept) != maxWindows {
		t.Fatalf("kept %d", len(kept))
	}
	for _, rec := range kept {
		if rec.Seen < 5 { // the five oldest are gone
			t.Errorf("old window kept: %+v", rec)
		}
	}
}

func TestToRestore(t *testing.T) {
	list := []WindowRecord{{ID: "a", Seen: 3}, {ID: "b", Seen: 9}, {ID: "c", Seen: 1}}
	if got := toRestore(list, restoreAll); len(got) != 3 || got[0].ID != "a" {
		t.Errorf("all: %+v", got)
	}
	if got := toRestore(list, restoreLast); len(got) != 1 || got[0].ID != "b" {
		t.Errorf("last: %+v", got)
	}
	if got := toRestore(list, restoreNone); len(got) != 0 {
		t.Errorf("none: %+v", got)
	}
	if got := toRestore(list, "nonsense"); len(got) != 3 {
		t.Errorf("unknown mode means all: %+v", got)
	}
	if got := toRestore(nil, restoreLast); len(got) != 0 {
		t.Errorf("nothing: %+v", got)
	}
	// A copy: changing it does not change the session.
	got := toRestore(list, restoreAll)
	got[0].ID = "x"
	if list[0].ID != "a" {
		t.Error("not a copy")
	}
	if newest(nil) != -1 || newest(list) != 1 || newest([]WindowRecord{{ID: "a"}, {ID: "b"}}) != 0 {
		t.Error("newest")
	}
}

func TestRestoreMode(t *testing.T) {
	cases := map[string]string{
		`{"restoreWindows":"last"}`: restoreLast,
		`{"restoreWindows":"none"}`: restoreNone,
		`{"restoreWindows":"all"}`:  restoreAll,
		`{"restoreWindows":"x"}`:    restoreAll,
		`{"restoreWindows":3}`:      restoreAll,
		`{"fontSize":14}`:           restoreAll,
		``:                          restoreAll,
		`{broken`:                   restoreAll,
	}
	for text, want := range cases {
		if got := restoreMode(text); got != want {
			t.Errorf("%q: %q, want %q", text, got, want)
		}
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
