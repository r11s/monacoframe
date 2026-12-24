// pluginfiles.go: hands the files of the plugins of the user to the window. A plugin with code (a "colorizer", see
// plugins.go) is a JavaScript module with files beside it (a Web Worker, data): the window loads them with
// import, new Worker and fetch, as it loads its own files. The plugins that come with the program are in
// the embedded frontend/plugins/ and are served with the rest; the plugins of the user are in a folder on
// the disk, and this handler answers /plugins/<id>/<path> from there and gives everything else to the next handler.
//
// Only plain files below ~/.monacoframe/plugins/<id>/ are given out: os.Root does not let a path leave the folder, not
// with "..", and not through a link.

package main

import (
	"mime"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
)

// pluginTypes are the types of the files a plugin has. The system does not decide: on Windows the table of
// the registry can give a .js file a type that a module is not accepted with.
var pluginTypes = map[string]string{
	".js":   "text/javascript; charset=utf-8",
	".mjs":  "text/javascript; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".css":  "text/css; charset=utf-8",
	".txt":  "text/plain; charset=utf-8",
	".md":   "text/plain; charset=utf-8",
	".wasm": "application/wasm",
	".svg":  "image/svg+xml",
}

// pluginPath splits "/plugins/<id>/<path>" into the id and the path (with "/"); ok is false for anything that is
// not a file below a plugin or has a part that a plugin file cannot have.
func pluginPath(urlPath string) (id, rel string, ok bool) {
	rest, found := strings.CutPrefix(urlPath, "/plugins/")
	if !found {
		return "", "", false
	}
	id, rel, found = strings.Cut(rest, "/")
	if !found || !pluginIDPattern.MatchString(id) || rel == "" {
		return "", "", false
	}
	parts := strings.Split(rel, "/")
	for _, part := range parts {
		if !treeNamePattern.MatchString(part) {
			return "", "", false
		}
	}
	return id, path.Join(parts...), true
}

// pluginFileHandler answers the files of the plugins in dir ("" for none); what it does not have goes to next.
func pluginFileHandler(dir string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if dir == "" || (r.Method != http.MethodGet && r.Method != http.MethodHead) {
			next.ServeHTTP(w, r)
			return
		}
		id, rel, ok := pluginPath(r.URL.Path)
		if !ok {
			next.ServeHTTP(w, r)
			return
		}
		root, err := os.OpenRoot(dir)
		if err != nil {
			next.ServeHTTP(w, r)
			return
		}
		defer root.Close()
		file, err := root.Open(filepath.Join(id, filepath.FromSlash(rel)))
		if err != nil {
			next.ServeHTTP(w, r)
			return
		}
		defer file.Close()
		stat, err := file.Stat()
		if err != nil || !stat.Mode().IsRegular() {
			next.ServeHTTP(w, r)
			return
		}
		kind := pluginTypes[strings.ToLower(path.Ext(rel))]
		if kind == "" {
			kind = mime.TypeByExtension(path.Ext(rel))
		}
		if kind == "" {
			kind = "application/octet-stream"
		}
		w.Header().Set("Content-Type", kind)
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-cache") // the window asks again, and gets 304 for what did not change
		http.ServeContent(w, r, stat.Name(), stat.ModTime(), file)
	})
}
