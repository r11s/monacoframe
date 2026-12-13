// page.go: what the preview of a Markdown or HTML file needs from Go (frontend/js/page.js). The page
// is shown in a closed frame that cannot load anything itself, so the user interface asks here for
// the style sheets, images and fonts that lie beside the file and puts them into the page. And a
// link to the web is opened in the browser of the system.

package main

import (
	"net/url"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strings"
)

// Larger files are left out of a page.
const maxResource = 5 << 20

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
	errOutside     = "outsideFolder" // the reference leads out of the folder of the page or the opened folder
	errResourceBig = "resourceTooBig"
	errNotHTML     = "notHTML" // OpenInBrowser: not a file for the browser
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
	file, err := resourcePath(folder, doc, base, ref)
	if err != nil {
		result := fail(err, "")
		return ResourceResult{Err: result.Err, Detail: result.Detail}
	}
	data, err := readResource(file)
	if err != nil {
		result := fail(err, filepath.Base(file))
		return ResourceResult{Err: result.Err, Detail: result.Detail}
	}
	return ResourceResult{Path: file, Type: resourceTypes[strings.ToLower(filepath.Ext(file))], Data: data}
}

// readResource reads a file of a page: a normal file up to maxResource.
func readResource(file string) ([]byte, error) {
	info, err := os.Stat(file)
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() {
		return nil, &CodeError{errOutside, filepath.Base(file)}
	}
	if info.Size() > maxResource {
		return nil, &CodeError{errResourceBig, filepath.Base(file)}
	}
	return os.ReadFile(file)
}

// resourcePath turns a reference as a browser would into a path. An address that begins with "/"
// counts from the opened folder, as if that were a website.
func resourcePath(folder, doc, base, ref string) (string, error) {
	refused := &CodeError{errOutside, ref}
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
		if rel, err := filepath.Rel(root, file); err == nil && filepath.IsLocal(rel) {
			return file, nil
		}
	}
	return "", refused
}

// checkURL accepts only the addresses that the browser of the system is sent to: web pages and mail.
func checkURL(address string) error {
	u, err := url.Parse(strings.TrimSpace(address))
	if err != nil {
		return &CodeError{"badURL", address}
	}
	switch strings.ToLower(u.Scheme) {
	case "http", "https":
		if u.Host == "" {
			return &CodeError{"badURL", address}
		}
	case "mailto":
		if u.Opaque == "" && u.Path == "" {
			return &CodeError{"badURL", address}
		}
	default:
		return &CodeError{"badURL", address}
	}
	return nil
}

// OpenURL shows a web address in the browser of the system (a link in the preview).
func (s *FileService) OpenURL(address string) Result {
	if err := checkURL(address); err != nil {
		return fail(err, "")
	}
	if err := openURL(strings.TrimSpace(address)); err != nil {
		return fail(err, "")
	}
	return Result{}
}

// isHTMLName tells the files that OpenInBrowser takes.
func isHTMLName(name string) bool {
	switch strings.ToLower(filepath.Ext(name)) {
	case ".html", ".htm", ".xhtml":
		return true
	}
	return false
}

// fileURL is the address of a file for the browser: file:///C:/dir/a%20b.html or file:///home/x/a.html.
func fileURL(p string) string {
	p = filepath.ToSlash(p)
	if !strings.HasPrefix(p, "/") {
		p = "/" + p // C:/dir
	}
	return (&url.URL{Scheme: "file", Path: p}).String()
}

// OpenInBrowser shows a saved HTML file in the browser of the system (View > Open in Browser). There
// scripts run and web pictures load, which the preview does not do.
func (s *FileService) OpenInBrowser(file string) Result {
	name := filepath.Base(file)
	if !filepath.IsAbs(file) || !isHTMLName(file) {
		return fail(&CodeError{errNotHTML, name}, name)
	}
	info, err := os.Stat(file)
	if err != nil {
		return fail(err, name)
	}
	if !info.Mode().IsRegular() {
		return fail(&CodeError{errNotHTML, name}, name)
	}
	if err := openURL(fileURL(file)); err != nil {
		return fail(err, name)
	}
	return Result{}
}
