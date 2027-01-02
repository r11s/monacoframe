//go:build windows

// platform_windows.go: Windows: the Recycle Bin and showing a file in the Explorer.

package platform

import (
	"errors"
	"fmt"
	"os/exec"
	"path/filepath"
	"runtime"
	"syscall"
	"unsafe"
)

var shFileOperation = syscall.NewLazyDLL("shell32.dll").NewProc("SHFileOperationW")

// shFileOp is SHFILEOPSTRUCTW of the Windows API.
type shFileOp struct {
	Hwnd     uintptr
	Func     uint32
	From     *uint16
	To       *uint16
	Flags    uint16
	Aborted  int32
	Mappings uintptr
	Title    *uint16
}

const (
	foDelete        = 0x0003
	fofNoConfirm    = 0x0010 // no question for each item
	fofAllowUndo    = 0x0040 // to the Recycle Bin
	fofNoErrorUI    = 0x0400
	fofWantNukeWarn = 0x4000 // if it cannot go to the Recycle Bin, Windows asks before it deletes for good
)

// Trash moves a path into the Recycle Bin.
func Trash(path string) error {
	if err := checkWindowsPath(path); err != nil {
		return err
	}
	from, err := syscall.UTF16FromString(filepath.Clean(path))
	if err != nil {
		return err
	}
	from = append(from, 0) // the list ends with two zeros
	op := shFileOp{Func: foDelete, From: &from[0], Flags: fofAllowUndo | fofNoConfirm | fofNoErrorUI | fofWantNukeWarn}
	ret, _, _ := shFileOperation.Call(uintptr(unsafe.Pointer(&op)))
	runtime.KeepAlive(from)
	if ret != 0 {
		return fmt.Errorf("SHFileOperation: error %#x", ret)
	}
	if op.Aborted != 0 {
		return errors.New("cancelled")
	}
	return nil
}

// Reveal shows the item in the Explorer, selected. (The command line is given as it is: Go would
// put quotes around the whole of "/select,path", which Explorer does not understand. Explorer also
// ends with an error code when it worked, so the end is not looked at.)
func Reveal(path string) error {
	if err := checkWindowsPath(path); err != nil {
		return err
	}
	cmd := exec.Command("explorer.exe")
	cmd.SysProcAttr = &syscall.SysProcAttr{CmdLine: `explorer.exe /select,"` + filepath.Clean(path) + `"`}
	if err := cmd.Start(); err != nil {
		return err
	}
	go cmd.Wait()
	return nil
}

// OpenURL shows an address in the default browser. (rundll32 takes the address as it is: no shell reads it.)
func OpenURL(address string) error {
	cmd := exec.Command("rundll32", "url.dll,FileProtocolHandler", address)
	if err := cmd.Start(); err != nil {
		return err
	}
	go cmd.Wait()
	return nil
}

// SingleInstancePossible: can a second start of the program hand over to the first? (the program, cmd/monacoframe/main.go)
func SingleInstancePossible() bool { return true }
