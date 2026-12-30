// run.go: the program: the service, the windows of the last session, the Wails application. cmd/monacoframe only gives it
// what the build knows (version, the user interface, the icon).

package app

import (
	"io/fs"
	"os"

	"github.com/wailsapp/wails/v3/pkg/application"

	"monacoframe/internal/platform"
	"monacoframe/internal/plugins"
	"monacoframe/internal/store"
	"monacoframe/internal/themes"
)

// Config is what the program is built from.
type Config struct {
	Version string // the number, the time of the build and the commit, for Help > About
	Assets  fs.FS  // the user interface (frontend/), index.html at the top; plugins/ in it are the ones that come with the program
	Icon    []byte // the Dock icon on macOS, nil elsewhere
}

// Run builds the program and runs it until the last window is closed.
func Run(config Config) error {
	service := &FileService{version: config.Version, settingsFile: store.SettingsPath(), recentFile: store.RecentPath(), themesDir: themes.Path(), pluginsDir: plugins.Path(), pluginsFile: plugins.StatePath()}
	if bundled, err := fs.Sub(config.Assets, "plugins"); err == nil {
		service.bundled = bundled
	}
	windows := &windowSet{sessionFile: store.SessionPath(), session: store.LoadSession(store.SessionPath())}
	service.windows = windows

	webService := newWebService()
	windows.folders = webService

	options := application.Options{
		Name:     "MonacoFrame",
		Icon:     config.Icon, // Dock icon on macOS
		Services: []application.Service{application.NewService(service), application.NewService(webService)},
		Assets: application.AssetOptions{
			Handler: plugins.Handler(service.pluginsDir, application.AssetFileServerFS(config.Assets)),
		},
		// Quitting from outside the windows (Cmd+Q on macOS) goes through the user
		// interfaces too: they ask about unsaved changes.
		ShouldQuit: windows.shouldQuit,
		OnShutdown: func() {
			windows.shutdown()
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
				windows.secondLaunch(data.Args, data.WorkingDir)
			},
		}
	}
	app := application.New(options)
	service.app = app
	windows.app = app

	// The windows of the last session (as the setting says), and what the command line names.
	folder, started := splitArgs(os.Args[1:], "")
	windows.startWindows(store.RestoreMode(store.LoadSettings(service.settingsFile)), folder, started)
	setAppMenu(app, service) // the menu bar of macOS; nothing on other systems

	return app.Run()
}
