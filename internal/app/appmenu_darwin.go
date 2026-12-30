// appmenu_darwin.go: the menu bar of macOS.
//
// macOS always shows a menu with the name of the program at the top of the
// screen. Without a menu of its own Wails fills it with a default one, and that
// is not good for MonacoFrame: its Help menu loads wails.io into the window of the
// editor, View > Reload throws away the page (and the text that was not saved),
// and its zoom keys fight with the font size keys of MonacoFrame. So this is the
// menu that macOS expects, and nothing more: the real menu is in the window.
//
// Edit stays, with Wails' own entries: in a web view the keys Cmd+C, Cmd+V, Cmd+Z
// and the like reach the editor through this menu.

package app

import (
	"github.com/wailsapp/wails/v3/pkg/application"
)

// setAppMenu sets the menu bar.
func setAppMenu(app *application.App, service *FileService) {
	menu := application.NewMenu()

	program := menu.AddSubmenu("MonacoFrame")
	// The dialog is part of the window, so the user interface opens it: the one in front.
	program.Add("About MonacoFrame").OnClick(func(*application.Context) {
		app.Event.Emit("app:about", service.windows.currentKey())
	})
	program.AddSeparator()
	program.AddRole(application.ServicesMenu)
	program.AddSeparator()
	program.AddRole(application.Hide)
	program.AddRole(application.HideOthers)
	program.AddRole(application.UnHide)
	program.AddSeparator()
	program.AddRole(application.Quit) // goes through ShouldQuit: asks about unsaved changes

	menu.AddRole(application.EditMenu)

	view := menu.AddSubmenu("View")
	view.AddRole(application.ToggleFullscreen)

	menu.AddRole(application.WindowMenu)

	app.Menu.Set(menu)
}
