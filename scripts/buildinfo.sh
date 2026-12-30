# buildinfo.sh: used by the build scripts (". scripts/buildinfo.sh", from the project folder). It sets
# $BUILDINFO for the linker: the time of the build and the commit, with a "+" if
# files were changed since the commit. Help > About MonacoFrame shows both. Without
# Git only the time is set; a plain "go build" sets nothing.
built=$(date '+%Y-%m-%d %H:%M')
commit=$(git rev-parse --short HEAD 2>/dev/null || true)
if [ -n "$commit" ] && [ -n "$(git status --porcelain --untracked-files=no 2>/dev/null)" ]; then
  commit="$commit+"
fi
BUILDINFO="-X 'main.built=$built' -X 'main.commit=$commit'"
