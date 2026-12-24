// image.go: pictures. A file with the ending of a picture is not opened in the editor: the
// user interface shows it (frontend/js/imageview.js). Go only reads the bytes.

package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// maxImage is the largest picture that is opened (it goes to the user interface as text, a third
// larger). A variable, so that the tests can make it small.
var maxImage int64 = 32 << 20

// The endings of the pictures that the web view of every system shows, with their types. SVG is text, but it
// is shown as a picture like the others (as a vector picture, see imageview.js); its text is not edited.
var imageTypes = map[string]string{
	".png":  "image/png",
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".jpe":  "image/jpeg",
	".gif":  "image/gif",
	".bmp":  "image/bmp",
	".ico":  "image/x-icon",
	".webp": "image/webp",
	".avif": "image/avif",
	".svg":  "image/svg+xml",
}

// imageMime is the type of a picture by the ending of its name ("" if it is not a picture).
func imageMime(path string) string {
	return imageTypes[strings.ToLower(filepath.Ext(path))]
}

// Picture is a picture file that was read.
type Picture struct {
	Path string // the full path
	Name string // the name of the file
	Mime string // the type, "image/png" ...
	Data []byte // the bytes of the file
}

// readPicture reads a picture file. Folders and files above maxImage give a *CodeError.
func readPicture(path string) (Picture, error) {
	path, err := filepath.Abs(path)
	if err != nil {
		return Picture{}, err
	}
	info, err := os.Stat(path)
	if err != nil {
		return Picture{}, err
	}
	name := filepath.Base(path)
	if info.IsDir() {
		return Picture{}, &CodeError{errIsDir, name}
	}
	if info.Size() > maxImage {
		return Picture{}, &CodeError{errTooLarge, fmt.Sprint(info.Size())}
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return Picture{}, err
	}
	return Picture{Path: path, Name: name, Mime: imageMime(path), Data: data}, nil
}
