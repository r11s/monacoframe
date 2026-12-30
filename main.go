// MonacoFrame is a simple editor in its own window: the editor of VS Code
// (Monaco) in a Wails program, for Windows, Linux and macOS.
//
// The program follows the MVC pattern:
//
//	Model       internal/...         reads and writes files, keeps the settings and
//	                                 the session, finds the plugins (no Wails here)
//	Controller  controller.go        the dialogs, and the calls from the window
//	            frontend/js/app.js   what happens on buttons and keys
//	View        frontend/            the page with Monaco (view.js), the tabs and
//	                                 the file tree (tree.js)
//
// windows.go, closing.go, launch.go and window.go are the program with several
// windows; the other files in this folder are the methods of FileService for one
// topic each (plugins, color schemes, recent lists, pages, hex view). main.go only
// puts the parts together. The README has a map of all packages.
package main

import (
	"embed"
	"io/fs"
	"os"

	"github.com/wailsapp/wails/v3/pkg/application"

	"monacoframe/internal/platform"
	"monacoframe/internal/plugins"
	"monacoframe/internal/store"
	"monacoframe/internal/themes"
)

// assets is the folder frontend/ with the user interface, built into the
// program. The go:embed line is an instruction to the compiler, even though it
// starts with "//".
//
//go:embed all:frontend
var assets embed.FS

func main() {
	service := &FileService{sessionFile: store.SessionPath(), settingsFile: store.SettingsPath(), recentFile: store.RecentPath(), themesDir: themes.Path(), pluginsDir: plugins.Path(), pluginsFile: plugins.StatePath()}
	if bundled, err := fs.Sub(assets, "frontend/plugins"); err == nil {
		service.bundled = bundled
	}
	service.session = store.LoadSession(service.sessionFile)

	webService := newWebService()
	service.web = webService

	options := application.Options{
		Name:     "MonacoFrame",
		Icon:     appIcon, // Dock icon on macOS, see icon_darwin.go
		Services: []application.Service{application.NewService(service), application.NewService(webService)},
		Assets: application.AssetOptions{
			Handler: plugins.Handler(service.pluginsDir, application.AssetFileServerFS(assets)),
		},
		// Quitting from outside the windows (Cmd+Q on macOS) goes through the user
		// interfaces too: they ask about unsaved changes.
		ShouldQuit: service.shouldQuit,
		OnShutdown: func() {
			service.shutdown()
			webService.close()
		},
	}
	// Starting the program again while it runs opens a window in the running one. Where the system
	// cannot do that (no session bus on Linux), every start is a program of its own.
	if platform.SingleInstancePossible() {
		options.SingleInstance = &application.SingleInstanceOptions{
			UniqueID: "io.github.r11s.monacoframe",
			OnSecondInstanceLaunch: func(data application.SecondInstanceData) {
				if len(data.Args) > 0 {
					data.Args = data.Args[1:] // the first is the name of the program
				}
				service.secondLaunch(data.Args, data.WorkingDir)
			},
		}
	}
	app := application.New(options)
	service.app = app

	// The windows of the last session (as the setting says), and what the command line names.
	folder, started := splitArgs(os.Args[1:], "")
	service.startWindows(store.RestoreMode(store.LoadSettings(service.settingsFile)), folder, started)
	setAppMenu(app, service) // the menu bar of macOS; nothing on other systems

	if err := app.Run(); err != nil {
		panic(err)
	}
}
