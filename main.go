// MonacoFrame is a simple editor in its own window: the editor of VS Code
// (Monaco) in a Wails program, for Windows, Linux and macOS.
//
// The program follows the MVC pattern:
//
//	Model       model.go             reads and writes text files, lists folders
//	Controller  controller.go        the dialogs, and the calls from the window
//	            frontend/js/app.js   what happens on buttons and keys
//	View        frontend/            the page with Monaco (view.js), the tabs and
//	                                 the file tree (tree.js)
//
// session.go and window.go remember between two runs where the window was and
// what it showed. main.go only puts the parts together.
package main

import (
	"embed"
	"os"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// assets is the folder frontend/ with the user interface, built into the
// program. The go:embed line is an instruction to the compiler, even though it
// starts with "//".
//
//go:embed all:frontend
var assets embed.FS

func main() {
	files := &FileService{args: os.Args[1:], sessionFile: sessionPath(), settingsFile: settingsPath(), recentFile: recentPath(), themesDir: themesPath()}
	files.session = loadSession(files.sessionFile)

	webService := newWebService()

	app := application.New(application.Options{
		Name:     "MonacoFrame",
		Icon:     appIcon, // Dock icon on macOS, see icon_darwin.go
		Services: []application.Service{application.NewService(files), application.NewService(webService)},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		// Quitting from outside the window (Cmd+Q on macOS) goes through the user
		// interface too: it asks about unsaved changes.
		ShouldQuit: files.shouldQuit,
		OnShutdown: func() {
			files.shutdown()
			webService.close()
		},
	})

	options := application.WebviewWindowOptions{
		Title:     "MonacoFrame",
		Width:     standardWidth,
		Height:    standardHeight,
		MinWidth:  minWidth,
		MinHeight: minHeight,
		URL:       "/",
	}
	// The window as it was when closed. If it is not on any screen now, the
	// user interface puts it right (FileService.LoadSession).
	last := files.session.Window
	if usable(last) {
		options.InitialPosition = application.WindowXY
		options.X, options.Y = last.X, last.Y
		options.Width, options.Height = last.Width, last.Height
	}
	win := app.Window.NewWithOptions(options)

	// memory keeps track of where the window is: it looks again on every move
	// and resize.
	memory := &windowMemory{win: win, minW: minWidth, minH: minHeight}
	if usable(last) {
		memory.load(*last)
	}
	for _, event := range []events.WindowEventType{events.Common.WindowDidMove,
		events.Common.WindowDidResize, events.Common.WindowMaximise,
		events.Common.WindowUnMaximise} {
		win.OnWindowEvent(event, func(*application.WindowEvent) {
			memory.note()
			files.windowMoved()
		})
	}
	files.attach(app, win, memory)
	setAppMenu(app) // the menu bar of macOS; nothing on other systems

	if err := app.Run(); err != nil {
		panic(err)
	}
}
