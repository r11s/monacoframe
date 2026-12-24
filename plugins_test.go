package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
)

const goodManifest = `{"api":1,"id":"demo","name":"Demo","version":"1.2","description":"d","license":"MIT","contributes":{"schemes":"schemes.json"}}`

func demoFS(manifest, schemes string) fstest.MapFS {
	return fstest.MapFS{
		"demo/plugin.json":  {Data: []byte(manifest)},
		"demo/schemes.json": {Data: []byte(schemes)},
	}
}

func TestReadPluginGood(t *testing.T) {
	info := readPlugin(demoFS(goodManifest, `{"schemes":[]}`), "demo", "bundled", "")
	if info.Err != "" || info.Name != "Demo" || info.Version != "1.2" || info.License != "MIT" || info.Schemes != `{"schemes":[]}` {
		t.Fatalf("got %+v", info)
	}
}

func TestReadPluginWithoutContributions(t *testing.T) {
	fsys := fstest.MapFS{"demo/plugin.json": {Data: []byte(`{"api":1,"id":"demo","name":"Only a name"}`)}}
	info := readPlugin(fsys, "demo", "user", "/x")
	if info.Err != "" || info.Schemes != "" || info.Dir != "/x" {
		t.Fatalf("got %+v", info)
	}
}

func TestReadPluginMistakes(t *testing.T) {
	cases := []struct {
		name     string
		fsys     fstest.MapFS
		code     string
		contains string
	}{
		{"no manifest", fstest.MapFS{"demo/other.txt": {}}, errPluginManifest, "missing"},
		{"no JSON", demoFS(`{`, `{}`), errPluginManifest, "JSON"},
		{"other api", demoFS(`{"api":2,"id":"demo","name":"x"}`, `{}`), errPluginAPI, "2"},
		{"no api", demoFS(`{"id":"demo","name":"x"}`, `{}`), errPluginAPI, "0"},
		{"other id", demoFS(`{"api":1,"id":"other","name":"x"}`, `{}`), errPluginManifest, "folder"},
		{"no name", demoFS(`{"api":1,"id":"demo"}`, `{}`), errPluginManifest, "name"},
		{"path as file", demoFS(`{"api":1,"id":"demo","name":"x","contributes":{"schemes":"../x.json"}}`, `{}`), errPluginManifest, "schemes"},
		{"file is no json name", demoFS(`{"api":1,"id":"demo","name":"x","contributes":{"schemes":"a.txt"}}`, `{}`), errPluginManifest, "schemes"},
		{"file missing", demoFS(`{"api":1,"id":"demo","name":"x","contributes":{"schemes":"none.json"}}`, `{}`), errPluginFile, "missing"},
		{"file not JSON", demoFS(goodManifest, `{`), errPluginFile, "JSON"},
		{"file not UTF-8", demoFS(goodManifest, "{\"a\":\"\xff\"}"), errPluginFile, "UTF-8"},
		{"file too large", demoFS(goodManifest, `{"a":"`+strings.Repeat("x", maxPluginFile)+`"}`), errPluginFile, "large"},
		{"manifest too large", demoFS(`{"api":1,"id":"demo","name":"`+strings.Repeat("x", maxPluginManifest)+`"}`, `{}`), errPluginManifest, "large"},
	}
	for _, c := range cases {
		info := readPlugin(c.fsys, "demo", "bundled", "")
		if info.Err != c.code || !strings.Contains(info.Detail, c.contains) {
			t.Errorf("%s: got err %q detail %q", c.name, info.Err, info.Detail)
		}
	}
}

func TestListPluginsUserReplacesBundled(t *testing.T) {
	bundled := fstest.MapFS{
		"vim-colors/plugin.json":  {Data: []byte(`{"api":1,"id":"vim-colors","name":"Bundled"}`)},
		"vim-colors/schemes.json": {Data: []byte(`{}`)},
		"other/plugin.json":       {Data: []byte(`{"api":1,"id":"other","name":"Other"}`)},
		".hidden/plugin.json":     {Data: []byte(`{}`)},
		"file.txt":                {Data: []byte(`x`)},
	}
	dir := t.TempDir()
	write := func(path, text string) {
		path = filepath.Join(dir, filepath.FromSlash(path))
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	write("vim-colors/plugin.json", `{"api":1,"id":"vim-colors","name":"Mine"}`)
	write("mine/plugin.json", `{"api":1,"id":"mine","name":"Mine too"}`)
	write("broken/plugin.json", `{`)
	result := listPlugins(bundled, dir, nil)
	var names []string
	for _, p := range result.Plugins {
		names = append(names, p.ID+":"+p.Source+":"+p.Name+":"+p.Err)
	}
	want := "other:bundled:Other: vim-colors:user:Mine: broken:user:broken:pluginManifest mine:user:Mine too:"
	if got := strings.Join(names, " "); got != want {
		t.Fatalf("got  %s\nwant %s", got, want)
	}
	if result.Dir != dir || result.Cut {
		t.Fatalf("got %+v", result)
	}

	// A copy with a mistake does not take away the plugin that works.
	write("vim-colors/plugin.json", `{`)
	result = listPlugins(bundled, dir, nil)
	count := 0
	for _, p := range result.Plugins {
		if p.ID == "vim-colors" {
			count++
		}
	}
	if count != 2 {
		t.Fatalf("both are listed, got %d", count)
	}
}

func TestListPluginsNothingThere(t *testing.T) {
	result := listPlugins(nil, filepath.Join(t.TempDir(), "none"), nil)
	if result.Plugins == nil || len(result.Plugins) != 0 {
		t.Fatalf("got %+v", result)
	}
	if result := listPlugins(nil, "", nil); result.Plugins == nil || result.Dir != "" {
		t.Fatalf("got %+v", result)
	}
}

func TestListPluginsLimit(t *testing.T) {
	fsys := fstest.MapFS{}
	for i := 0; i < maxPlugins+3; i++ {
		id := "p" + string(rune('a'+i/26)) + string(rune('a'+i%26))
		fsys[id+"/plugin.json"] = &fstest.MapFile{Data: []byte(`{"api":1,"id":"` + id + `","name":"x"}`)}
	}
	list, cut := readPlugins(fsys, "bundled", "")
	if len(list) != maxPlugins || !cut {
		t.Fatalf("got %d, cut %v", len(list), cut)
	}
}

func TestBundledPluginIsGood(t *testing.T) {
	// The plugins that come with the program must be ones the loader accepts.
	list, cut := readPlugins(os.DirFS("frontend/plugins"), "bundled", "")
	if len(list) < 2 || cut {
		t.Fatalf("got %d plugins", len(list))
	}
	for _, info := range list {
		if info.Err != "" || info.Schemes == "" || info.License == "" || info.Version == "" {
			t.Errorf("%s: err %q %q, %+v", info.ID, info.Err, info.Detail, info)
		}
	}
}

func TestPluginFilesService(t *testing.T) {
	s := &FileService{bundled: demoFS(goodManifest, `{}`)}
	// demoFS has the folder "demo" at its top.
	if got := s.PluginFiles(); len(got.Plugins) != 1 || got.Plugins[0].ID != "demo" {
		t.Fatalf("got %+v", got)
	}
}
