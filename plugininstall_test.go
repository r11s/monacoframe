package main

import (
	"archive/zip"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func writeTree(t *testing.T, dir string, files map[string]string) {
	t.Helper()
	for name, text := range files {
		path := filepath.Join(dir, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
}

func makeZip(t *testing.T, files map[string]string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "plugin.zip")
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	w := zip.NewWriter(f)
	for name, text := range files {
		entry, err := w.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		entry.Write([]byte(text))
	}
	w.Close()
	f.Close()
	return path
}

const demoManifest = `{"api":1,"id":"demo","name":"Demo","version":"1","contributes":{"schemes":"schemes.json"}}`

func code(err error) string {
	if ce, ok := err.(*CodeError); ok {
		return ce.Code + " " + ce.Detail
	}
	if err == nil {
		return ""
	}
	return err.Error()
}

func TestInstallFromFolder(t *testing.T) {
	src, dest := t.TempDir(), filepath.Join(t.TempDir(), "plugins")
	// The folder may have any name; extra files are not copied.
	writeTree(t, src, map[string]string{"plugin.json": demoManifest, "schemes.json": `{"schemes":[]}`, "run.exe": "x", "sub/other.txt": "y"})
	id, err := installPlugin(src, dest)
	if err != nil || id != "demo" {
		t.Fatalf("got %q %v", id, err)
	}
	for _, name := range []string{"plugin.json", "schemes.json"} {
		if _, err := os.Stat(filepath.Join(dest, "demo", name)); err != nil {
			t.Errorf("missing %s", name)
		}
	}
	if _, err := os.Stat(filepath.Join(dest, "demo", "run.exe")); err == nil {
		t.Error("an undeclared file was copied")
	}
	entries, _ := os.ReadDir(dest)
	if len(entries) != 1 {
		t.Errorf("leftovers in the folder: %v", entries)
	}
	// Installing again replaces it.
	writeTree(t, src, map[string]string{"plugin.json": strings.Replace(demoManifest, `"version":"1"`, `"version":"2"`, 1)})
	if _, err := installPlugin(src, dest); err != nil {
		t.Fatal(err)
	}
	data, _ := os.ReadFile(filepath.Join(dest, "demo", "plugin.json"))
	if !strings.Contains(string(data), `"version":"2"`) {
		t.Errorf("not replaced: %s", data)
	}
	if got := listPlugins(nil, dest, nil).Plugins; len(got) != 1 || got[0].Err != "" || got[0].Version != "2" {
		t.Errorf("got %+v", got)
	}
	// What is installed is not copied onto itself.
	if id, err := installPlugin(filepath.Join(dest, "demo"), dest); err != nil || id != "demo" {
		t.Errorf("self: %q %v", id, err)
	}
}

func TestInstallFromZip(t *testing.T) {
	dest := t.TempDir()
	flat := makeZip(t, map[string]string{"plugin.json": demoManifest, "schemes.json": `{}`})
	if id, err := installPlugin(flat, dest); err != nil || id != "demo" {
		t.Fatalf("flat: %q %v", id, err)
	}
	nested := makeZip(t, map[string]string{"demo-1.0/plugin.json": demoManifest, "demo-1.0/schemes.json": `{}`, "__MACOSX/demo-1.0/plugin.json": "junk"})
	if id, err := installPlugin(nested, t.TempDir()); err != nil || id != "demo" {
		t.Fatalf("nested: %q %v", id, err)
	}
	two := makeZip(t, map[string]string{"a/plugin.json": demoManifest, "b/plugin.json": demoManifest})
	if _, err := installPlugin(two, t.TempDir()); !strings.Contains(code(err), "more than one") {
		t.Errorf("two: %v", err)
	}
	none := makeZip(t, map[string]string{"readme.txt": "x"})
	if _, err := installPlugin(none, t.TempDir()); !strings.HasPrefix(code(err), errPluginManifest) {
		t.Errorf("none: %v", err)
	}
	bad := filepath.Join(t.TempDir(), "bad.zip")
	os.WriteFile(bad, []byte("not a zip"), 0o644)
	if _, err := installPlugin(bad, t.TempDir()); !strings.HasPrefix(code(err), errPluginFile) {
		t.Errorf("bad: %v", err)
	}
	// A zip that says it is small and is large: stopped.
	big := makeZip(t, map[string]string{"plugin.json": demoManifest, "schemes.json": `{"a":"` + strings.Repeat("x", maxPluginFile) + `"}`})
	dest2 := t.TempDir()
	if _, err := installPlugin(big, dest2); !strings.Contains(code(err), "too large") {
		t.Errorf("big: %v", err)
	}
	if entries, _ := os.ReadDir(dest2); len(entries) != 0 {
		t.Errorf("a failed install left %v", entries)
	}
}

func TestInstallMistakes(t *testing.T) {
	cases := map[string]map[string]string{
		"no manifest":  {"x.txt": "x"},
		"no json":      {"plugin.json": "{"},
		"bad id":       {"plugin.json": `{"api":1,"id":"../evil","name":"x"}`},
		"upper id":     {"plugin.json": `{"api":1,"id":"Demo","name":"x"}`},
		"other api":    {"plugin.json": `{"api":9,"id":"demo","name":"x"}`},
		"path file":    {"plugin.json": `{"api":1,"id":"demo","name":"x","contributes":{"schemes":"../x.json"}}`},
		"file gone":    {"plugin.json": demoManifest},
		"file no json": {"plugin.json": demoManifest, "schemes.json": "{"},
	}
	for name, files := range cases {
		src, dest := t.TempDir(), t.TempDir()
		writeTree(t, src, files)
		if _, err := installPlugin(src, dest); err == nil {
			t.Errorf("%s: no error", name)
		}
		if entries, _ := os.ReadDir(dest); len(entries) != 0 {
			t.Errorf("%s: left %v", name, entries)
		}
	}
	if _, err := installPlugin(filepath.Join(t.TempDir(), "none"), t.TempDir()); err == nil {
		t.Error("missing source")
	}
	file := filepath.Join(t.TempDir(), "a.txt")
	os.WriteFile(file, []byte("x"), 0o644)
	if _, err := installPlugin(file, t.TempDir()); err == nil {
		t.Error("a plain file")
	}
	if _, err := installPlugin(t.TempDir(), ""); err == nil {
		t.Error("no destination")
	}
}

func TestInstallKeepsOldOnFailure(t *testing.T) {
	dest, src := t.TempDir(), t.TempDir()
	writeTree(t, src, map[string]string{"plugin.json": demoManifest, "schemes.json": `{}`})
	if _, err := installPlugin(src, dest); err != nil {
		t.Fatal(err)
	}
	broken := t.TempDir()
	writeTree(t, broken, map[string]string{"plugin.json": demoManifest, "schemes.json": "{"})
	if _, err := installPlugin(broken, dest); err == nil {
		t.Fatal("no error")
	}
	if info := readPlugin(os.DirFS(dest), "demo", "user", ""); info.Err != "" {
		t.Errorf("the plugin that was there is damaged: %+v", info)
	}
}

func TestInstallLimit(t *testing.T) {
	dest := t.TempDir()
	for i := 0; i < maxPlugins; i++ {
		id := "p" + string(rune('a'+i/26)) + string(rune('a'+i%26))
		writeTree(t, dest, map[string]string{id + "/plugin.json": `{"api":1,"id":"` + id + `","name":"x"}`})
	}
	src := t.TempDir()
	writeTree(t, src, map[string]string{"plugin.json": `{"api":1,"id":"extra","name":"x"}`})
	if _, err := installPlugin(src, dest); !strings.HasPrefix(code(err), errPluginLimit) {
		t.Errorf("got %v", err)
	}
	// An update of one that is there is fine.
	writeTree(t, src, map[string]string{"plugin.json": `{"api":1,"id":"paa","name":"y"}`})
	if _, err := installPlugin(src, dest); err != nil {
		t.Errorf("update: %v", err)
	}
}

func TestRemovePlugin(t *testing.T) {
	dest := t.TempDir()
	writeTree(t, dest, map[string]string{"demo/plugin.json": `{}`, "demo/x/y.txt": "y"})
	outside := t.TempDir()
	writeTree(t, outside, map[string]string{"keep.txt": "k"})
	if err := os.Symlink(outside, filepath.Join(dest, "linked")); err != nil {
		t.Log("no links here:", err)
	}
	for _, id := range []string{"", "..", "../x", "a/b", "Demo", "none"} {
		if err := removePlugin(dest, id); !strings.HasPrefix(code(err), errPluginMissing) {
			t.Errorf("%q: %v", id, err)
		}
	}
	if err := removePlugin(dest, "demo"); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(dest, "demo")); err == nil {
		t.Error("still there")
	}
	if _, err := os.Lstat(filepath.Join(dest, "linked")); err == nil {
		if err := removePlugin(dest, "linked"); err != nil {
			t.Fatal(err)
		}
		if _, err := os.Stat(filepath.Join(outside, "keep.txt")); err != nil {
			t.Error("what the link pointed to was deleted")
		}
	}
}

func TestDisabledPlugins(t *testing.T) {
	file := filepath.Join(t.TempDir(), "sub", "plugins.json")
	if got := readDisabled(file); len(got) != 0 {
		t.Fatalf("got %v", got)
	}
	if err := setDisabled(file, "vim-colors", true); err != nil {
		t.Fatal(err)
	}
	if err := setDisabled(file, "demo", true); err != nil {
		t.Fatal(err)
	}
	if got := readDisabled(file); !got["vim-colors"] || !got["demo"] || len(got) != 2 {
		t.Fatalf("got %v", got)
	}
	if err := setDisabled(file, "demo", false); err != nil {
		t.Fatal(err)
	}
	if got := readDisabled(file); got["demo"] || !got["vim-colors"] {
		t.Fatalf("got %v", got)
	}
	if err := setDisabled(file, "../x", true); err == nil {
		t.Error("a bad id")
	}
	if err := setDisabled("", "demo", true); err == nil {
		t.Error("nowhere to keep it")
	}
	os.WriteFile(file, []byte("{"), 0o644)
	if got := readDisabled(file); len(got) != 0 {
		t.Errorf("a wrong file: %v", got)
	}
	os.WriteFile(file, []byte(`{"disabled":["ok","../bad",7]}`), 0o644)
	if got := readDisabled(file); len(got) != 0 {
		t.Errorf("got %v", got) // 7 is no string: the whole file is wrong
	}
	os.WriteFile(file, []byte(`{"disabled":["ok","../bad"]}`), 0o644)
	if got := readDisabled(file); len(got) != 1 || !got["ok"] {
		t.Errorf("got %v", got)
	}

	// Listed and read, but marked.
	bundled := demoFS(goodManifest, `{"schemes":[]}`)
	list := listPlugins(bundled, "", map[string]bool{"demo": true}).Plugins
	if len(list) != 1 || !list[0].Disabled || list[0].Schemes == "" || list[0].Err != "" {
		t.Errorf("got %+v", list)
	}
}

func TestPluginServiceMethods(t *testing.T) {
	dir := t.TempDir()
	s := &FileService{pluginsDir: filepath.Join(dir, "p"), pluginsFile: filepath.Join(dir, "plugins.json")}
	if r := s.SetPluginEnabled("demo", false); r.Err != "" {
		t.Fatalf("%+v", r)
	}
	if !readDisabled(s.pluginsFile)["demo"] {
		t.Error("not kept")
	}
	if r := s.SetPluginEnabled("bad id", false); r.Err == "" {
		t.Error("bad id")
	}
	if r := s.RemovePlugin("none"); r.Err != errPluginMissing {
		t.Errorf("%+v", r)
	}
}

const codeManifest = `{"api":1,"id":"coded","name":"Coded","version":"1","contributes":{"colorizer":"colorizer.js"}}`

func TestInstallPluginWithCode(t *testing.T) {
	files := map[string]string{
		"plugin.json": codeManifest, "colorizer.js": "export const a = 1;", "worker.js": "x",
		"syntax/c.json": "{}", "syntax/deep/er/x.json": "{}",
		".hidden": "no", "bad name!.json": "no", "__MACOSX/x.json": "no", "syntax/.git/config": "no",
	}
	src := t.TempDir()
	writeTree(t, src, files)
	name, hasCode, err := pluginHasCode(src)
	if err != nil || !hasCode || name != "Coded" {
		t.Fatalf("pluginHasCode: %q %v %v", name, hasCode, err)
	}
	for _, from := range []string{src, makeZip(t, files)} {
		dest := t.TempDir()
		id, err := installPlugin(from, dest)
		if err != nil || id != "coded" {
			t.Fatalf("%s: %q %v", from, id, err)
		}
		for _, name := range []string{"plugin.json", "colorizer.js", "worker.js", "syntax/c.json", "syntax/deep/er/x.json"} {
			if _, err := os.Stat(filepath.Join(dest, "coded", filepath.FromSlash(name))); err != nil {
				t.Errorf("%s is not copied: %v", name, err)
			}
		}
		for _, name := range []string{".hidden", "bad name!.json", "__MACOSX", "syntax/.git"} {
			if _, err := os.Stat(filepath.Join(dest, "coded", filepath.FromSlash(name))); err == nil {
				t.Errorf("%s was copied", name)
			}
		}
		list, _ := readPlugins(os.DirFS(dest), "user", dest)
		if len(list) != 1 || list[0].Err != "" || list[0].Colorizer != "colorizer.js" || list[0].Stamp == 0 {
			t.Errorf("listed: %+v", list)
		}
	}
	// A data plugin has no code.
	data := t.TempDir()
	writeTree(t, data, map[string]string{"plugin.json": demoManifest, "schemes.json": `{"schemes":[]}`})
	if _, hasCode, err := pluginHasCode(data); err != nil || hasCode {
		t.Errorf("data plugin: %v %v", hasCode, err)
	}
}

func TestInstallPluginWithCodeMistakes(t *testing.T) {
	// The module is missing / not a .js name / too many files.
	cases := map[string]map[string]string{
		"pluginFile":     {"plugin.json": codeManifest},
		"pluginManifest": {"plugin.json": `{"api":1,"id":"coded","name":"C","contributes":{"colorizer":"../x.js"}}`},
	}
	for want, files := range cases {
		src := t.TempDir()
		writeTree(t, src, files)
		dest := t.TempDir()
		_, err := installPlugin(src, dest)
		if got := code(err); !strings.HasPrefix(got, want) {
			t.Errorf("%s: %s", want, got)
		}
		if entries, _ := os.ReadDir(dest); len(entries) != 0 {
			t.Errorf("%s left %d entries", want, len(entries))
		}
	}
	many := map[string]string{"plugin.json": codeManifest, "colorizer.js": "x"}
	for i := 0; i <= maxTreeFiles; i++ {
		many["d/f"+strings.Repeat("a", 3)+string(rune('a'+i%26))+string(rune('a'+i/26%26))+string(rune('a'+i/676))+".json"] = "{}"
	}
	src := t.TempDir()
	writeTree(t, src, many)
	if _, err := installPlugin(src, t.TempDir()); !strings.HasPrefix(code(err), "pluginFile") {
		t.Errorf("too many files: %s", code(err))
	}
}

// The plugins in plugins/ (not part of the program) must be installable as they are.
func TestRepositoryPluginsInstall(t *testing.T) {
	entries, err := os.ReadDir("plugins")
	if err != nil || len(entries) == 0 {
		t.Fatalf("plugins/: %v", err)
	}
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		src := filepath.Join("plugins", entry.Name())
		dest := t.TempDir()
		id, err := installPlugin(src, dest)
		if err != nil || id != entry.Name() {
			t.Fatalf("%s: %q %v", src, id, err)
		}
		list, _ := readPlugins(os.DirFS(dest), "user", dest)
		if len(list) != 1 || list[0].Err != "" || list[0].License == "" || list[0].Version == "" {
			t.Errorf("%s: %+v", src, list)
		}
		// Every file that the plugin has is copied (no limit, no name that is left out).
		var want, got int
		filepath.WalkDir(src, func(path string, d os.DirEntry, err error) error {
			if err == nil && d.Type().IsRegular() {
				want++
			}
			return nil
		})
		filepath.WalkDir(filepath.Join(dest, id), func(path string, d os.DirEntry, err error) error {
			if err == nil && d.Type().IsRegular() {
				got++
			}
			return nil
		})
		if want != got {
			t.Errorf("%s: %d files, %d copied", src, want, got)
		}
	}
}
