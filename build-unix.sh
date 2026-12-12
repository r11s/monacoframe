#!/bin/sh
# build-unix.sh: builds ./monacoframe on Linux (macOS: build-macos.sh, which also
# makes monacoframe.app).
set -e                # stop at the first error
cd "$(dirname "$0")"  # go to the script's folder
# Hides the harmless "deprecated" warnings.
export CGO_CFLAGS="-O2 -g -Wno-deprecated-declarations"
. ./buildinfo.sh     # time and commit for Help > About MonacoFrame
go build -tags production -trimpath -ldflags "-w -s $BUILDINFO"
echo "Done: ./monacoframe"
