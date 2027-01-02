#!/bin/sh
# test-and-build.sh: runs the tests, and builds only if all of them pass (Linux and macOS).
#
#   scripts/test-and-build.sh              tests, then build (build-unix.sh, on macOS build-macos.sh)
#   scripts/test-and-build.sh tests        tests only
#   scripts/test-and-build.sh build        build only
set -e                # stop at the first error
cd "$(dirname "$0")/.."  # go to the project folder (the one above scripts/)
mode=${1:-all}
case "$mode" in all | tests | build) ;; *) echo "Usage: $0 [tests|build]" >&2; exit 2 ;; esac

if [ "$mode" != build ]; then
  # The Go tests need what the build needs (cgo, GTK on Linux): the same settings as the build scripts.
  gobin=go
  tags=production
  if [ "$(uname)" = Darwin ]; then
    . scripts/macos-env.sh
    export CGO_CFLAGS="$CGO_CFLAGS -Wno-deprecated-declarations"
  else
    if ! go version 2> /dev/null | grep -Eq 'go1\.(2[6-9]|[3-9][0-9])' && [ -x /usr/lib/go-1.26/bin/go ]; then
      gobin=/usr/lib/go-1.26/bin/go
    fi
    if ! pkg-config --exists gtk4 webkitgtk-6.0 2> /dev/null && pkg-config --exists gtk+-3.0 webkit2gtk-4.1 2> /dev/null; then
      tags=production,gtk3
    fi
    export CGO_ENABLED=1
    export CGO_CFLAGS="-O2 -g -Wno-deprecated-declarations"
  fi

  # The order is the one of the task "Check everything": the quick checks first, the slow tests last.
  if command -v node > /dev/null 2>&1; then
    echo "== Tests of the checker of the rules (node tools/test-rules.mjs)"
    node tools/test-rules.mjs
    echo "== Rules of the code (node tools/check-rules.mjs)"
    node tools/check-rules.mjs
    echo "== Syntax of the files (node tools/check-syntax.mjs)"
    node tools/check-syntax.mjs
    echo "== Go formatting (node tools/check-gofmt.mjs)"
    GOFMT="$(dirname "$gobin")/gofmt"
    [ "$gobin" = go ] && GOFMT=gofmt
    GOFMT="$GOFMT" node tools/check-gofmt.mjs
  else
    echo "Node.js not found: the checks and the tests of the interface are skipped."
  fi
  echo "== go vet"
  "$gobin" vet -tags "$tags" ./...
  if command -v node > /dev/null 2>&1; then
    echo "== Tests of the interface (npm test)"
    npm test
  fi
  echo "== go test"
  "$gobin" test -count=1 -tags "$tags" ./...
  echo "All tests passed."
fi

if [ "$mode" != tests ]; then
  echo "== Build"
  if [ "$(uname)" = Darwin ]; then scripts/build-macos.sh; else scripts/build-unix.sh; fi
fi
