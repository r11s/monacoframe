//go:build darwin

// platform_darwin.go: macOS: the trash and showing a file in the Finder.

package main

import (
	"context"
	"os/exec"
	"time"
)

// trash moves a path into the trash through the Finder (as the user does it, with "Put Back").
// The first time macOS asks whether MonacoFrame may control the Finder; if the answer is no, the
// error is reported ("noTrash") and the user can delete the item for good.
func trash(path string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	// The path is an argument of the script, not part of its text.
	out, err := exec.CommandContext(ctx, "osascript",
		"-e", "on run argv",
		"-e", `tell application "Finder" to delete (POSIX file (item 1 of argv))`,
		"-e", "end run",
		path).CombinedOutput()
	if err != nil && len(out) > 0 {
		return &scriptError{string(out)}
	}
	return err
}

type scriptError struct{ text string }

func (e *scriptError) Error() string { return e.text }

// reveal shows the item in the Finder.
func reveal(path string) error {
	cmd := exec.Command("open", "-R", path)
	if err := cmd.Start(); err != nil {
		return err
	}
	go cmd.Wait()
	return nil
}

// openURL shows an address in the default browser.
func openURL(address string) error {
	cmd := exec.Command("open", address)
	if err := cmd.Start(); err != nil {
		return err
	}
	go cmd.Wait()
	return nil
}

// singleInstancePossible: can a second start of the program hand over to the first? (main.go)
func singleInstancePossible() bool { return true }
