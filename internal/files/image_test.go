package files

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"

	"monacoframe/internal/problem"
)

func TestImageMime(t *testing.T) {
	for path, want := range map[string]string{
		"a.png": "image/png", "dir/A.PNG": "image/png", "x.jpg": "image/jpeg", "x.JPEG": "image/jpeg", "x.jpe": "image/jpeg",
		"x.gif": "image/gif", "x.bmp": "image/bmp", "x.ico": "image/x-icon", "x.webp": "image/webp", "x.avif": "image/avif",
		"x.svg": "", "X.SVG": "", "x.svgz": "", "x.txt": "", "png": "", "x.png.txt": "", "": "",
	} {
		if got := ImageMime(path); got != want {
			t.Errorf("ImageMime(%q) = %q, want %q", path, got, want)
		}
	}
}

func TestReadPicture(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "p.png")
	data := []byte{0x89, 'P', 'N', 'G', 0, 1, 2, 3}
	if err := os.WriteFile(path, data, 0o644); err != nil {
		t.Fatal(err)
	}
	pic, err := ReadPicture(path)
	if err != nil {
		t.Fatal(err)
	}
	if pic.Name != "p.png" || pic.Mime != "image/png" || !bytes.Equal(pic.Data, data) || !filepath.IsAbs(pic.Path) {
		t.Errorf("unexpected picture: %+v", pic)
	}
}

func TestReadPictureErrors(t *testing.T) {
	dir := t.TempDir()
	folder := filepath.Join(dir, "folder.png")
	if err := os.Mkdir(folder, 0o755); err != nil {
		t.Fatal(err)
	}
	if _, err := ReadPicture(folder); codeOf(err) != problem.IsDir {
		t.Errorf("folder: got %v", err)
	}
	big := filepath.Join(dir, "big.png")
	if err := os.WriteFile(big, make([]byte, 100), 0o644); err != nil {
		t.Fatal(err)
	}
	old := maxImage
	maxImage = 50
	defer func() { maxImage = old }()
	if _, err := ReadPicture(big); codeOf(err) != problem.TooLarge {
		t.Errorf("too large: got %v", err)
	}
	if _, err := ReadPicture(filepath.Join(dir, "none.png")); err == nil {
		t.Errorf("missing file: want an error")
	}
}
