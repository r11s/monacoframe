//go:build !windows && !darwin

// platform_other.go: Linux and the other systems: the trash and showing a file in the file manager.

package platform

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"time"
)

// Trash moves a path into the trash. "gio trash" does it as the desktop does (also for other drives);
// without it the trash of the home folder is used, as the FreeDesktop standard says.
func Trash(path string) error {
	if gio, err := exec.LookPath("gio"); err == nil {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		if exec.CommandContext(ctx, gio, "trash", "--", path).Run() == nil {
			return nil
		}
	}
	home := os.Getenv("XDG_DATA_HOME")
	if home == "" {
		user, err := os.UserHomeDir()
		if err != nil {
			return err
		}
		home = filepath.Join(user, ".local", "share")
	}
	return trashXDG(path, home)
}

// trashXDG moves a path into dataHome/Trash: the item into files/, and info/<name>.trashinfo that
// tells where it was (so that the file manager can put it back). Another drive is an error.
func trashXDG(path, dataHome string) error {
	files := filepath.Join(dataHome, "Trash", "files")
	infos := filepath.Join(dataHome, "Trash", "info")
	for _, dir := range []string{files, infos} {
		if err := os.MkdirAll(dir, 0o700); err != nil {
			return err
		}
	}
	base := filepath.Base(path)
	name, info := base, ""
	for n := 2; ; n++ {
		if _, err := os.Lstat(filepath.Join(files, name)); err != nil {
			// The info file is made with O_EXCL: it says the name is ours.
			info = filepath.Join(infos, name+".trashinfo")
			file, err := os.OpenFile(info, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
			if err == nil {
				_, err = fmt.Fprintf(file, "[Trash Info]\nPath=%s\nDeletionDate=%s\n",
					(&url.URL{Path: path}).EscapedPath(), time.Now().Format("2006-01-02T15:04:05"))
				if cerr := file.Close(); err == nil {
					err = cerr
				}
				if err != nil {
					os.Remove(info)
					return err
				}
				break
			}
			if !errors.Is(err, fs.ErrExist) {
				return err
			}
		}
		name = fmt.Sprintf("%s.%d", base, n)
	}
	if err := os.Rename(path, filepath.Join(files, name)); err != nil {
		os.Remove(info)
		return err
	}
	return nil
}

// Reveal shows the folder of a path in the file manager (the folder itself if it is one).
func Reveal(path string) error {
	dir := path
	if info, err := os.Stat(path); err == nil && !info.IsDir() {
		dir = filepath.Dir(path)
	}
	cmd := exec.Command("xdg-open", dir)
	if err := cmd.Start(); err != nil {
		return err
	}
	go cmd.Wait()
	return nil
}

// OpenURL shows an address in the default browser.
func OpenURL(address string) error {
	cmd := exec.Command("xdg-open", address)
	if err := cmd.Start(); err != nil {
		return err
	}
	go cmd.Wait()
	return nil
}

// SingleInstancePossible: can a second start of the program hand over to the first? (the program, cmd/monacoframe/main.go)
// On Linux that goes over the session bus of the desktop; without one, or when the variable
// MONACOFRAME_NO_SINGLE_INSTANCE is set (a sandbox may refuse the name), every start is a program
// of its own.
func SingleInstancePossible() bool {
	if os.Getenv("MONACOFRAME_NO_SINGLE_INSTANCE") != "" {
		return false
	}
	if os.Getenv("DBUS_SESSION_BUS_ADDRESS") != "" {
		return true
	}
	if dir := os.Getenv("XDG_RUNTIME_DIR"); dir != "" {
		if _, err := os.Stat(filepath.Join(dir, "bus")); err == nil {
			return true
		}
	}
	return false
}
