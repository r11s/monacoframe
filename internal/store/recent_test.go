package store

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"
)

// recentFixture is a list file with the three actions of the window.
type recentFixture struct{ recentFile string }

func (f *recentFixture) NoteRecent(kind, path string) { NoteRecent(f.recentFile, kind, path) }
func (f *recentFixture) Recent() []RecentItem         { return ListRecent(f.recentFile) }
func (f *recentFixture) ClearRecent()                 { ClearRecent(f.recentFile) }

func newRecentService(t *testing.T) (*recentFixture, string) {
	t.Helper()
	dir := t.TempDir()
	return &recentFixture{recentFile: filepath.Join(dir, "cfg", "recent.json")}, dir
}

func mkFile(t *testing.T, path string) string {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	return path
}

func paths(list []RecentItem) []string {
	out := []string{}
	for _, item := range list {
		out = append(out, item.Kind+":"+filepath.Base(item.Path))
	}
	return out
}

func TestRecentOrderAndOnce(t *testing.T) {
	s, dir := newRecentService(t)
	a := mkFile(t, filepath.Join(dir, "a.txt"))
	b := mkFile(t, filepath.Join(dir, "b.txt"))
	folder := filepath.Join(dir, "proj")
	if err := os.MkdirAll(folder, 0o755); err != nil {
		t.Fatal(err)
	}
	s.NoteRecent("file", a)
	s.NoteRecent("folder", folder)
	s.NoteRecent("file", b)
	s.NoteRecent("file", a) // again: in front, once
	got := paths(s.Recent())
	want := []string{"file:a.txt", "file:b.txt", "folder:proj"}
	if fmt.Sprint(got) != fmt.Sprint(want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}

func TestRecentSameNameDifferentKind(t *testing.T) {
	s, dir := newRecentService(t)
	f := mkFile(t, filepath.Join(dir, "x", "y.txt"))
	s.NoteRecent("file", f)
	s.NoteRecent("folder", filepath.Dir(f))
	if got := paths(s.Recent()); len(got) != 2 {
		t.Fatalf("a file and its folder are two items, got %v", got)
	}
}

func TestRecentRejectsBadInput(t *testing.T) {
	s, dir := newRecentService(t)
	a := mkFile(t, filepath.Join(dir, "a.txt"))
	s.NoteRecent("thing", a)                                // unknown kind
	s.NoteRecent("file", "relative/a.txt")                  // not absolute
	s.NoteRecent("file", "")                                // empty
	s.NoteRecent("file", a+string(filepath.Separator)+"..") // not clean
	if got := s.Recent(); len(got) != 0 {
		t.Fatalf("nothing valid was noted, got %v", got)
	}
	if _, err := os.Stat(s.recentFile); err == nil {
		t.Fatal("no file for nothing")
	}
}

func TestRecentLeavesOutWhatIsGone(t *testing.T) {
	s, dir := newRecentService(t)
	a := mkFile(t, filepath.Join(dir, "a.txt"))
	b := mkFile(t, filepath.Join(dir, "b.txt"))
	s.NoteRecent("file", a)
	s.NoteRecent("file", b)
	if err := os.Remove(a); err != nil {
		t.Fatal(err)
	}
	if got := paths(s.Recent()); fmt.Sprint(got) != "[file:b.txt]" {
		t.Fatalf("got %v", got)
	}
	if got := len(loadRecent(s.recentFile)); got != 2 {
		t.Fatalf("the gone file stays in recent.json (a drive may come back), kept %d", got)
	}
	mkFile(t, a)
	if got := len(s.Recent()); got != 2 {
		t.Fatalf("back again, got %d", got)
	}
}

func TestRecentKindMustMatchWhatIsThere(t *testing.T) {
	s, dir := newRecentService(t)
	a := mkFile(t, filepath.Join(dir, "a.txt"))
	s.NoteRecent("folder", a) // a file noted as a folder
	if got := s.Recent(); len(got) != 0 {
		t.Fatalf("got %v", got)
	}
}

func TestRecentLimits(t *testing.T) {
	s, dir := newRecentService(t)
	for i := 0; i < maxRecentKept+5; i++ {
		s.NoteRecent("file", mkFile(t, filepath.Join(dir, fmt.Sprintf("f%02d.txt", i))))
	}
	if got := len(loadRecent(s.recentFile)); got != maxRecentKept {
		t.Fatalf("kept %d, want %d", got, maxRecentKept)
	}
	shown := s.Recent()
	if len(shown) != maxRecentShown {
		t.Fatalf("shown %d, want %d", len(shown), maxRecentShown)
	}
	if filepath.Base(shown[0].Path) != fmt.Sprintf("f%02d.txt", maxRecentKept+4) {
		t.Fatalf("the newest is first, got %s", shown[0].Path)
	}
}

// Many files that were opened must not push the folders out of the list, neither out of the file nor out
// of what is offered (they had: the folders were behind the first 20 items).
func TestRecentLimitsAreForEachKind(t *testing.T) {
	s, dir := newRecentService(t)
	for _, name := range []string{"one", "two", "three"} {
		folder := filepath.Join(dir, name)
		if err := os.MkdirAll(folder, 0o755); err != nil {
			t.Fatal(err)
		}
		s.NoteRecent("folder", folder)
	}
	for i := 0; i < maxRecentKept+5; i++ {
		s.NoteRecent("file", mkFile(t, filepath.Join(dir, fmt.Sprintf("f%02d.txt", i))))
	}
	kept := map[string]int{}
	for _, item := range loadRecent(s.recentFile) {
		kept[item.Kind]++
	}
	if kept["folder"] != 3 || kept["file"] != maxRecentKept {
		t.Fatalf("kept %v, want 3 folders and %d files", kept, maxRecentKept)
	}
	shown := map[string]int{}
	var folders []string
	for _, item := range s.Recent() {
		shown[item.Kind]++
		if item.Kind == "folder" {
			folders = append(folders, filepath.Base(item.Path))
		}
	}
	if shown["folder"] != 3 || shown["file"] != maxRecentShown {
		t.Fatalf("shown %v, want 3 folders and %d files", shown, maxRecentShown)
	}
	if fmt.Sprint(folders) != "[three two one]" {
		t.Fatalf("folders newest first, got %v", folders)
	}
	// And many folders do not push the files out either.
	for i := 0; i < maxRecentKept+5; i++ {
		folder := filepath.Join(dir, fmt.Sprintf("d%02d", i))
		if err := os.MkdirAll(folder, 0o755); err != nil {
			t.Fatal(err)
		}
		s.NoteRecent("folder", folder)
	}
	kept = map[string]int{}
	for _, item := range loadRecent(s.recentFile) {
		kept[item.Kind]++
	}
	if kept["folder"] != maxRecentKept || kept["file"] != maxRecentKept {
		t.Fatalf("kept %v, want %d of each", kept, maxRecentKept)
	}
}

func TestRecentClear(t *testing.T) {
	s, dir := newRecentService(t)
	s.NoteRecent("file", mkFile(t, filepath.Join(dir, "a.txt")))
	s.ClearRecent()
	if got := s.Recent(); got == nil || len(got) != 0 {
		t.Fatalf("an empty list that is not nil, got %#v", got)
	}
}

func TestRecentDamagedFile(t *testing.T) {
	s, dir := newRecentService(t)
	if err := os.MkdirAll(filepath.Dir(s.recentFile), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(s.recentFile, []byte("{not json"), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := s.Recent(); len(got) != 0 {
		t.Fatalf("got %v", got)
	}
	a := mkFile(t, filepath.Join(dir, "a.txt"))
	s.NoteRecent("file", a) // a damaged file is replaced
	if got := paths(s.Recent()); fmt.Sprint(got) != "[file:a.txt]" {
		t.Fatalf("got %v", got)
	}
}

func TestRecentDropsInvalidItemsOfTheFile(t *testing.T) {
	s, dir := newRecentService(t)
	a := mkFile(t, filepath.Join(dir, "a.txt"))
	data := fmt.Sprintf(`[{"kind":"file","path":%q},{"kind":"x","path":%q},{"kind":"file","path":"rel.txt"}]`, a, a)
	if err := os.MkdirAll(filepath.Dir(s.recentFile), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(s.recentFile, []byte(data), 0o644); err != nil {
		t.Fatal(err)
	}
	if got := paths(s.Recent()); fmt.Sprint(got) != "[file:a.txt]" {
		t.Fatalf("got %v", got)
	}
}

func TestRecentWithoutFile(t *testing.T) {
	s := &recentFixture{}
	s.NoteRecent("file", "/x/y")
	s.ClearRecent()
	if got := s.Recent(); got == nil || len(got) != 0 {
		t.Fatalf("got %#v", got)
	}
}
