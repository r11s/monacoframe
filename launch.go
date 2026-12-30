// launch.go: how the program starts. The command line gives a folder and files to open (splitArgs); the windows of
// the last session come back as the setting says (startWindows); a second start of the program hands its command
// line to the running one (secondLaunch).

package main

import (
	"log"
	"path/filepath"
	"slices"
	"strings"

	"monacoframe/internal/files"
	"monacoframe/internal/store"
)

// splitArgs sorts the arguments of the command line: the first folder is the one to show, all
// files are to be opened. Relative paths are taken from the folder wd (the current one if wd is
// empty).
func splitArgs(args []string, wd string) (folder string, paths []string) {
	for _, arg := range args {
		if arg == "" || strings.HasPrefix(arg, "-psn_") { // macOS adds one when a program is started from the Finder
			continue
		}
		path := arg
		if wd != "" && !filepath.IsAbs(path) {
			path = filepath.Join(wd, path)
		}
		if abs, err := filepath.Abs(path); err == nil {
			path = abs
		}
		if files.IsFolder(path) {
			if folder == "" {
				folder = path
			}
			continue
		}
		paths = append(paths, path)
	}
	return folder, paths
}

// startWindows opens the windows of the start: those of the last session as the setting says, or
// one empty window. The folder and files of the command line go to the window that was used last.
func (s *FileService) startWindows(mode, folder string, paths []string) {
	s.mu.Lock()
	records := store.ToRestore(s.session.Windows, mode)
	if len(records) == 0 {
		records = []store.WindowRecord{{ID: store.NewID()}}
	}
	// The windows that do not come back are forgotten.
	s.session.Windows = slices.Clone(records)
	s.mu.Unlock()

	target := -1
	if folder != "" || len(paths) > 0 {
		target = store.Newest(records)
	}
	for i, rec := range records {
		if i == target {
			s.createWindow(rec, folder, paths)
		} else {
			s.createWindow(rec, "", nil)
		}
	}
}

// secondLaunch is called when the program is started again while it runs: what the command line
// names is opened in a window of this program.
func (s *FileService) secondLaunch(args []string, wd string) {
	folder, paths := splitArgs(args, wd)
	if folder == "" && len(paths) == 0 {
		if ws := s.currentWindow(); ws != nil {
			ws.bringToFront()
		}
		return
	}
	if result := s.openWindow(s.currentWindow(), folder, paths); result.Err != "" {
		log.Print("second launch: ", result.Err)
	}
}
