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
// session.go and window.go remember between two runs where the windows were and
// what they showed; windows.go is the program with several windows. main.go only
// puts the parts together.
package main

import (
	"embed"
	"io/fs"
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
	files := &FileService{sessionFile: sessionPath(), settingsFile: settingsPath(), recentFile: recentPath(), themesDir: themesPath(), pluginsDir: pluginsPath(), pluginsFile: pluginsStatePath()}
	if bundled, err := fs.Sub(assets, "frontend/plugins"); err == nil {
		files.bundled = bundled
	}
	files.session = loadSession(files.sessionFile)

	webService := newWebService()
	files.web = webService

	options := application.Options{
		Name:     "MonacoFrame",
		Icon:     appIcon, // Dock icon on macOS, see icon_darwin.go
		Services: []application.Service{application.NewService(files), application.NewService(webService)},
		Assets: application.AssetOptions{
			Handler: pluginFileHandler(files.pluginsDir, application.AssetFileServerFS(assets)),
		},
		// Quitting from outside the windows (Cmd+Q on macOS) goes through the user
		// interfaces too: they ask about unsaved changes.
		ShouldQuit: files.shouldQuit,
		OnShutdown: func() {
			files.shutdown()
			webService.close()
		},
	}
	// Starting the program again while it runs opens a window in the running one. Where the system
	// cannot do that (no session bus on Linux), every start is a program of its own.
	if singleInstancePossible() {
		options.SingleInstance = &application.SingleInstanceOptions{
			UniqueID: "io.github.r11s.monacoframe",
			OnSecondInstanceLaunch: func(data application.SecondInstanceData) {
				if len(data.Args) > 0 {
					data.Args = data.Args[1:] // the first is the name of the program
				}
				files.secondLaunch(data.Args, data.WorkingDir)
			},
		}
	}
	app := application.New(options)
	files.app = app

	// The windows of the last session (as the setting says), and what the command line names.
	folder, started := splitArgs(os.Args[1:], "")
	files.startWindows(restoreMode(loadSettings(files.settingsFile)), folder, started)
	setAppMenu(app, files) // the menu bar of macOS; nothing on other systems

	if err := app.Run(); err != nil {
		panic(err)
	}
}
