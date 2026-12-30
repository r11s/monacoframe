// hex.go: a binary file is shown as hex and ASCII (frontend/js/editor/hexview.js). The file is read in
// sections, so that a large one is no problem.

package files

import (
	"io"
	"os"
	"path/filepath"

	"monacoframe/internal/problem"
)

// So many bytes are shown at once. frontend/js/editor/hexdump.js counts with the same size.
const sectionSize = 64 << 10

// Section is a part of a file.
type Section struct {
	Offset int64  // where it starts (a multiple of sectionSize)
	Size   int64  // of the whole file
	Data   []byte // the bytes
}

// ReadSection reads the section of the file that holds the byte at offset. Behind the end, for
// example after the file became shorter, it is the last section. Anything but a normal file
// (a folder, a named pipe, a device) gives the error "notRegular".
func ReadSection(file string, offset int64) (Section, error) {
	if !filepath.IsAbs(file) {
		return Section{}, problem.New(problem.NotRegular, filepath.Base(file))
	}
	// Before opening: opening a named pipe would wait.
	info, err := os.Stat(file)
	if err != nil {
		return Section{}, err
	}
	if !info.Mode().IsRegular() {
		return Section{}, problem.New(problem.NotRegular, filepath.Base(file))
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
