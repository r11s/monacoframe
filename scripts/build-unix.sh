#!/bin/sh
# build-unix.sh: builds ./monacoframe (in the project folder, above scripts/) on Linux (macOS: build-macos.sh, which also
# makes monacoframe.app).
#
# Linux needs cgo: Wails talks to GTK 4 and WebKitGTK 6.0 through C code. Without a
# C compiler Go says only "build constraints exclude all Go files", so this script
# checks first and names what is missing.
set -e                # stop at the first error
cd "$(dirname "$0")/.."  # go to the project folder (the one above scripts/)

packages="build-essential pkg-config libgtk-4-dev libwebkitgtk-6.0-dev"
compiler=${CC:-gcc}
if ! command -v "$compiler" > /dev/null 2>&1 || ! command -v pkg-config > /dev/null 2>&1; then
  echo "A C compiler and pkg-config are needed (MonacoFrame uses cgo on Linux)." >&2
  echo "On Ubuntu 24.04 or newer:  sudo apt install $packages" >&2
  exit 1
fi
tags=production
if pkg-config --exists gtk4 webkitgtk-6.0; then
  :
elif pkg-config --exists gtk+-3.0 webkit2gtk-4.1; then
  # Ubuntu 22.04 has no WebKitGTK 6.0; Wails can use GTK 3 instead.
  echo "GTK 4 / WebKitGTK 6.0 not found, building with GTK 3 (tag gtk3)."
  tags=production,gtk3
else
  echo "The development files of GTK 4 and WebKitGTK 6.0 are missing." >&2
  echo "On Ubuntu 24.04 or newer:  sudo apt install $packages" >&2
  echo "On Ubuntu 22.04:  sudo apt install build-essential pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev" >&2
  exit 1
fi

# Go 1.26 or newer. The Go of an older Ubuntu is too old; Ubuntu 24.04 has a newer
# one in /usr/lib/go-1.26 (sudo apt install golang-1.26-go).
gobin=go
if ! go version 2> /dev/null | grep -Eq 'go1\.(2[6-9]|[3-9][0-9])' && [ -x /usr/lib/go-1.26/bin/go ]; then
  gobin=/usr/lib/go-1.26/bin/go
fi

export CGO_ENABLED=1
# Hides the harmless "deprecated" warnings.
export CGO_CFLAGS="-O2 -g -Wno-deprecated-declarations"
. scripts/buildinfo.sh     # time and commit for Help > About MonacoFrame
"$gobin" build -tags "$tags" -trimpath -ldflags "-w -s $BUILDINFO" -o monacoframe ./cmd/monacoframe
echo "Done: ./monacoframe"
