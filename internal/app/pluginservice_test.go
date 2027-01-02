package app

import (
	"os"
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

// A plugin with code is installed only for the path that InstallPlugin has answered pluginCode with, once.
func TestInstallPluginAtNeedsTheQuestion(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "src", "codey")
	for name, text := range map[string]string{
		"plugin.json":  `{"api":1,"id":"codey","name":"Codey","version":"1","description":"d","license":"MIT","contributes":{"colorizer":"colorizer.js"}}`,
		"colorizer.js": "export function start() {}\n",
	} {
		if err := os.MkdirAll(src, 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(src, name), []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	s := &FileService{pluginsDir: filepath.Join(dir, "plugins"), pluginsFile: filepath.Join(dir, "plugins.json")}
	installed := func() bool {
		_, err := os.Stat(filepath.Join(s.pluginsDir, "codey", "colorizer.js"))
		return err == nil
	}
	// Not asked about: refused.
	if r := s.InstallPluginAt(src); r.Err != "pluginNotAsked" || installed() {
		t.Fatalf("without the question: %+v installed=%v", r, installed())
	}
	// Asked about another path: refused, and the answer is used up.
	if r := s.installChosen(src); r.Err != plugins.ErrCode {
		t.Fatalf("installChosen: %+v", r)
	}
	if r := s.InstallPluginAt(filepath.Join(dir, "src", "codey", ".")); r.Err != "" || !installed() {
		t.Fatalf("after the question: %+v installed=%v", r, installed())
	}
	// Once only.
	if err := os.RemoveAll(filepath.Join(s.pluginsDir, "codey")); err != nil {
		t.Fatal(err)
	}
	if r := s.InstallPluginAt(src); r.Err != "pluginNotAsked" || installed() {
		t.Fatalf("second time: %+v installed=%v", r, installed())
	}
	// Another path than the asked one.
	s.installChosen(src)
	other := filepath.Join(dir, "other")
	if err := os.Rename(src, other); err != nil {
		t.Fatal(err)
	}
	if r := s.InstallPluginAt(other); r.Err != "pluginNotAsked" {
		t.Fatalf("other path: %+v", r)
	}
}

// A plugin without code needs no question.
func TestInstallPluginAtWithoutCode(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "src")
	if err := os.MkdirAll(src, 0o755); err != nil {
		t.Fatal(err)
	}
	for name, text := range map[string]string{"plugin.json": goodManifest, "schemes.json": "{}"} {
		if err := os.WriteFile(filepath.Join(src, name), []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	s := &FileService{pluginsDir: filepath.Join(dir, "plugins"), pluginsFile: filepath.Join(dir, "plugins.json")}
	if r := s.InstallPluginAt(src); r.Err != "" || r.Name != "demo" {
		t.Fatalf("%+v", r)
	}
}
