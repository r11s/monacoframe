// webservice.go: the local web server for the files of one folder (View > Open in Browser) and the pages
// that MonacoFrame makes for the browser (View > Show as HTML, for printing). The server itself is in
// the folder web/. Here it is connected to MonacoFrame: the web folder is the folder opened in the file
// tree, the first use starts the server, and a file is shown in the browser at its address. The server
// ends with MonacoFrame, and the pages made for the browser are removed.

package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"

	"monacoframe/internal/files"
	"monacoframe/internal/page"
	"monacoframe/internal/platform"
	"monacoframe/internal/problem"
	"monacoframe/internal/web"
)

const (
	errNoFolder     = "noFolder"      // there is no web folder: no folder is open
	errWebOutside   = "webOutside"    // the file is not in the web folder
	errWebSiteName  = "webSiteName"   // a folder name that cannot be a part of an address
	errBrowserFails = "browserFailed" // the system did not start a browser
	errPageTooBig   = "pageTooBig"    // the page to show is too large
	errNoName       = "noName"        // the file has no name (path) yet
)

// maxPage is the largest page that ShowPage takes.
const maxPage = 64 << 20

// WebService starts the web server and shows files in the browser. Its public methods can be called
// from JavaScript (backend.js).
type WebService struct {
	server *web.Server
	// browser opens an address in the browser of the system.
	browser func(address string) error

	mu      sync.Mutex
	folder  string          // the web folder: the folder of the file tree of the window that used it last, "" if none
	folders map[uint]string // the folder of each window (by the id of the window)
	exports string          // the folder of the pages made for the browser, "" until needed
}

// WebOpened is the answer of OpenInBrowser and ShowPage.
type WebOpened struct {
	Err     string `json:"err,omitempty"`
	Detail  string `json:"detail,omitempty"`
	Name    string `json:"name,omitempty"`
	Started bool   `json:"started"` // this call has started the server
	Root    string `json:"root"`    // the address of the web folder (at the start of the server)
}

func newWebService() *WebService {
	s := &WebService{browser: platform.OpenURL}
	s.server = web.New(s.webFolder)
	return s
}

// windowID is the id of the window that made a call, 0 if the call has none.
func windowID(ctx context.Context) uint {
	if w, ok := ctx.Value(application.WindowKey).(application.Window); ok && w != nil {
		return w.ID()
	}
	return 0
}

// setFolder tells the web folder: the folder of the file tree, "" when there is none. The server follows
// a change at once, it asks at every request.
func (s *WebService) setFolder(path string) {
	s.mu.Lock()
	s.folder = path
	s.mu.Unlock()
}

// setWindowFolder tells the folder of the file tree of a window. The server has one web folder: the
// one of the window that opened a folder, or showed a file in the browser, last.
func (s *WebService) setWindowFolder(id uint, path string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.folders == nil {
		s.folders = map[uint]string{}
	}
	s.folders[id] = path
	s.folder = path
}

// forgetWindow is called when a window has closed.
func (s *WebService) forgetWindow(id uint) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.folders, id)
}

// activate makes the folder of the window that made the call the web folder.
func (s *WebService) activate(ctx context.Context) {
	id := windowID(ctx)
	s.mu.Lock()
	defer s.mu.Unlock()
	if path, known := s.folders[id]; known && id != 0 {
		s.folder = path
	}
}

func (s *WebService) webFolder() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.folder
}

func (s *WebService) fail(err error, name string) WebOpened {
	result := fail(err, name)
	return WebOpened{Err: result.Err, Detail: result.Detail, Name: result.Name}
}

