package main

import (
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"

	"monacoframe/internal/store"
)

func TestOnScreen(t *testing.T) {
	screens := []application.Rect{{X: 0, Y: 0, Width: 1920, Height: 1080}}
	if !onScreen(store.WindowState{X: 100, Y: 100, Width: 800, Height: 600}, screens) {
		t.Error("window on the screen")
	}
	if onScreen(store.WindowState{X: 3000, Y: 100, Width: 800, Height: 600}, screens) {
		t.Error("window on a missing screen")
	}
	if onScreen(store.WindowState{X: 100, Y: 2000, Width: 800, Height: 600}, screens) {
		t.Error("window below the screen")
	}
	// Half off the left edge, title bar still reachable.
	if !onScreen(store.WindowState{X: -500, Y: 10, Width: 800, Height: 600}, screens) {
		t.Error("window partly left of the screen")
	}
}
