// hex.go: a binary file is shown as hex and ASCII (frontend/js/hexview.js). The file is read in
// sections, so that a large one is no problem.

package main

import (
	"io"
	"os"
	"path/filepath"
)

// So many bytes are shown at once. frontend/js/hexdump.js counts with the same size.
const sectionSize = 64 << 10

// Section is a part of a file.
type Section struct {
	Offset int64  // where it starts (a multiple of sectionSize)
	Size   int64  // of the whole file
	Data   []byte // the bytes
}

// readSection reads the section of the file that holds the byte at offset. Behind the end, for
// example after the file became shorter, it is the last section. Anything but a normal file
// (a folder, a named pipe, a device) gives the error "notRegular".
func readSection(file string, offset int64) (Section, error) {
	if !filepath.IsAbs(file) {
		return Section{}, &CodeError{errNotRegular, filepath.Base(file)}
	}
	// Before opening: opening a named pipe would wait.
	info, err := os.Stat(file)
	if err != nil {
		return Section{}, err
	}
	if !info.Mode().IsRegular() {
		return Section{}, &CodeError{errNotRegular, filepath.Base(file)}
	}
	size := info.Size()
	offset = max(0, min(offset, size-1))
	offset -= offset % sectionSize
	handle, err := os.Open(file)
	if err != nil {
		return Section{}, err
	}
	defer handle.Close()
	data, err := io.ReadAll(io.NewSectionReader(handle, offset, sectionSize))
	if err != nil {
		return Section{}, err
	}
	return Section{Offset: offset, Size: size, Data: data}, nil
}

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
	section, err := readSection(path, offset)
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
