// Package platform is what differs between Windows, macOS and Linux: the trash, showing a file in the file manager,
// opening an address in the browser, and whether a second start of the program can hand over to the first. Each
// system has a file of its own (platform_windows.go, platform_darwin.go, platform_other.go); all have the same four
// functions: Trash, Reveal, OpenURL and SingleInstancePossible.
package platform
