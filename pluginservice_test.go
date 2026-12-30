package main

import (
	"path/filepath"
	"testing"

	"monacoframe/internal/plugins"
	"testing/fstest"
)

const goodManifest = `{"api":1,"id":"demo","name":"Demo","version":"1.2","description":"d","license":"MIT","contributes":{"schemes":"schemes.json"}}`

// demoFS has the folder "demo" at its top.
func demoFS(manifest, schemes string) fstest.MapFS {
	return fstest.MapFS{
		"demo/plugin.json":  {Data: []byte(manifest)},
		"demo/schemes.json": {Data: []byte(schemes)},
	}
}

func TestPluginFilesService(t *testing.T) {
	s := &FileService{bundled: demoFS(goodManifest, `{}`)}
	// demoFS has the folder "demo" at its top.
	if got := s.PluginFiles(); len(got.Plugins) != 1 || got.Plugins[0].ID != "demo" {
		t.Fatalf("got %+v", got)
	}
}

func TestPluginServiceMethods(t *testing.T) {
	dir := t.TempDir()
	s := &FileService{pluginsDir: filepath.Join(dir, "p"), pluginsFile: filepath.Join(dir, "plugins.json")}
	if r := s.SetPluginEnabled("demo", false); r.Err != "" {
		t.Fatalf("%+v", r)
	}
	if !plugins.Disabled(s.pluginsFile)["demo"] {
		t.Error("not kept")
	}
	if r := s.SetPluginEnabled("bad id", false); r.Err == "" {
		t.Error("bad id")
	}
	if r := s.RemovePlugin("none"); r.Err != "pluginMissing" {
		t.Errorf("%+v", r)
	}
}
