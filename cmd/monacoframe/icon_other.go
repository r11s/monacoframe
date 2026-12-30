//go:build !darwin

package main

// No icon is set from here on Windows and Linux. Windows takes it from the
// resource in rsrc_windows_amd64.syso (this folder) (see icon/monacoframe.rc).
var appIcon []byte