// OpenInBrowser shows a file (full path) in the browser of the system, at its address on the web server.
// The server starts if it does not run; the answer tells that, so that the user interface can say where
// it is. A file that is not in the web folder but is an HTML page is opened as a file of the system
// (without server: scripts run, but links that start with "/" do not work).
func (s *WebService) OpenInBrowser(ctx context.Context, file string) WebOpened {
	s.activate(ctx)
	name := filepath.Base(file)
	if file == "" || !filepath.IsAbs(file) {
		return s.fail(problem.New(errNoName, name), name)
	}
	if _, err := os.Stat(file); err != nil {
		return s.fail(err, name)
	}
	folder := s.webFolder()
	address := ""
	opened := WebOpened{Started: s.server.Port() == 0}
	if folder != "" && files.IsFolder(folder) {
		if _, err := s.server.Start(); err != nil {
			return s.fail(err, name)
		}
		opened.Root = fmt.Sprintf("http://localhost:%d/", s.server.Port())
		var err error
		address, err = s.server.Address(file)
		switch {
		case err == web.ErrSiteName:
			return s.fail(problem.New(errWebSiteName, name), name)
		case err == web.ErrOutside:
			address = ""
		case err != nil:
			return s.fail(err, name)
		}
	}
	if address == "" {
		if !page.IsHTMLName(file) {
			code := errWebOutside
			if folder == "" {
				code = errNoFolder
			}
			return s.fail(problem.New(code, folder), name)
		}
		opened.Started = false
		address = page.FileURL(file)
	}
	if err := s.browser(address); err != nil {
		return s.fail(problem.New(errBrowserFails, address+": "+err.Error()), name)
	}
	return opened
}

// exportDir is the folder for the pages made for the browser. It is a temporary folder of its own: the
// project and the web folder stay clean.
func (s *WebService) exportDir() (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.exports != "" && files.IsFolder(s.exports) {
		return s.exports, nil
	}
	dir, err := os.MkdirTemp("", "monacoframe-html-")
	if err != nil {
		return "", err
	}
	s.exports = dir
	s.server.SetExports(dir)
	return dir, nil
}

// pageName turns a name for a page into one that is safe as a file name and in an address.
func pageName(name string) string {
	var b strings.Builder
	for _, r := range name {
		switch {
		case r >= 'a' && r <= 'z', r >= 'A' && r <= 'Z', r >= '0' && r <= '9', r == '.', r == '_', r == '-', r == ' ', r > 127:
			b.WriteRune(r)
		default:
			b.WriteByte('_')
		}
	}
	out := strings.Trim(b.String(), ". ")
	if out == "" {
		out = "page"
	}
	if len([]rune(out)) > 80 {
		out = string([]rune(out)[:80])
	}
	return out + ".html"
}

// ShowPage writes an HTML page that the user interface has made (for printing: the text with its colors,
// a Markdown file as it looks) into a temporary folder and shows it in the browser. source identifies
// what it is made of (the path, or a name for a file that has none), so that showing the same file again
// replaces the page. The web folder is not needed.
func (s *WebService) ShowPage(source, name, html string) WebOpened {
	if len(html) > maxPage {
		return s.fail(problem.New(errPageTooBig, name), name)
	}
	dir, err := s.exportDir()
	if err != nil {
		return s.fail(err, name)
	}
	sum := sha256.Sum256([]byte(source))
	key := hex.EncodeToString(sum[:4])
	file := filepath.Join(dir, key, pageName(name))
	if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
		return s.fail(err, name)
	}
	if err := os.WriteFile(file, []byte(html), 0o644); err != nil {
		return s.fail(err, name)
	}
	opened := WebOpened{Started: s.server.Port() == 0}
	if _, err := s.server.Start(); err != nil {
		return s.fail(err, name)
	}
	opened.Root = fmt.Sprintf("http://localhost:%d/", s.server.Port())
	address, err := s.server.ExportAddress(file)
	if err != nil {
		return s.fail(err, name)
	}
	if err := s.browser(address); err != nil {
		return s.fail(problem.New(errBrowserFails, address+": "+err.Error()), name)
	}
	return opened
}

// close ends the server, if it runs, and removes the pages that were made for the browser.
func (s *WebService) close() {
	s.server.Stop()
	s.mu.Lock()
	dir := s.exports
	s.exports = ""
	s.mu.Unlock()
	if dir != "" {
		os.RemoveAll(dir)
	}
}
