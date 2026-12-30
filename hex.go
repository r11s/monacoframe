// hex.go: the methods of FileService for the hex view of a binary file (the reading is in internal/files/hex.go).

package main

import (
	"os"
	"path/filepath"

	"monacoframe/internal/files"
)

// HexResult is the answer of FileSection. Data arrives in JavaScript as Base64.
type HexResult struct {
	Offset int64  `json:"offset"`
	Size   int64  `json:"size"`
	Data   []byte `json:"data"`
	Err    string `json:"err"`
	Detail string `json:"detail"`
}

// FileSection reads a part of a file for the hex view (the saved file, never the text of a tab).
func (s *FileService) FileSection(path string, offset int64) HexResult {
	section, err := files.ReadSection(path, offset)
	if err != nil {
		result := fail(err, filepath.Base(path))
		return HexResult{Err: result.Err, Detail: result.Detail}
	}
	return HexResult{Offset: section.Offset, Size: section.Size, Data: section.Data}
}

// binaryResult is the answer for a file that is no text (it has zero bytes): the user interface shows
// it as hex and asks for the sections itself.
func binaryResult(path string) Result {
	path, err := filepath.Abs(path)
	if err != nil {
		return fail(err, filepath.Base(path))
	}
	info, err := os.Stat(path)
	if err != nil {
		return fail(err, filepath.Base(path))
	}
	return Result{Path: path, Name: filepath.Base(path), Binary: true, Size: info.Size()}
}
