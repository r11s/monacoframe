// MonacoFrame is a simple editor in its own window: the editor of VS Code
// (Monaco) in a Wails program, for Windows, Linux and macOS.
//
// The program follows the MVC pattern:
//
//	Model       model.go             reads and writes text files
//	Controller  controller.go        the dialogs, and the calls from the window
//	            frontend/js/app.js   what happens on buttons and keys
//	View        frontend/            the page with Monaco (view.js)
//
// main.go only puts the parts together.
package main

import (
	"embed"
	"os"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// assets is the folder frontend/ with the user interface, built into the
// program. The go:embed line is an instruction to the compiler, even though it
// starts with "//".
//
//go:embed all:frontend
var assets embed.FS

func main() {
	files := &FileService{args: os.Args[1:]}

	app := application.New(application.Options{
		Name:     "MonacoFrame",
		Services: []application.Service{application.NewService(files)},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
	})

	win := app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:     "MonacoFrame",
		Width:     1100,
		Height:    720,
		MinWidth:  480,
		MinHeight: 320,
		URL:       "/",
	})
	files.attach(app, win)

	if err := app.Run(); err != nil {
		panic(err)
	}
}
