#!/bin/sh
# build-unix.sh: builds ./monacoframe on Linux and macOS.
set -e                # stop at the first error
cd "$(dirname "$0")"  # go to the script's folder
# Hides the harmless "deprecated" warnings.
export CGO_CFLAGS="-O2 -g -Wno-deprecated-declarations"
built=$(date '+%Y-%m-%d %H:%M')
commit=$(git rev-parse --short HEAD 2>/dev/null || true)
if [ -n "$commit" ] && [ -n "$(git status --porcelain --untracked-files=no 2>/dev/null)" ]; then
  commit="$commit+"
fi
go build -tags production -trimpath -ldflags "-w -s -X 'main.built=$built' -X 'main.commit=$commit'"
echo "Done: ./monacoframe"
