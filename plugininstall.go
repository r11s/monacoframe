// plugininstall.go: install, remove, switch off and on the plugins of the user (the folder
// ~/.monacoframe/plugins, see plugins.go).
//
// Install takes a folder or a .zip with a plugin.json (in the top, or in the one folder that is the top of
// a zip). Not everything is copied: only plugin.json and the files it names (see plugins.go), each at most as large as
// plugins.go allows. A plugin with code (a "colorizer") is copied whole (copyPluginTree, with limits), and the
// user is asked first: InstallPlugin answers pluginCode and the window asks, then InstallPluginAt installs. The copy is made beside the others, read once more like at the start, and only then put in
// place; a plugin of the same id is replaced (an update). A mistake leaves everything as it was.
//
// Plugins that come with the program cannot be removed; every plugin can be switched off. That is kept in
// plugins.json next to the settings: { "disabled": ["id", ...] }.

package main

import (
	"archive/zip"
	"context"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
)

const (
	errPluginLimit   = "pluginLimit"   // there are as many plugins of the user as maxPlugins
	errPluginMissing = "pluginMissing" // no plugin of the user with that id
	errPluginCode    = "pluginCode"    // the plugin brings code: the user must say yes first (Name: the plugin, Path: where it is)
)

// pluginsMu protects plugins.json and the folder of the plugins while they are changed.
var pluginsMu sync.Mutex

// pluginsStatePath is the place of plugins.json, "" if there is none.
func pluginsStatePath() string {
	if dir := configDir(); dir != "" {
		return filepath.Join(dir, "plugins.json")
	}
	return ""
}

type pluginsState struct {
	Disabled []string `json:"disabled"`
}

// readDisabled gives the ids that are switched off. A missing or wrong file is "nothing switched off".
func readDisabled(file string) map[string]bool {
	off := map[string]bool{}
	if file == "" {
		return off
	}
	data, err := os.ReadFile(file)
	if err != nil {
		return off
	}
	var state pluginsState
	if json.Unmarshal(data, &state) != nil {
		return off
	}
	for _, id := range state.Disabled {
		if pluginIDPattern.MatchString(id) {
			off[id] = true
		}
	}
	return off
}

// setDisabled switches a plugin off (off = true) or on and writes plugins.json.
func setDisabled(file, id string, off bool) error {
	if file == "" {
		return errors.New("the settings folder is not known")
	}
	if !pluginIDPattern.MatchString(id) {
		return &CodeError{errPluginMissing, id}
	}
	current := readDisabled(file)
	if off {
		current[id] = true
	} else {
		delete(current, id)
	}
	state := pluginsState{Disabled: []string{}}
	for key := range current {
		state.Disabled = append(state.Disabled, key)
	}
	sort.Strings(state.Disabled)
	data, err := json.MarshalIndent(state, "", "  ")
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
		return err
	}
	return writeFileAtomic(file, append(data, '\n'))
}

// copyPluginFile copies name of fsys to path, if it is a plain file of at most limit bytes.
func copyPluginFile(fsys fs.FS, name, path string, limit int64) error {
	stat, err := fs.Stat(fsys, name)
	if err != nil || !stat.Mode().IsRegular() {
		return &CodeError{errPluginFile, name + " is missing"}
	}
	if stat.Size() > limit {
		return &CodeError{errPluginFile, name + " is too large"}
	}
	in, err := fsys.Open(name)
	if err != nil {
		return &CodeError{errPluginFile, name + " cannot be read"}
	}
	defer in.Close()
	out, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err != nil {
		return err
	}
	n, err := io.Copy(out, io.LimitReader(in, limit+1)) // a zip can lie about its size
	if cerr := out.Close(); err == nil {
		err = cerr
	}
	if err != nil {
		return err
	}
	if n > limit {
		return &CodeError{errPluginFile, name + " is too large"}
	}
	return nil
}

