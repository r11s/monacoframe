// Package frontend holds the user interface (HTML, CSS and JavaScript in this folder) so that the program can carry
// it inside.
package frontend

import "embed"

// Files is this folder as the window loads it: index.html at the top. "all:" takes in files whose names start with
// "." or "_" as well.
//
//go:embed index.html style.css all:img all:js all:manual all:plugins all:templates all:vendor
var Files embed.FS
