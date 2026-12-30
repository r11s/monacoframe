// MonacoFrame is a simple editor in its own window: the editor of VS Code
// (Monaco) in a Wails program, for Windows, Linux and macOS.
//
// The program follows the MVC pattern:
//
//	Model       internal/...         reads and writes files, keeps the settings and
//	                                 the session, finds the plugins (no Wails here)
//	Controller  internal/app         the dialogs, the windows, and the calls from the window
//	            frontend/js/app/     what happens on buttons and keys
//	View        frontend/            the page with Monaco (editor/view.js), the tabs and
//	                                 the file tree (ui/tree.js)
//
// internal/app is the program with several windows (windowSet: windows.go, closing.go, launch.go,
// window.go); its other files are the methods of FileService for one topic each (plugins,
// color schemes, recent lists, pages, hex view). This package only puts the parts together:
// the version, the user interface, the icon. The README has a map of all packages.
package main

import (
	"fmt"
	"os"

	"monacoframe/frontend"
	"monacoframe/internal/app"
)

func main() {
	err := app.Run(app.Config{Version: describe(version, built, commit), Assets: frontend.Files, Icon: appIcon})
	if err != nil {
		fmt.Fprintln(os.Stderr, "monacoframe:", err)
		os.Exit(1)
	}
}