// pluginRoot finds the folder with plugin.json: the top of fsys, or the one folder in it that has one (a zip
// of a folder). The answer is fsys looked at from there.
func pluginRoot(fsys fs.FS) (fs.FS, error) {
	if stat, err := fs.Stat(fsys, "plugin.json"); err == nil && stat.Mode().IsRegular() {
		return fsys, nil
	}
	entries, err := fs.ReadDir(fsys, ".")
	if err != nil {
		return nil, &CodeError{errPluginManifest, "plugin.json is missing"}
	}
	found := ""
	for _, entry := range entries {
		name := entry.Name()
		if !entry.IsDir() || name == "__MACOSX" || strings.HasPrefix(name, ".") {
			continue
		}
		if stat, err := fs.Stat(fsys, name+"/plugin.json"); err == nil && stat.Mode().IsRegular() {
			if found != "" {
				return nil, &CodeError{errPluginManifest, "more than one plugin in it"}
			}
			found = name
		}
	}
	if found == "" {
		return nil, &CodeError{errPluginManifest, "plugin.json is missing"}
	}
	return fs.Sub(fsys, found)
}

// Limits for the files of a plugin with code (all its files are copied, not only the ones plugin.json names).
const (
	maxTreeFiles = 2000     // files
	maxTreeBytes = 40 << 20 // together
	maxTreeFile  = 8 << 20  // one file
	maxTreeDepth = 6        // folders deep
)

// treeNamePattern is what each part of the path of a file of a plugin looks like (pluginfiles.go serves the same).
var treeNamePattern = regexp.MustCompile(`^[A-Za-z0-9_][A-Za-z0-9._ -]{0,99}$`)

// copyPluginTree copies all plain files of root into dir. Links, other kinds of files, names that begin with "."
// and the folder __MACOSX of a zip made on a Mac are left out; so is a file whose name has other letters than
// treeNamePattern allows.
func copyPluginTree(root fs.FS, dir string) error {
	files := 0
	var total int64
	return fs.WalkDir(root, ".", func(name string, entry fs.DirEntry, err error) error {
		if err != nil {
			return &CodeError{errPluginFile, name + " cannot be read"}
		}
		if name == "." {
			return nil
		}
		parts := strings.Split(name, "/")
		for _, part := range parts {
			if part == "__MACOSX" || !treeNamePattern.MatchString(part) {
				if entry.IsDir() {
					return fs.SkipDir
				}
				return nil
			}
		}
		if entry.IsDir() {
			if len(parts) > maxTreeDepth {
				return &CodeError{errPluginFile, "folders in " + name + " are nested too deep"}
			}
			return os.MkdirAll(filepath.Join(dir, filepath.FromSlash(name)), 0o755)
		}
		if !entry.Type().IsRegular() {
			return nil
		}
		files++
		if files > maxTreeFiles {
			return &CodeError{errPluginFile, "the plugin has too many files"}
		}
		limit := int64(maxTreeFile)
		if name == "plugin.json" {
			limit = maxPluginManifest
		}
		if err := copyPluginFile(root, name, filepath.Join(dir, filepath.FromSlash(name)), limit); err != nil {
			return err
		}
		if stat, err := os.Stat(filepath.Join(dir, filepath.FromSlash(name))); err == nil {
			total += stat.Size()
		}
		if total > maxTreeBytes {
			return &CodeError{errPluginFile, "the plugin is too large"}
		}
		return nil
	})
}

