package app

import (
	"os"
	"reflect"
	"strings"
	"testing"
)

// Wails finds a method by the name "<package path>.<type>.<method>". The window (frontend/js/backend.js) writes that
// name by hand, so a move of FileService or WebService into another package breaks every call, and the window stays
// empty. This test keeps the two in step.
func TestWailsNamesInBackendJS(t *testing.T) {
	source, err := os.ReadFile("../../frontend/js/backend.js")
	if err != nil {
		t.Fatal(err)
	}
	for name, kind := range map[string]reflect.Type{
		"files": reflect.TypeOf(FileService{}),
		"web":   reflect.TypeOf(WebService{}),
	} {
		want := `const ` + name + ` = "` + kind.PkgPath() + "." + kind.Name() + `.";`
		if !strings.Contains(string(source), want) {
			t.Errorf("backend.js has no line %s", want)
		}
	}
}
