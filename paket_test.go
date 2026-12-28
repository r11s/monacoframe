package main

import (
	"archive/zip"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// project makes <dir>/proj/.monacoframe with some files and gives the paths by their short name (folder/file).
func paketProject(t *testing.T, files map[string]string) (string, map[string]string) {
	t.Helper()
	dir := t.TempDir()
	paths := map[string]string{}
	for rel, text := range files {
		p := filepath.Join(dir, "proj", ".monacoframe", filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
		paths[rel] = p
	}
	return dir, paths
}

// makePaketZip writes a zip with the given entries (name → content); a name ending in "@link" is a symbolic link.
func makePaketZip(t *testing.T, dst string, entries map[string]string) {
	t.Helper()
	out, err := os.Create(dst)
	if err != nil {
		t.Fatal(err)
	}
	w := zip.NewWriter(out)
	for name, content := range entries {
		header := &zip.FileHeader{Name: name, Method: zip.Deflate}
		header.SetMode(0o644)
		if strings.HasSuffix(name, "@link") {
			header.Name = strings.TrimSuffix(name, "@link")
			header.SetMode(os.ModeSymlink | 0o777)
		}
		f, err := w.CreateHeader(header)
		if err != nil {
			t.Fatal(err)
		}
		f.Write([]byte(content))
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	out.Close()
}

func listOf(t *testing.T, src string) paketListing {
	t.Helper()
	fsys, closer, err := openPaket(src)
	if err != nil {
		t.Fatal(err)
	}
	defer closer()
	listing, err := listPaket(fsys)
	if err != nil {
		t.Fatal(err)
	}
	return listing
}

func rels(l paketListing) string {
	var names []string
	for _, e := range l.Entries {
		names = append(names, e.Rel)
	}
	return strings.Join(names, ",")
}

func TestPaketRel(t *testing.T) {
	good := []string{"tabellen/kunden.tabelle.json", "daten/a-b.daten.json", "abfragen/x1.abfrage.json", "formulare/f.formular.json", "vorlagen/v.vorlage.json"}
	for _, rel := range good {
		if _, ok := paketRel(rel); !ok {
			t.Errorf("%s should be a file of a package", rel)
		}
	}
	bad := []string{"tabellen/kunden.daten.json", "daten/Kunden.daten.json", "daten/a--b.daten.json", "daten/con.daten.json", "x/kunden.tabelle.json",
		"tabellen/kunden.tabelle.json/", "tabellen/../daten/a.daten.json", "/tabellen/a.tabelle.json", "tabellen/sub/a.tabelle.json", "a.tabelle.json", "paket.json", "tabellen/.tabelle.json"}
	for _, rel := range bad {
		if _, ok := paketRel(rel); ok {
			t.Errorf("%s should not be a file of a package", rel)
		}
	}
}

func TestPaketExportAndList(t *testing.T) {
	dir, p := paketProject(t, map[string]string{
		"tabellen/kunden.tabelle.json": `{"api": 1}`, "daten/kunden.daten.json": "\ufeff{\"api\": 1}",
		"abfragen/alle.abfrage.json": `{"api": 1, "table": "kunden"}`,
	})
	dst := filepath.Join(dir, "out.zip")
	paths := []string{p["tabellen/kunden.tabelle.json"], p["daten/kunden.daten.json"], p["abfragen/alle.abfrage.json"]}
	n, err := writePaket(dst, "Kunden \"Test\"", true, paths)
	if err != nil || n != 3 {
		t.Fatalf("write: %d %v", n, err)
	}
	if _, err := os.Stat(dst + ".tmp"); err == nil {
		t.Error("the temporary file stays")
	}
	l := listOf(t, dst)
	if rels(l) != "abfragen/alle.abfrage.json,daten/kunden.daten.json,tabellen/kunden.tabelle.json" || l.Ignored != 0 {
		t.Errorf("listing: %s ignored %d", rels(l), l.Ignored)
	}
	var m struct {
		API      int
		Title    string
		WithData bool
	}
	if err := json.Unmarshal([]byte(l.Manifest), &m); err != nil || m.API != 1 || m.Title != "Kunden \"Test\"" || !m.WithData {
		t.Errorf("manifest %q %v", l.Manifest, err)
	}
	// The data file comes back as it was, with its BOM.
	doc, err := readPaketEntry(dst, "daten/kunden.daten.json")
	if err != nil || !doc.BOM || doc.Text != `{"api": 1}` {
		t.Errorf("read: %+v %v", doc, err)
	}
	// Without data: no data file, and the manifest says so.
	dst2 := filepath.Join(dir, "out2.zip")
	if n, err := writePaket(dst2, "x", false, paths); err != nil || n != 2 {
		t.Fatalf("write without data: %d %v", n, err)
	}
	l2 := listOf(t, dst2)
	if strings.Contains(rels(l2), "daten/") || !strings.Contains(l2.Manifest, `"withData": false`) {
		t.Errorf("without data: %s %s", rels(l2), l2.Manifest)
	}
	// An old file is replaced, and the old one stays if writing fails.
	if _, err := writePaket(dst, "again", false, paths); err != nil {
		t.Fatal(err)
	}
	if l := listOf(t, dst); strings.Contains(rels(l), "daten/") {
		t.Errorf("replaced: %s", rels(l))
	}
	if _, err := writePaket(dst, "x", true, []string{filepath.Join(dir, "elsewhere.txt")}); err == nil {
		t.Error("a file outside .monacoframe is exported")
	}
	if l := listOf(t, dst); l.Manifest == "" || !strings.Contains(l.Manifest, "again") {
		t.Error("the package was damaged by a refused export")
	}
}

func TestPaketExportRefuses(t *testing.T) {
	dir, p := paketProject(t, map[string]string{"tabellen/a.tabelle.json": "{}", "daten/a.daten.json": "{}"})
	dst := filepath.Join(dir, "x.zip")
	cases := map[string][]string{
		"no files":     {},
		"only data":    {p["daten/a.daten.json"]},
		"twice":        {p["tabellen/a.tabelle.json"], p["tabellen/a.tabelle.json"]},
		"relative":     {"tabellen/a.tabelle.json"},
		"wrong folder": {filepath.Join(dir, "proj", ".monacoframe", "daten", "a.tabelle.json")},
		"outside":      {filepath.Join(dir, "proj", "tabellen", "a.tabelle.json")},
	}
	for name, paths := range cases {
		if _, err := writePaket(dst, "x", false, paths); err == nil {
			t.Errorf("%s: no error", name)
		}
		if _, err := os.Stat(dst); err == nil {
			t.Errorf("%s: a file was made", name)
		}
	}
	// only data with data: fine
	if n, err := writePaket(dst, "x", true, []string{p["daten/a.daten.json"]}); err != nil || n != 1 {
		t.Errorf("data only: %d %v", n, err)
	}
	// A link in place of a file
	link := filepath.Join(dir, "proj", ".monacoframe", "tabellen", "l.tabelle.json")
	if err := os.Symlink(p["tabellen/a.tabelle.json"], link); err == nil {
		if _, err := writePaket(filepath.Join(dir, "y.zip"), "x", false, []string{link}); err == nil {
			t.Error("a link is exported")
		}
	}
	// A folder that is a link
	real := t.TempDir()
	os.MkdirAll(filepath.Join(real, "abfragen"), 0o755)
	os.WriteFile(filepath.Join(real, "abfragen", "q.abfrage.json"), []byte("{}"), 0o644)
	other := filepath.Join(dir, "proj2")
	os.MkdirAll(other, 0o755)
	if err := os.Symlink(real, filepath.Join(other, ".monacoframe")); err == nil {
		if _, err := writePaket(filepath.Join(dir, "z.zip"), "x", false, []string{filepath.Join(other, ".monacoframe", "abfragen", "q.abfrage.json")}); err == nil {
			t.Error(".monacoframe as a link leads out of the project")
		}
	}
}

func TestPaketListSafety(t *testing.T) {
	dir := t.TempDir()
	ok := `{"api": 1}`
	cases := map[string]struct {
		entries map[string]string
		want    string // rels, "" if an error is wanted
		ignored int
		fail    bool
	}{
		"plain":      {map[string]string{"paket.json": ok, "tabellen/a.tabelle.json": "{}"}, "tabellen/a.tabelle.json", 0, false},
		"top folder": {map[string]string{"mein/paket.json": ok, "mein/tabellen/a.tabelle.json": "{}", "mein/readme.txt": "x"}, "tabellen/a.tabelle.json", 1, false},
		"macosx":     {map[string]string{"paket.json": ok, "tabellen/a.tabelle.json": "{}", "__MACOSX/x": "y", "__MACOSX/tabellen/a.tabelle.json": "y"}, "tabellen/a.tabelle.json", 1, false},
		"others":     {map[string]string{"paket.json": ok, "notes.md": "x", "tabellen/a.json": "{}", "tabellen/B.tabelle.json": "{}", "tabellen/tief/a.tabelle.json": "{}", "daten/a.tabelle.json": "{}"}, "", 5, false},
		// Go's zip reader cleans the names of the entries: "tabellen/../daten/a.daten.json" is "daten/a.daten.json" and a name that starts with
		// "../" or "/" loses that part. Nothing is written by such a name (the files of the project are named by the user interface).
		"dotdot":      {map[string]string{"paket.json": ok, "../evil.tabelle.json": "{}", "tabellen/../daten/a.daten.json": "{}"}, "daten/a.daten.json", 0, false},
		"absolute":    {map[string]string{"paket.json": ok, "/tabellen/a.tabelle.json": "{}"}, "tabellen/a.tabelle.json", 0, false},
		"link":        {map[string]string{"paket.json": ok, "tabellen/a.tabelle.json@link": "/etc/passwd", "tabellen/b.tabelle.json": "{}"}, "tabellen/b.tabelle.json", 1, false},
		"no manifest": {map[string]string{"tabellen/a.tabelle.json": "{}"}, "", 0, true},
		"two":         {map[string]string{"a/paket.json": ok, "b/paket.json": ok}, "", 0, true},
	}
	for name, c := range cases {
		src := filepath.Join(dir, strings.ReplaceAll(name, " ", "_")+".zip")
		makePaketZip(t, src, c.entries)
		fsys, closer, err := openPaket(src)
		if err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		l, err := listPaket(fsys)
		closer()
		if c.fail {
			if err == nil {
				t.Errorf("%s: no error", name)
			}
			continue
		}
		if err != nil {
			t.Errorf("%s: %v", name, err)
			continue
		}
		if rels(l) != c.want {
			t.Errorf("%s: listed %q, want %q", name, rels(l), c.want)
		}
		if name != "dotdot" && name != "absolute" && l.Ignored != c.ignored {
			t.Errorf("%s: ignored %d, want %d", name, l.Ignored, c.ignored)
		}
	}
}

func TestPaketLimits(t *testing.T) {
	dir := t.TempDir()
	// Too many files
	many := map[string]string{"paket.json": `{"api": 1}`}
	for i := 0; i <= maxPaketFiles; i++ {
		many["abfragen/q-"+itoa(i)+".abfrage.json"] = "{}"
	}
	src := filepath.Join(dir, "many.zip")
	makePaketZip(t, src, many)
	fsys, closer, _ := openPaket(src)
	if _, err := listPaket(fsys); err == nil {
		t.Error("too many files are listed")
	}
	closer()
	// One file that is too large (the real limit is large: lower it for the test)
	old := maxSize
	maxSize = 1000
	defer func() { maxSize = old }()
	big := filepath.Join(dir, "big.zip")
	makePaketZip(t, big, map[string]string{"paket.json": `{"api": 1}`, "daten/a.daten.json": strings.Repeat("x", 2000)})
	fsys, closer, _ = openPaket(big)
	if _, err := listPaket(fsys); err == nil {
		t.Error("a file that is too large is listed")
	}
	closer()
	// A manifest that is too large
	maxSize = old
	fat := filepath.Join(dir, "fat.zip")
	makePaketZip(t, fat, map[string]string{"paket.json": `{"api": 1, "title": "` + strings.Repeat("x", maxPaketManifest) + `"}`})
	fsys, closer, _ = openPaket(fat)
	if _, err := listPaket(fsys); err == nil {
		t.Error("a manifest that is too large is accepted")
	}
	closer()
	// Not a zip, not a folder
	notZip := filepath.Join(dir, "x.zip")
	os.WriteFile(notZip, []byte("hello"), 0o644)
	if _, _, err := openPaket(notZip); err == nil {
		t.Error("a file that is no zip is opened")
	}
	txt := filepath.Join(dir, "x.txt")
	os.WriteFile(txt, []byte("hello"), 0o644)
	if _, _, err := openPaket(txt); err == nil {
		t.Error("a .txt is opened")
	}
}

func itoa(i int) string {
	if i == 0 {
		return "0"
	}
	var d []byte
	for ; i > 0; i /= 10 {
		d = append([]byte{byte('0' + i%10)}, d...)
	}
	return string(d)
}

func TestPaketFolderAndRead(t *testing.T) {
	dir := t.TempDir()
	pkg := filepath.Join(dir, "pkg")
	os.MkdirAll(filepath.Join(pkg, "tabellen"), 0o755)
	os.WriteFile(filepath.Join(pkg, "paket.json"), []byte(`{"api": 1}`), 0o644)
	os.WriteFile(filepath.Join(pkg, "tabellen", "a.tabelle.json"), []byte(`{"api": 1}`), 0o644)
	os.WriteFile(filepath.Join(pkg, "tabellen", "b.tabelle.json"), []byte("\x00\x01"), 0o644)
	os.WriteFile(filepath.Join(pkg, "tabellen", "c.tabelle.json"), []byte("\xff\xfe"), 0o644)
	if err := os.Symlink(filepath.Join(pkg, "tabellen", "a.tabelle.json"), filepath.Join(pkg, "tabellen", "l.tabelle.json")); err != nil {
		t.Log("no links here")
	}
	l := listOf(t, pkg)
	if !strings.HasPrefix(rels(l), "tabellen/a.tabelle.json,tabellen/b.tabelle.json,tabellen/c.tabelle.json") || strings.Contains(rels(l), "l.tabelle") {
		t.Errorf("folder listing: %s", rels(l))
	}
	if d, err := readPaketEntry(pkg, "tabellen/a.tabelle.json"); err != nil || d.Text != `{"api": 1}` {
		t.Errorf("read: %v", err)
	}
	for _, rel := range []string{"tabellen/b.tabelle.json", "tabellen/c.tabelle.json", "tabellen/gibtsnicht.tabelle.json", "../x.tabelle.json", "paket.json", "tabellen/L.tabelle.json"} {
		if _, err := readPaketEntry(pkg, rel); err == nil {
			t.Errorf("%s: read without an error", rel)
		}
	}
	// PaketRead reads only what was chosen.
	s := &FileService{}
	if r := s.PaketRead(pkg, "tabellen/a.tabelle.json"); r.Err != errPaket {
		t.Errorf("a package that was not chosen: %+v", r)
	}
	r := openPaketResult(pkg)
	if r.Err != "" || r.Path != pkg {
		t.Fatalf("open: %+v", r)
	}
	if r := s.PaketRead(pkg, "tabellen/a.tabelle.json"); r.Err != "" || r.Text != `{"api": 1}` {
		t.Errorf("read: %+v", r)
	}
	if r := s.PaketRead(filepath.Join(dir, "other"), "tabellen/a.tabelle.json"); r.Err != errPaket {
		t.Errorf("another folder: %+v", r)
	}
	s.PaketClose(pkg)
	if r := s.PaketRead(pkg, "tabellen/a.tabelle.json"); r.Err != errPaket {
		t.Errorf("after close: %+v", r)
	}
}

func TestPaketFileName(t *testing.T) {
	cases := map[string]string{"Kundenverwaltung": "kundenverwaltung.zip", "Mein Paket 2": "mein-paket-2.zip", "  ": "paket.zip", "../x": "x.zip", "Äpfel & Birnen": "pfel-birnen.zip", strings.Repeat("a", 80): strings.Repeat("a", 50) + ".zip"}
	for in, want := range cases {
		if got := paketFileName(in); got != want {
			t.Errorf("%q: %q, want %q", in, got, want)
		}
	}
}

// A project folder (or its .monacoframe) is a source without paket.json.
func TestPaketProjectFolder(t *testing.T) {
	dir := t.TempDir()
	proj := filepath.Join(dir, "proj")
	mf := filepath.Join(proj, ".monacoframe")
	os.MkdirAll(filepath.Join(mf, "tabellen"), 0o755)
	os.MkdirAll(filepath.Join(mf, "abfragen"), 0o755)
	os.WriteFile(filepath.Join(mf, "tabellen", "a.tabelle.json"), []byte(`{"api": 1}`), 0o644)
	os.WriteFile(filepath.Join(mf, "abfragen", "q.abfrage.json"), []byte(`{"api": 1}`), 0o644)
	os.WriteFile(filepath.Join(mf, "notiz.txt"), []byte("x"), 0o644)
	os.WriteFile(filepath.Join(proj, "readme.md"), []byte("x"), 0o644)
	for _, src := range []string{proj, mf} {
		l := listOf(t, src)
		if !l.Project || rels(l) != "abfragen/q.abfrage.json,tabellen/a.tabelle.json" || l.Manifest != `{"api": 1}` {
			t.Errorf("%s: %+v", src, l)
		}
		if d, err := readPaketEntry(src, "tabellen/a.tabelle.json"); err != nil || d.Text != `{"api": 1}` {
			t.Errorf("%s: read: %v", src, err)
		}
		if _, err := readPaketEntry(src, "paket.json"); err == nil {
			t.Errorf("%s: paket.json is no file of a package", src)
		}
	}
	if l := listOf(t, mf); l.Ignored != 1 {
		t.Errorf(".monacoframe: ignored %d, want 1 (notiz.txt)", l.Ignored)
	}
	// a real package is not a project
	pkg := filepath.Join(dir, "pkg")
	os.MkdirAll(filepath.Join(pkg, "tabellen"), 0o755)
	os.WriteFile(filepath.Join(pkg, "paket.json"), []byte(`{"api": 1, "title": "T"}`), 0o644)
	if l := listOf(t, pkg); l.Project || !strings.Contains(l.Manifest, `"T"`) {
		t.Errorf("package: %+v", l)
	}
	// nothing there
	empty := filepath.Join(dir, "empty")
	os.MkdirAll(filepath.Join(empty, "src"), 0o755)
	if r := openPaketResult(empty); r.Err != errPaket {
		t.Errorf("empty folder: %+v", r)
	}
	os.MkdirAll(filepath.Join(empty, ".monacoframe"), 0o755)
	if r := openPaketResult(empty); r.Err != errPaket {
		t.Errorf("empty .monacoframe: %+v", r)
	}
	// a zip without paket.json is still refused, also if it looks like a project
	z := filepath.Join(dir, "looks-like-project.zip")
	makePaketZip(t, z, map[string]string{".monacoframe/tabellen/a.tabelle.json": `{"api": 1}`, "tabellen/b.tabelle.json": `{"api": 1}`})
	if r := openPaketResult(z); r.Err != errPaket {
		t.Errorf("zip without paket.json: %+v", r)
	}
}