// openPlugin opens src (a folder or a .zip) and reads its plugin.json. close must be called when done.
func openPlugin(src string) (root fs.FS, manifest pluginManifest, closer func(), err error) {
	closer = func() {}
	stat, err := os.Stat(src)
	if err != nil {
		return nil, manifest, closer, err
	}
	var source fs.FS
	if stat.IsDir() {
		source = os.DirFS(src)
	} else if strings.HasSuffix(strings.ToLower(src), ".zip") {
		archive, err := zip.OpenReader(src)
		if err != nil {
			return nil, manifest, closer, &CodeError{errPluginFile, "no valid ZIP file"}
		}
		closer = func() { archive.Close() }
		source = archive
	} else {
		return nil, manifest, closer, &CodeError{errPluginFile, "a folder or a .zip file is needed"}
	}
	fail := func(err error) (fs.FS, pluginManifest, func(), error) {
		closer()
		return nil, manifest, func() {}, err
	}
	root, err = pluginRoot(source)
	if err != nil {
		return fail(err)
	}
	// The manifest says the id and the files; it is read again completely after the copy.
	info, err := fs.Stat(root, "plugin.json")
	if err != nil || info.Size() > maxPluginManifest {
		return fail(&CodeError{errPluginManifest, "plugin.json is too large"})
	}
	raw, err := fs.ReadFile(root, "plugin.json")
	if err != nil {
		return fail(&CodeError{errPluginManifest, "plugin.json cannot be read"})
	}
	if json.Unmarshal([]byte(strings.TrimPrefix(string(raw), "\xef\xbb\xbf")), &manifest) != nil {
		return fail(&CodeError{errPluginManifest, "plugin.json is no valid JSON"})
	}
	if !pluginIDPattern.MatchString(manifest.ID) {
		return fail(&CodeError{errPluginManifest, `"id": lower case letters, digits and "-"`})
	}
	if file := manifest.Contributes.Schemes; file != "" && !pluginFilePattern.MatchString(file) {
		return fail(&CodeError{errPluginManifest, `"contributes.schemes" is not the name of a .json file`})
	}
	if file := manifest.Contributes.Colorizer; file != "" && !pluginCodePattern.MatchString(file) {
		return fail(&CodeError{errPluginManifest, `"contributes.colorizer" is not the name of a .js file`})
	}
	return root, manifest, closer, nil
}

// pluginHasCode tells whether the plugin in src brings code (it runs in the window): the program asks the user
// before it installs one. name is the name of the plugin for the question.
func pluginHasCode(src string) (name string, code bool, err error) {
	_, manifest, closer, err := openPlugin(src)
	if err != nil {
		return "", false, err
	}
	defer closer()
	name = short(manifest.Name, 60)
	if name == "" {
		name = manifest.ID
	}
	return name, manifest.Contributes.Colorizer != "", nil
}

// installPlugin installs the plugin in src (a folder or a .zip) into dest (the folder of the plugins of
// the user). It gives the id of the plugin.
func installPlugin(src, dest string) (string, error) {
	if dest == "" {
		return "", errors.New("the home folder is not known")
	}
	root, manifest, closer, err := openPlugin(src)
	if err != nil {
		return "", err
	}
	defer closer()
	id := manifest.ID

	pluginsMu.Lock()
	defer pluginsMu.Unlock()
	if err := os.MkdirAll(dest, 0o755); err != nil {
		return "", err
	}
	target := filepath.Join(dest, id)
	if abs, err := filepath.Abs(src); err == nil && abs == target {
		return id, nil // it is the installed one
	}
	if _, err := os.Lstat(target); err != nil {
		if existing, _ := readPlugins(os.DirFS(dest), "user", dest); len(existing) >= maxPlugins {
			return "", &CodeError{errPluginLimit, ""}
		}
	}

	work, err := os.MkdirTemp(dest, ".install-")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(work)
	staged := filepath.Join(work, id)
	if err := os.Mkdir(staged, 0o755); err != nil {
		return "", err
	}
	if manifest.Contributes.Colorizer != "" {
		// A plugin with code: all its files.
		if err := copyPluginTree(root, staged); err != nil {
			return "", err
		}
	} else {
		if err := copyPluginFile(root, "plugin.json", filepath.Join(staged, "plugin.json"), maxPluginManifest); err != nil {
			return "", err
		}
		if file := manifest.Contributes.Schemes; file != "" {
			if err := copyPluginFile(root, file, filepath.Join(staged, file), maxPluginFile); err != nil {
				return "", err
			}
		}
	}
	if info := readPlugin(os.DirFS(work), id, "user", ""); info.Err != "" {
		return "", &CodeError{info.Err, info.Detail}
	}

	old := filepath.Join(work, "old")
	moved := false
	if _, err := os.Lstat(target); err == nil {
		if err := os.Rename(target, old); err != nil {
			return "", err
		}
		moved = true
	}
	if err := os.Rename(staged, target); err != nil {
		if moved {
			os.Rename(old, target)
		}
		return "", err
	}
	return id, nil
}

