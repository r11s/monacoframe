package app

import (
	"os"
	"reflect"
	"regexp"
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

// Every method that backend.js calls (Call.ByName(`${files}Name`) and `${web}Name`) is a method of the service
// of that name. A misspelled or renamed method would otherwise only show when someone clicks.
func TestBackendJSCallsExistingMethods(t *testing.T) {
	source, err := os.ReadFile("../../frontend/js/backend.js")
	if err != nil {
		t.Fatal(err)
	}
	services := map[string]reflect.Type{
		"files": reflect.TypeOf(&FileService{}),
		"web":   reflect.TypeOf(&WebService{}),
	}
	calls := regexp.MustCompile("Call\\.ByName\\(`\\$\\{(files|web)\\}(\\w+)`").FindAllStringSubmatch(string(source), -1)
	if len(calls) < 40 {
		t.Fatalf("only %d calls found in backend.js: has the form of the calls changed?", len(calls))
	}
	for _, call := range calls {
		if _, ok := services[call[1]].MethodByName(call[2]); !ok {
			t.Errorf("backend.js calls %s.%s, which does not exist", call[1], call[2])
		}
	}
}
