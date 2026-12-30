// Package plugins reads, installs and serves the plugins of MonacoFrame. A plugin is a folder with a file plugin.json that says what the
// plugin brings; this package finds the folders and reads them, the user interface (frontend/js/settings/plugins.js) uses
// what is in them. Most plugins only give data (color schemes). A plugin that gives a "colorizer" brings a
// JavaScript module as well: it runs in the window with the rights of the program, so installing one asks
// the user first (see install.go), and the files of such a plugin are served to the window by files.go.
//
// Where plugins are:
//
//	bundled   frontend/plugins/<id>/ in the program (go:embed, see frontend/embed.go and internal/app/run.go): the plugins that come with
//	          MonacoFrame, like vim-colors
//	user      ~/.monacoframe/plugins/<id>/ : the plugins of the user. One with the id of a bundled plugin
//	          replaces that one.
//
// plugin.json:
//
//	{ "api": 1, "id": "vim-colors", "name": "Vim color schemes", "version": "1.0.0",
//	  "description": "...", "license": "Vim",
//	  "contributes": { "schemes": "schemes.json" } }
//
// api is the version of this form (1). id is the name of the folder: lower case letters, digits and "-".
// contributes lists the files of the plugin that the program uses:
//
//	"schemes"    a JSON file with color schemes (the form is in frontend/js/settings/pluginparse.js)
//	"colorizer"  a JavaScript module (.js) that colors the text with its own rules (the interface is in
//	             frontend/js/syntaxcolor.js). The plugin may have more files, in sub folders, that the module
//	             loads: they are copied when it is installed, and served as /plugins/<id>/<path>.
//
// Anything else in the folder is ignored, and so is an unknown entry of contributes.
//
// At most MaxPlugins of each place are read, and only the files that plugin.json names (a plain file name,
// never a path), each at most maxPluginFile bytes. A folder that cannot be used is listed with its error, so
// that the user sees it (Help > Plugins).
package plugins

import (
	"encoding/json"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"unicode/utf8"
)

const (
	pluginAPI         = 1        // the version of the form of plugin.json
	MaxPlugins        = 30       // of each place
	maxPluginManifest = 16 << 10 // plugin.json
	maxPluginFile     = 2 << 20  // a file that plugin.json names
)

// Errors of plugins (texts: err_<code> in i18n.js).
const (
	errPluginManifest = "pluginManifest" // plugin.json is missing, no JSON, or something in it is wrong; Detail says what
	errPluginAPI      = "pluginApi"      // plugin.json is for another version of the form
	errPluginFile     = "pluginFile"     // a file that plugin.json names is missing or cannot be used
)

