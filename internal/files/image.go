// image.go: pictures. A file with the ending of a picture is not opened in the editor: the
// user interface shows it (frontend/js/editor/imageview.js). Go only reads the bytes.

package files

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"monacoframe/internal/problem"
)

// maxImage is the largest picture that is opened (it goes to the user interface as text, a third
// larger). A variable, so that the tests can make it small.
var maxImage int64 = 32 << 20

// The endings of the pictures that the web view of every system shows, with their types. SVG is not here: it is
// text, and opens as text, with a rendered view that can be switched (frontend/js/preview/preview.js, svgprofile.js).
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
}

// ImageMime is the type of a picture by the ending of its name ("" if it is not a picture).
func ImageMime(path string) string {
	return imageTypes[strings.ToLower(filepath.Ext(path))]
}

// Picture is a picture file that was read.
type Picture struct {
	Path string // the full path
	Name string // the name of the file
	Mime string // the type, "image/png" ...
	Data []byte // the bytes of the file
}

// ReadPicture reads a picture file. Folders and files above maxImage give a *problem.Error.
func ReadPicture(path string) (Picture, error) {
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
		return Picture{}, problem.New(problem.IsDir, name)
	}
	if info.Size() > maxImage {
		return Picture{}, problem.New(problem.TooLarge, fmt.Sprint(info.Size()))
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return Picture{}, err
	}
	return Picture{Path: path, Name: name, Mime: ImageMime(path), Data: data}, nil
}
