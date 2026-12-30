# macos-env.sh: used by build-macos.sh (". scripts/macos-env.sh").
# It checks that this Mac has the oldest macOS that MonacoFrame is built for, and
# sets the same minimum version for compiling and linking, otherwise the linker
# warns about object files built for a newer macOS.
#
# The only place with the number: also LSMinimumSystemVersion in Info.plist
# (build-macos.sh) takes $minimum.
minimum=13
# If this Mac is older, say so plainly instead of leaving it to an error message
# of the linker.
current=$(sw_vers -productVersion 2>/dev/null || true)
case "${current%%.*}" in
  ''|*[!0-9]*) ;;   # version not known: go on anyway
  *) if [ "${current%%.*}" -lt "$minimum" ]; then
       echo "MonacoFrame needs macOS $minimum or newer; this Mac has macOS $current." >&2
       exit 1
     fi ;;
esac
export MACOSX_DEPLOYMENT_TARGET=$minimum.0
export CGO_CFLAGS="-O2 -g -mmacosx-version-min=$minimum.0"
export CGO_LDFLAGS="-O2 -g -mmacosx-version-min=$minimum.0"
