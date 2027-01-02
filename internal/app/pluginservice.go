// pluginservice.go: the methods of FileService for plugins. What a plugin is, and how it is read, installed,
// removed and served, is in internal/plugins; here are only the dialogs, the answers to the window and the event
// that tells all windows to read the plugins again.

package app

import (
	"context"
	"path/filepath"

	"monacoframe/internal/plugins"
	"monacoframe/internal/problem"
)

// PluginFiles gives the plugins: the bundled ones and those of ~/.monacoframe/plugins.
func (s *FileService) PluginFiles() plugins.Listing {
	return plugins.List(s.bundled, s.pluginsDir, plugins.Disabled(s.pluginsFile))
}

// InstallPlugin lets the user choose a folder (kind "folder") or a .zip file (kind "zip") and installs the plugin in it.
// The answer has the id of the plugin in Name; Cancelled if the dialog was closed.
func (s *FileService) InstallPlugin(ctx context.Context, kind string) Result {
	dialog := s.app.Dialog.OpenFile().
		AttachToWindow(s.windows.windowOf(ctx).win).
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
	return s.installChosen(abs)
}

// installChosen installs the plugin in abs, which the user has chosen. A plugin with code is not installed
// yet: the answer is pluginCode, the window asks, and InstallPluginAt goes on.
func (s *FileService) installChosen(abs string) Result {
	name, code, err := plugins.HasCode(abs)
	if err != nil {
		return fail(err, filepath.Base(abs))
	}
	if code {
		s.codeMu.Lock()
		s.codePending = abs
		s.codeMu.Unlock()
		return Result{Err: plugins.ErrCode, Name: name, Path: abs}
	}
	return s.installAt(abs)
}

// InstallPluginAt installs the plugin in a folder or .zip that the user has chosen, after he or she said yes to the
// question about its code (InstallPlugin answered pluginCode with this path). The question is not only the
// window's business: a plugin with code is installed only for the path that InstallPlugin has just answered with,
// and only once. Whatever else the window sends is refused.
func (s *FileService) InstallPluginAt(path string) Result {
	abs, _ := filepath.Abs(path)
	_, code, err := plugins.HasCode(abs)
	if err != nil {
		return fail(err, filepath.Base(abs))
	}
	if code {
		s.codeMu.Lock()
		allowed := s.codePending != "" && s.codePending == abs
		s.codePending = ""
		s.codeMu.Unlock()
		if !allowed {
			return fail(problem.New("pluginNotAsked", filepath.Base(abs)), filepath.Base(abs))
		}
	}
	return s.installAt(abs)
}

func (s *FileService) installAt(path string) Result {
	id, err := plugins.Install(path, s.pluginsDir)
	if err != nil {
		return fail(err, filepath.Base(path))
	}
	s.pluginsChanged()
	return Result{Name: id, Path: filepath.Join(s.pluginsDir, id)}
}

// RemovePlugin deletes a plugin of the user.
func (s *FileService) RemovePlugin(id string) Result {
	if err := plugins.Remove(s.pluginsDir, id); err != nil {
		return fail(err, id)
	}
	s.pluginsChanged()
	return Result{Name: id}
}

// SetPluginEnabled switches a plugin on or off (also one that comes with the program).
func (s *FileService) SetPluginEnabled(id string, enabled bool) Result {
	if err := plugins.SetEnabled(s.pluginsFile, id, enabled); err != nil {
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
