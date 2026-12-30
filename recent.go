// recent.go: the methods of FileService for the list of the folders and files opened last (the list is kept in
// internal/store/recent.go).

package main

import "monacoframe/internal/store"

// NoteRecent notes a folder (kind "folder") or file (kind "file") that has been opened. Failing is
// not worth a message to the user.
func (s *FileService) NoteRecent(kind, path string) { store.NoteRecent(s.recentFile, kind, path) }

// Recent gives the items for the menu, the store.Newest first, without those that cannot be found now.
// They stay in the file: a drive may come back.
func (s *FileService) Recent() []store.RecentItem { return store.ListRecent(s.recentFile) }

// ClearRecent empties the list.
func (s *FileService) ClearRecent() { store.ClearRecent(s.recentFile) }
