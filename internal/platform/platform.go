// Package platform is what differs between Windows, macOS and Linux: the trash, showing a file in the file manager,
// opening an address in the browser, and whether a second start of the program can hand over to the first. Each
// system has a file of its own (platform_windows.go, platform_darwin.go, platform_other.go); all have the same four
// functions: Trash, Reveal, OpenURL and SingleInstancePossible.
package platform

import (
	"errors"
	"strings"
)

// errWildcard is the answer for a path that Windows would read as more than one file or as part of a command line.
var errWildcard = errors.New("the path has a character (* ? \") that no file name on Windows has")

// checkWindowsPath refuses a path with "*", "?" or a quote. No name of a file or folder on Windows has them, so such a
// path is never a real one. SHFileOperation would take "*" and "?" as wildcards (and delete many files), and a quote
// would end the quoted path in the command line of the Explorer. The function has no system call in it, so it is
// tested on every system; platform_windows.go uses it.
func checkWindowsPath(path string) error {
	if strings.ContainsAny(path, "*?\"") {
		return errWildcard
	}
	return nil
}
