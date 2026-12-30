package files

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"

	"monacoframe/internal/problem"
)

func fileOfSize(t *testing.T, size int) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "f.bin")
	data := make([]byte, size)
	for i := range data {
		data[i] = byte(i % 251)
	}
	if err := os.WriteFile(path, data, 0o644); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestReadSection(t *testing.T) {
	path := fileOfSize(t, 3*sectionSize+100)
	whole, _ := os.ReadFile(path)
	for _, tc := range []struct {
		offset, wantOffset int64
		wantLen            int
	}{
		{0, 0, sectionSize},
		{5, 0, sectionSize},
		{sectionSize - 1, 0, sectionSize},
		{sectionSize, sectionSize, sectionSize},
		{2*sectionSize + 7, 2 * sectionSize, sectionSize},
		{3 * sectionSize, 3 * sectionSize, 100},    // the last, short one
		{3*sectionSize + 99, 3 * sectionSize, 100}, // the last byte
		{10 * sectionSize, 3 * sectionSize, 100},   // behind the end: the last section
		{-5, 0, sectionSize},                       // before the start: the first
	} {
		sec, err := ReadSection(path, tc.offset)
		if err != nil {
			t.Fatalf("offset %d: %v", tc.offset, err)
		}
		if sec.Offset != tc.wantOffset || len(sec.Data) != tc.wantLen || sec.Size != int64(len(whole)) {
			t.Errorf("offset %d: got offset %d, %d bytes, size %d", tc.offset, sec.Offset, len(sec.Data), sec.Size)
		}
		if !bytes.Equal(sec.Data, whole[sec.Offset:sec.Offset+int64(len(sec.Data))]) {
			t.Errorf("offset %d: wrong bytes", tc.offset)
		}
	}
}

func TestReadSectionEmptyAndErrors(t *testing.T) {
	empty := fileOfSize(t, 0)
	sec, err := ReadSection(empty, 0)
	if err != nil || sec.Size != 0 || len(sec.Data) != 0 {
		t.Errorf("empty file: %+v, %v", sec, err)
	}
	if _, err := ReadSection(t.TempDir(), 0); codeOf(err) != problem.NotRegular {
		t.Errorf("folder: got %v", err)
	}
	if _, err := ReadSection("relative.bin", 0); codeOf(err) != problem.NotRegular {
		t.Errorf("relative path: got %v", err)
	}
	if _, err := ReadSection(filepath.Join(t.TempDir(), "none"), 0); err == nil {
		t.Errorf("missing file: want an error")
	}
}

func TestReadDocumentBinaryCode(t *testing.T) {
	path := filepath.Join(t.TempDir(), "b.dat")
	if err := os.WriteFile(path, []byte{'a', 0, 'b'}, 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := ReadDocument(path); codeOf(err) != problem.Binary {
		t.Errorf("zero bytes: got %v", err)
	}
}
