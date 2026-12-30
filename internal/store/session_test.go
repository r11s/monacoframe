package store

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestSessionRoundTrip(t *testing.T) {
	path := filepath.Join(t.TempDir(), "sub", "session.json")
	in := Session{Windows: []WindowRecord{
		{ID: "a", Window: &WindowState{X: 10, Y: 20, Width: 900, Height: 600, Maximised: true}, Seen: 5,
			UI: json.RawMessage(`{"folder":"C:\\work","tabs":[{"path":"a.go","line":3}]}`)},
		{ID: "b", UI: json.RawMessage(`{"folder":"C:\\other"}`), Seen: 9},
	}}
	if err := SaveSession(path, in); err != nil {
		t.Fatal(err)
	}
	out := LoadSession(path)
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
	s := LoadSession(path)
	if len(s.Windows) != 1 || s.Window != nil || s.UI != nil {
		t.Fatalf("session: %+v", s)
	}
	rec := s.Windows[0]
	if rec.ID == "" || rec.Window == nil || rec.Window.Width != 900 || !rec.Window.Maximised || !strings.Contains(string(rec.UI), "work") {
		t.Errorf("record: %+v", rec)
	}
	// Nothing to remember: no record.
	os.WriteFile(path, []byte(`{}`), 0o644)
	if s := LoadSession(path); len(s.Windows) != 0 {
		t.Errorf("empty: %+v", s)
	}
}

func TestSessionTolerant(t *testing.T) {
	dir := t.TempDir()
	if s := LoadSession(filepath.Join(dir, "missing.json")); len(s.Windows) != 0 {
		t.Errorf("missing: %+v", s)
	}
	bad := filepath.Join(dir, "bad.json")
	os.WriteFile(bad, []byte("{not json"), 0o644)
	if s := LoadSession(bad); len(s.Windows) != 0 {
		t.Errorf("damaged: %+v", s)
	}
	if s := LoadSession(""); len(s.Windows) != 0 {
		t.Errorf("no path: %+v", s)
	}
	if err := SaveSession("", Session{}); err != nil {
		t.Errorf("no path: %v", err)
	}
}

// Names are made and used once; a damaged user interface part and a window that is too small go.
func TestSessionTidy(t *testing.T) {
	s := Session{Windows: []WindowRecord{
		{ID: "same", UI: json.RawMessage(`{"a":1}`)},
		{ID: "same", UI: json.RawMessage(`{not json`), Window: &WindowState{Width: 10, Height: 10}},
		{UI: json.RawMessage(strings.Repeat(" ", MaxSessionUI+1))},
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
	many := make([]WindowRecord, MaxWindows+5)
	for i := range many {
		many[i] = WindowRecord{ID: NewID(), Seen: int64(i)}
	}
	kept := Session{Windows: many}.tidy().Windows
	if len(kept) != MaxWindows {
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
	if got := ToRestore(list, RestoreAll); len(got) != 3 || got[0].ID != "a" {
		t.Errorf("all: %+v", got)
	}
	if got := ToRestore(list, RestoreLast); len(got) != 1 || got[0].ID != "b" {
		t.Errorf("last: %+v", got)
	}
	if got := ToRestore(list, RestoreNone); len(got) != 0 {
		t.Errorf("none: %+v", got)
	}
	if got := ToRestore(list, "nonsense"); len(got) != 3 {
		t.Errorf("unknown mode means all: %+v", got)
	}
	if got := ToRestore(nil, RestoreLast); len(got) != 0 {
		t.Errorf("nothing: %+v", got)
	}
	// A copy: changing it does not change the session.
	got := ToRestore(list, RestoreAll)
	got[0].ID = "x"
	if list[0].ID != "a" {
		t.Error("not a copy")
	}
	if Newest(nil) != -1 || Newest(list) != 1 || Newest([]WindowRecord{{ID: "a"}, {ID: "b"}}) != 0 {
		t.Error("Newest")
	}
}

func TestRestoreMode(t *testing.T) {
	cases := map[string]string{
		`{"restoreWindows":"last"}`: RestoreLast,
		`{"restoreWindows":"none"}`: RestoreNone,
		`{"restoreWindows":"all"}`:  RestoreAll,
		`{"restoreWindows":"x"}`:    RestoreAll,
		`{"restoreWindows":3}`:      RestoreAll,
		`{"fontSize":14}`:           RestoreAll,
		``:                          RestoreAll,
		`{broken`:                   RestoreAll,
	}
	for text, want := range cases {
		if got := RestoreMode(text); got != want {
			t.Errorf("%q: %q, want %q", text, got, want)
		}
	}
}

func TestUsable(t *testing.T) {
	if Usable(nil) || Usable(&WindowState{Width: 100, Height: 100}) {
		t.Error("too small must not be Usable")
	}
	if !Usable(&WindowState{Width: 800, Height: 600}) {
		t.Error("normal size must be Usable")
	}
}