// removePlugin deletes the folder of a plugin of the user.
func removePlugin(dest, id string) error {
	if dest == "" || !pluginIDPattern.MatchString(id) {
		return &CodeError{errPluginMissing, id}
	}
	pluginsMu.Lock()
	defer pluginsMu.Unlock()
	target := filepath.Join(dest, id)
	if _, err := os.Lstat(target); err != nil {
		return &CodeError{errPluginMissing, id}
	}
	return os.RemoveAll(target) // a link is removed, not what it points to
}

// writeFileAtomic writes the file whole or not at all.
func writeFileAtomic(path string, data []byte) error {
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, data, 0o644); err != nil {
		return err
	}
	if err := os.Rename(tmp, path); err != nil {
		os.Remove(tmp)
		return err
	}
	return nil
}

// InstallPlugin lets the user choose a folder (kind "folder") or a .zip file (kind "zip") and installs the plugin in it.
// The answer has the id of the plugin in Name; Cancelled if the dialog was closed.
func (s *FileService) InstallPlugin(ctx context.Context, kind string) Result {
	dialog := s.app.Dialog.OpenFile().
		AttachToWindow(s.windowOf(ctx).win).
		SetTitle("MonacoFrame").
		SetDirectory(s.dir())
	if kind == "zip" {
		dialog = dialog.CanChooseFiles(true).CanChooseDirectories(false).AddFilter("ZIP", "*.zip")
	} else {
		dialog = dialog.CanChooseFiles(false).CanChooseDirectories(true)
	}
	path, err := dialog.PromptForSingleSelection()
	if cancelled(path, err) {
		return Result{Cancelled: true}
	}
	if err != nil {
		return fail(err, "")
	}
	abs, _ := filepath.Abs(path)
	s.rememberDir(filepath.Dir(abs))
	name, code, err := pluginHasCode(abs)
	if err != nil {
		return fail(err, filepath.Base(abs))
	}
	if code {
		return Result{Err: errPluginCode, Name: name, Path: abs}
	}
	return s.installAt(abs)
}

// InstallPluginAt installs the plugin in a folder or .zip that the user has chosen, after he or she said yes to the
// question about its code (InstallPlugin answered pluginCode with this path).
func (s *FileService) InstallPluginAt(path string) Result {
	return s.installAt(path)
}

func (s *FileService) installAt(path string) Result {
	id, err := installPlugin(path, s.pluginsDir)
	if err != nil {
		return fail(err, filepath.Base(path))
	}
	s.pluginsChanged()
	return Result{Name: id, Path: filepath.Join(s.pluginsDir, id)}
}

// RemovePlugin deletes a plugin of the user.
func (s *FileService) RemovePlugin(id string) Result {
	if err := removePlugin(s.pluginsDir, id); err != nil {
		return fail(err, id)
	}
	s.pluginsChanged()
	return Result{Name: id}
}

// SetPluginEnabled switches a plugin on or off (also one that comes with the program).
func (s *FileService) SetPluginEnabled(id string, enabled bool) Result {
	pluginsMu.Lock()
	err := setDisabled(s.pluginsFile, id, !enabled)
	pluginsMu.Unlock()
	if err != nil {
		return fail(err, id)
	}
	s.pluginsChanged()
	return Result{Name: id}
}

// pluginsChanged tells all windows (this one too) to read the plugins again.
func (s *FileService) pluginsChanged() {
	if s.app != nil {
		s.app.Event.Emit("plugins:changed")
	}
}
