// page.go: the methods of FileService for the rendered view (the rules are in internal/page).

package main

import (
	"path/filepath"
	"strings"

	"monacoframe/internal/page"
	"monacoframe/internal/platform"
)

// ResourceResult is the answer of PageResource. Data arrives in JavaScript as Base64.
type ResourceResult struct {
	Path   string `json:"path"` // the full path, for the references inside a style sheet
	Type   string `json:"type"`
	Data   []byte `json:"data"`
	Err    string `json:"err"`
	Detail string `json:"detail"`
}

// PageResource reads what the page doc (full path) refers to. base is the file that holds the
// reference ref: the page itself or a style sheet. Only files in the opened folder (folder) or in the
// folder of the page, and below them, are given out, and only the kinds of files above.
func (s *FileService) PageResource(doc, base, ref, folder string) ResourceResult {
	file, err := page.ResourcePath(folder, doc, base, ref)
	if err != nil {
		result := fail(err, "")
		return ResourceResult{Err: result.Err, Detail: result.Detail}
	}
	data, err := page.ReadResource(file)
	if err != nil {
		result := fail(err, filepath.Base(file))
		return ResourceResult{Err: result.Err, Detail: result.Detail}
	}
	return ResourceResult{Path: file, Type: page.ContentType(file), Data: data}
}

// OpenURL shows a web address in the browser of the system (a link in the view).
func (s *FileService) OpenURL(address string) Result {
	if err := page.CheckURL(address); err != nil {
		return fail(err, "")
	}
	if err := platform.OpenURL(strings.TrimSpace(address)); err != nil {
		return fail(err, "")
	}
	return Result{}
}
