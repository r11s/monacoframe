// Package page is what the rendered view of a Markdown file needs from Go (frontend/js/preview/page.js). The page is shown
// in a closed frame that cannot load anything itself, so the user interface asks for the style sheets, images and
// fonts that lie beside the file and puts them into the page. A link to the web goes to the browser of the system;
// this package says which addresses may go there. It also makes the address of a file for the browser.
package page

import (
	"net/url"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strings"

	"monacoframe/internal/problem"
)

// Larger files are left out of a page.
const MaxResource = 5 << 20

// The only kinds of files that a page gets, with their types.
var resourceTypes = map[string]string{
	".css": "text/css",
	".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
	".gif": "image/gif", ".svg": "image/svg+xml", ".webp": "image/webp",
	".bmp": "image/bmp", ".ico": "image/x-icon", ".avif": "image/avif",
	".woff": "font/woff", ".woff2": "font/woff2",
	".ttf": "font/ttf", ".otf": "font/otf",
}

// An address with a scheme ("https:", "data:", also "C:") is not a file beside the page.
var scheme = regexp.MustCompile(`^[a-zA-Z][a-zA-Z0-9+.-]*:`)

// Codes of the answers that are not shown to the user: the page simply goes without the file.
const (
	ErrOutside     = "outsideFolder" // the reference leads out of the folder of the page or the opened folder
	ErrResourceBig = "resourceTooBig"
)

// ReadResource reads a file of a page: a normal file up to MaxResource.
func ReadResource(file string) ([]byte, error) {
	info, err := os.Stat(file)
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() {
		return nil, problem.New(ErrOutside, filepath.Base(file))
	}
	if info.Size() > MaxResource {
		return nil, problem.New(ErrResourceBig, filepath.Base(file))
	}
	return os.ReadFile(file)
}

// ResourcePath turns a reference as a browser would into a path. An address that begins with "/"
// counts from the opened folder, as if that were a website.
func ResourcePath(folder, doc, base, ref string) (string, error) {
	refused := problem.New(ErrOutside, ref)
	ref, _, _ = strings.Cut(ref, "#")
	ref, _, _ = strings.Cut(ref, "?")
	ref = strings.TrimSpace(ref)
	if ref == "" || scheme.MatchString(ref) || strings.HasPrefix(ref, "//") ||
		!filepath.IsAbs(doc) || !filepath.IsAbs(base) {
		return "", refused
	}
	if plain, err := url.PathUnescape(ref); err == nil {
		ref = plain
	}
	if _, ok := resourceTypes[strings.ToLower(path.Ext(ref))]; !ok {
		return "", refused
	}
	home := filepath.Dir(doc)
	from := filepath.Dir(base)
	if strings.HasPrefix(ref, "/") {
		from = folder
		if from == "" {
			from = home
		}
	}
	file := filepath.Join(from, filepath.FromSlash(ref))
	for _, root := range []string{folder, home} {
		if root == "" {
			continue
		}
		if rel, err := filepath.Rel(root, file); err == nil && filepath.IsLocal(rel) && staysIn(root, file) {
			return file, nil
		}
	}
	return "", refused
}

// staysIn tells whether file, with its links resolved, is still below root (resolved too). A link
// named like a picture must not lead to a file elsewhere. A file that does not exist passes: reading
// it fails later.
func staysIn(root, file string) bool {
	real, err := filepath.EvalSymlinks(file)
	if err != nil {
		return true
	}
	realRoot, err := filepath.EvalSymlinks(root)
	if err != nil {
		realRoot = root
	}
	rel, err := filepath.Rel(realRoot, real)
	return err == nil && filepath.IsLocal(rel)
}

// CheckURL accepts only the addresses that the browser of the system is sent to: web pages and mail.
func CheckURL(address string) error {
	u, err := url.Parse(strings.TrimSpace(address))
	if err != nil {
		return problem.New("badURL", address)
	}
	switch strings.ToLower(u.Scheme) {
	case "http", "https":
		if u.Host == "" {
			return problem.New("badURL", address)
		}
	case "mailto":
		if u.Opaque == "" && u.Path == "" {
			return problem.New("badURL", address)
		}
	default:
		return problem.New("badURL", address)
	}
	return nil
}

// IsHTMLName tells the files that OpenInBrowser takes.
func IsHTMLName(name string) bool {
	switch strings.ToLower(filepath.Ext(name)) {
	case ".html", ".htm", ".xhtml":
		return true
	}
	return false
}

// FileURL is the address of a file for the browser: file:///C:/dir/a%20b.html or file:///home/x/a.html.
func FileURL(p string) string {
	p = filepath.ToSlash(p)
	if !strings.HasPrefix(p, "/") {
		p = "/" + p // C:/dir
	}
	return (&url.URL{Scheme: "file", Path: p}).String()
}

// ContentType is the type of a file of a page by its ending ("" for a kind that a page does not get).
func ContentType(file string) string {
	return resourceTypes[strings.ToLower(filepath.Ext(file))]
}