var (
	pluginIDPattern   = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,39}$`)
	pluginFilePattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\.json$`)
	pluginCodePattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\.js$`)
)

// Path is the folder of the plugins of the user, "" if the home folder is not known.
func Path() string {
	home, err := os.UserHomeDir()
	if err != nil || home == "" {
		return ""
	}
	return filepath.Join(home, ".monacoframe", "plugins")
}

// pluginManifest is the content of plugin.json.
type pluginManifest struct {
	API         int    `json:"api"`
	ID          string `json:"id"`
	Name        string `json:"name"`
	Version     string `json:"version"`
	Description string `json:"description"`
	License     string `json:"license"`
	Contributes struct {
		Schemes   string `json:"schemes"`
		Colorizer string `json:"colorizer"`
	} `json:"contributes"`
}

// Info is one plugin as the user interface gets it.
type Info struct {
	ID          string `json:"id"` // the name of the folder
	Name        string `json:"name"`
	Version     string `json:"version"`
	Description string `json:"description"`
	License     string `json:"license"`
	Source      string `json:"source"`    // "bundled" or "user"
	Disabled    bool   `json:"disabled"`  // switched off: the interface does not use its schemes
	Dir         string `json:"dir"`       // where it is ("" for a bundled one)
	Schemes     string `json:"schemes"`   // the text of the schemes file, "" if the plugin has none
	Colorizer   string `json:"colorizer"` // the name of the module that colors text, "" if the plugin has none
	Stamp       int64  `json:"stamp"`     // when that module was changed (ms): the window loads a new one when it changes
	Err         string `json:"err"`       // a code if the plugin cannot be used
	Detail      string `json:"detail"`
}

// Listing is what PluginFiles answers.
type Listing struct {
	Dir     string `json:"dir"`     // the folder of the plugins of the user (it may not exist), "" if there is none
	Plugins []Info `json:"plugins"` // the bundled ones first, then those of the user, each by id
	Cut     bool   `json:"cut"`     // there were more folders than MaxPlugins in a place
}

// short cuts a text to n letters.
func short(text string, n int) string {
	text = strings.TrimSpace(text)
	if utf8.RuneCountInString(text) <= n {
		return text
	}
	return string([]rune(text)[:n])
}

// readPlugin reads the folder named id in fsys.
func readPlugin(fsys fs.FS, id, source, dir string) Info {
	info := Info{ID: id, Name: id, Source: source, Dir: dir}
	bad := func(code, detail string) Info {
		info.Err, info.Detail = code, detail
		return info
	}
	manifestPath := id + "/plugin.json"
	stat, err := fs.Stat(fsys, manifestPath)
	if err != nil || !stat.Mode().IsRegular() {
		return bad(errPluginManifest, "plugin.json is missing")
	}
	if stat.Size() > maxPluginManifest {
		return bad(errPluginManifest, "plugin.json is too large")
	}
	data, err := fs.ReadFile(fsys, manifestPath)
	if err != nil {
		return bad(errPluginManifest, err.Error())
	}
	var manifest pluginManifest
	if err := json.Unmarshal([]byte(strings.TrimPrefix(string(data), "\xef\xbb\xbf")), &manifest); err != nil {
		return bad(errPluginManifest, "plugin.json is no valid JSON")
	}
	if manifest.API != pluginAPI {
		return bad(errPluginAPI, strconv.Itoa(manifest.API))
	}
	if manifest.ID != id {
		return bad(errPluginManifest, `"id" must be the name of the folder`)
	}
	if !pluginIDPattern.MatchString(id) {
		return bad(errPluginManifest, `"id": lower case letters, digits and "-"`)
	}
	name := short(manifest.Name, 60)
	if name == "" {
		return bad(errPluginManifest, `"name" is missing`)
	}
	info.Name = name
	info.Version = short(manifest.Version, 20)
	info.Description = short(manifest.Description, 300)
	info.License = short(manifest.License, 40)

	if file := manifest.Contributes.Schemes; file != "" {
		if !pluginFilePattern.MatchString(file) {
			return bad(errPluginManifest, `"contributes.schemes" is not the name of a .json file`)
		}
		stat, err := fs.Stat(fsys, id+"/"+file)
		if err != nil || !stat.Mode().IsRegular() {
			return bad(errPluginFile, file+" is missing")
		}
		if stat.Size() > maxPluginFile {
			return bad(errPluginFile, file+" is too large")
		}
		text, err := fs.ReadFile(fsys, id+"/"+file)
		if err != nil {
			return bad(errPluginFile, err.Error())
		}
		if !utf8.Valid(text) {
			return bad(errPluginFile, file+" is not UTF-8")
		}
		if !json.Valid(text) {
			return bad(errPluginFile, file+" is no valid JSON")
		}
		info.Schemes = strings.TrimPrefix(string(text), "\xef\xbb\xbf")
	}
	if file := manifest.Contributes.Colorizer; file != "" {
		if !pluginCodePattern.MatchString(file) {
			return bad(errPluginManifest, `"contributes.colorizer" is not the name of a .js file`)
		}
		stat, err := fs.Stat(fsys, id+"/"+file)
		if err != nil || !stat.Mode().IsRegular() {
			return bad(errPluginFile, file+" is missing")
		}
		if stat.Size() > maxPluginFile {
			return bad(errPluginFile, file+" is too large")
		}
		info.Colorizer = file
		info.Stamp = stat.ModTime().UnixMilli()
	}
	return info
}

// readPlugins reads all folders of fsys (the top level). cut: there were more than MaxPlugins.
func readPlugins(fsys fs.FS, source, dir string) (list []Info, cut bool) {
	entries, err := fs.ReadDir(fsys, ".")
	if err != nil {
		return nil, false // not there (yet), or not readable: no plugins
	}
	sort.Slice(entries, func(i, j int) bool { return entries[i].Name() < entries[j].Name() })
	for _, entry := range entries {
		name := entry.Name()
		if strings.HasPrefix(name, ".") {
			continue
		}
		if stat, err := fs.Stat(fsys, name); err != nil || !stat.IsDir() { // a link is followed
			continue
		}
		if len(list) == MaxPlugins {
			return list, true
		}
		pluginDir := ""
		if dir != "" {
			pluginDir = filepath.Join(dir, name)
		}
		list = append(list, readPlugin(fsys, name, source, pluginDir))
	}
	return list, false
}

// List reads the bundled plugins (bundled may be nil) and those in userDir ("" for none). A plugin of
// the user replaces a bundled one with the same id, if it works; if it does not, both are listed, so that a
// mistake in a copy does not take away the plugin that works.
func List(bundled fs.FS, userDir string, disabled map[string]bool) Listing {
	result := Listing{Dir: userDir, Plugins: []Info{}}
	if bundled != nil {
		list, cut := readPlugins(bundled, "bundled", "")
		result.Plugins = append(result.Plugins, list...)
		result.Cut = cut
	}
	if userDir != "" {
		list, cut := readPlugins(os.DirFS(userDir), "user", userDir)
		result.Cut = result.Cut || cut
		for _, plugin := range list {
			at := -1
			for i, other := range result.Plugins {
				if other.ID == plugin.ID && other.Source == "bundled" {
					at = i
				}
			}
			if at >= 0 && plugin.Err == "" {
				result.Plugins[at] = plugin
			} else {
				result.Plugins = append(result.Plugins, plugin)
			}
		}
	}
	for i := range result.Plugins {
		if disabled[result.Plugins[i].ID] {
			result.Plugins[i].Disabled = true
		}
	}
	return result
}
