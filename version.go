// version.go: the version number and what tells one build from another.

package main

import "strings"

// version is the version number of MonacoFrame, it is only here.
const version = "0.1.0"

// built is the date and time of the build and commit the commit it was built
// from. The build scripts set both (option -X of the linker); with a plain
// "go build" they are empty.
var built, commit string

// describe puts the version number, the time of the build and the commit
// together: "0.1.0 · 2026-12-11 14:32 · b5c8e91". Parts that are not known are
// left out.
func describe(version, built, commit string) string {
	parts := []string{version}
	for _, part := range []string{built, commit} {
		if part != "" {
			parts = append(parts, part)
		}
	}
	return strings.Join(parts, " · ")
}
