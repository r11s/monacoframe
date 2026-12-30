// recent.go: the folders and files opened last, for File > Open Recent. They are
// kept in recent.json next to the settings, the newest first, in one list.
//
// An item is noted as soon as it is opened, not only when MonacoFrame ends, and the file is read and
// written anew every time, so several windows do not overwrite each other and a crash loses nothing.

package store

import (
	"encoding/json"
	"log"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"sync"

	"monacoframe/internal/files"
)

const (
	maxRecentKept  = 40   // items in the file (some may be gone: a drive can come back)
	maxRecentShown = 20   // items offered
	maxRecentPath  = 4096 // longer paths are not noted
)

// recentMu protects recent.json while it is read, changed and written.
var recentMu sync.Mutex

// RecentItem is a folder ("folder") or a file ("file") that was opened.
type RecentItem struct {
	Kind string `json:"kind"`
	Path string `json:"path"`
}

// RecentPath is the place of recent.json, "" if there is none.
func RecentPath() string {
	if dir := ConfigDir(); dir != "" {
		return filepath.Join(dir, "recent.json")
	}
	return ""
}

// validRecent tells if an item may be noted: a known kind and an absolute path that is clean.
func validRecent(item RecentItem) bool {
	return (item.Kind == "folder" || item.Kind == "file") &&
		len(item.Path) > 0 && len(item.Path) <= maxRecentPath &&
		filepath.IsAbs(item.Path) && filepath.Clean(item.Path) == item.Path
}

// loadRecent reads the list. A missing or damaged file gives an empty list; items that are not valid
// are dropped.
func loadRecent(path string) []RecentItem {
	if path == "" {
		return nil
	}
	var list []RecentItem
	data, err := os.ReadFile(path)
	if err != nil || json.Unmarshal(data, &list) != nil {
		return nil
	}
	return slices.DeleteFunc(list, func(item RecentItem) bool { return !validRecent(item) })
}

// saveRecent writes recent.json (through the same safe way as the session).
func saveRecent(path string, list []RecentItem) error {
	if path == "" {
		return nil
	}
	data, err := json.MarshalIndent(list, "", "  ")
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	return files.WriteDocument(path, string(data)+"\n", false)
}

// sameRecent tells if two items are the same folder or file (also with another upper and lower case
// on systems that do not care, or through a link).
func sameRecent(a, b RecentItem) bool {
	if a.Kind != b.Kind {
		return false
	}
	if a.Path == b.Path || (runtime.GOOS == "windows" && strings.EqualFold(a.Path, b.Path)) {
		return true
	}
	oa, errA := os.Stat(a.Path)
	ob, errB := os.Stat(b.Path)
	return errA == nil && errB == nil && os.SameFile(oa, ob)
}

// withRecent puts item in front of the list. It appears only once.
func withRecent(list []RecentItem, item RecentItem) []RecentItem {
	list = slices.DeleteFunc(slices.Clone(list), func(old RecentItem) bool { return sameRecent(old, item) })
	list = slices.Insert(list, 0, item)
	return list[:min(len(list), maxRecentKept)]
}

// exists tells if the item is there now: a folder that is a folder, a file that is no folder.
func (item RecentItem) exists() bool {
	info, err := os.Stat(item.Path)
	if err != nil {
		return false
	}
	if item.Kind == "folder" {
		return info.IsDir()
	}
	return !info.IsDir()
}

// NoteRecent notes a folder (kind "folder") or file (kind "file") that has been opened, in the list in file ("" for
// nowhere). Failing is not worth a message to the user.
func NoteRecent(file, kind, path string) {
	item := RecentItem{Kind: kind, Path: path}
	if file == "" || !validRecent(item) {
		return
	}
	recentMu.Lock()
	defer recentMu.Unlock()
	if err := saveRecent(file, withRecent(loadRecent(file), item)); err != nil {
		log.Print(err)
	}
}

// ListRecent gives the items for the menu, the newest first, without those that cannot be found now.
// They stay in the file: a drive may come back.
func ListRecent(file string) []RecentItem {
	shown := []RecentItem{}
	if file == "" {
		return shown
	}
	recentMu.Lock()
	list := loadRecent(file)
	recentMu.Unlock()
	for _, item := range list {
		if len(shown) == maxRecentShown {
			break
		}
		if item.exists() {
			shown = append(shown, item)
		}
	}
	return shown
}

// ClearRecent empties the list.
func ClearRecent(file string) {
	if file == "" {
		return
	}
	recentMu.Lock()
	defer recentMu.Unlock()
	if err := saveRecent(file, []RecentItem{}); err != nil {
		log.Print(err)
	}
}
