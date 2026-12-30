package app

import (
	"bytes"
	"encoding/json"
	"path/filepath"
	"testing"

	"monacoframe/internal/store"
)

// The web server is told about the windows through folderListener.
var _ folderListener = (*WebService)(nil)

func TestWindowSetKeepsTheUIOfAWindow(t *testing.T) {
	s := &windowSet{}
	ws := &winState{id: "a"}
	if got := s.ui(ws); got != "" {
		t.Errorf("a new window has no state: %q", got)
	}
	if !s.setUI(ws, `{"tabs":[]}`) {
		t.Fatal("setUI refused an open window")
	}
	if got := s.ui(ws); got != `{"tabs":[]}` {
		t.Errorf("ui: %q", got)
	}
	if rec := s.find("a"); rec == nil || rec.Seen == 0 {
		t.Errorf("record of the window: %+v", rec)
	}
	// A window that was closed on purpose must not come back.
	ws.closing = true
	if s.setUI(ws, `{"tabs":[1]}`) {
		t.Error("setUI took the state of a closing window")
	}
	if got := s.ui(ws); got != `{"tabs":[]}` {
		t.Errorf("a closing window changed the session: %q", got)
	}
}

func TestWindowSetCloseInfo(t *testing.T) {
	s := &windowSet{windows: []*winState{{id: "a"}, {id: "b", closing: true}, {id: "c"}}}
	if got := s.closeInfo(); got != (CloseInfo{Windows: 2}) {
		t.Errorf("normal: %+v", got)
	}
	s.quitting = true
	s.asked = map[string]bool{"a": true}
	if got := s.closeInfo(); got != (CloseInfo{Windows: 2, Quitting: true}) {
		t.Errorf("quitting, first window: %+v", got)
	}
	s.asked["c"] = true
	if got := s.closeInfo(); got != (CloseInfo{Windows: 2, Quitting: true, Later: true}) {
		t.Errorf("quitting, a later window: %+v", got)
	}
	s.cancelClose()
	if got := s.closeInfo(); got != (CloseInfo{Windows: 2}) || s.asked != nil {
		t.Errorf("after Cancel: %+v", got)
	}
}

func TestWindowSetWritesTheSession(t *testing.T) {
	file := filepath.Join(t.TempDir(), "session.json")
	s := &windowSet{sessionFile: file}
	ws := &winState{id: "w1"}
	s.setUI(ws, `{"x":1}`)
	s.write() // no window in the list: only the records are written
	got := store.LoadSession(file)
	if len(got.Windows) != 1 || got.Windows[0].ID != "w1" {
		t.Fatalf("session on disk: %+v", got)
	}
	var compact bytes.Buffer // the file is written with indentation
	if err := json.Compact(&compact, got.Windows[0].UI); err != nil || compact.String() != `{"x":1}` {
		t.Errorf("state of the window on disk: %q %v", got.Windows[0].UI, err)
	}
}

func TestWindowSetStartData(t *testing.T) {
	s := &windowSet{}
	ws := &winState{startFolder: "/site", startFiles: []string{"/a", "/b"}}
	if s.startFolder(ws) != "/site" {
		t.Error("start folder")
	}
	files := s.startFiles(ws)
	files[0] = "changed" // a copy: the window keeps its own list
	if ws.startFiles[0] != "/a" || len(files) != 2 {
		t.Errorf("start files: %v %v", files, ws.startFiles)
	}
}
