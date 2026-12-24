//go:build !darwin

package main

import "github.com/wailsapp/wails/v3/pkg/application"

// setAppMenu does nothing on Windows and Linux: there the menu is the one in
// the window (see appmenu_darwin.go for macOS).
func setAppMenu(*application.App, *FileService) {}
