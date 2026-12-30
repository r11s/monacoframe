#!/bin/sh
# build-macos.sh: builds MonacoFrame on macOS. The results are ./monacoframe and
# ./monacoframe.app (the same program with its name and icon, for the Dock and
# the Finder).
set -e                # stop at the first error
cd "$(dirname "$0")/.."  # go to the project folder (the one above scripts/)
# The check of the macOS version and the minimum version for compiling and
# linking (shared with the other build scripts of this folder).
. scripts/macos-env.sh
# Hides the harmless "deprecated" warnings.
export CGO_CFLAGS="$CGO_CFLAGS -Wno-deprecated-declarations"
. scripts/buildinfo.sh     # time and commit for Help > About MonacoFrame
go build -tags production -trimpath -ldflags "-w -s $BUILDINFO" -o monacoframe ./cmd/monacoframe

# --- monacoframe.app ---
# macOS takes the name and the icon of a program from an app bundle: a folder
# with Info.plist, the program itself and the icon as .icns.
version=$(sed -n 's/^const version = "\(.*\)"/\1/p' cmd/monacoframe/version.go)
app=monacoframe.app
rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp monacoframe "$app/Contents/MacOS/monacoframe"

# The .icns is made from the PNG. iconutil wants the sizes in an .iconset
# (the name of each file says the size).
work=$(mktemp -d)
iconset="$work/monacoframe.iconset"
mkdir "$iconset"
for size in 16 32 64 128 256 512; do
  sips -z $size $size icon/monacoframe.png --out "$work/s$size.png" > /dev/null
done
cp "$work/s16.png"  "$iconset/icon_16x16.png"
cp "$work/s32.png"  "$iconset/icon_16x16@2x.png"
cp "$work/s32.png"  "$iconset/icon_32x32.png"
cp "$work/s64.png"  "$iconset/icon_32x32@2x.png"
cp "$work/s128.png" "$iconset/icon_128x128.png"
cp "$work/s256.png" "$iconset/icon_128x128@2x.png"
cp "$work/s256.png" "$iconset/icon_256x256.png"
cp "$work/s512.png" "$iconset/icon_256x256@2x.png"
cp "$work/s512.png" "$iconset/icon_512x512.png"
iconutil -c icns "$iconset" -o "$app/Contents/Resources/monacoframe.icns"
rm -rf "$work"

cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>MonacoFrame</string>
  <key>CFBundleDisplayName</key><string>MonacoFrame</string>
  <key>CFBundleIdentifier</key><string>io.github.r11s.monacoframe</string>
  <key>CFBundleExecutable</key><string>monacoframe</string>
  <key>CFBundleIconFile</key><string>monacoframe</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$version</string>
  <key>CFBundleVersion</key><string>$version</string>
  <key>LSMinimumSystemVersion</key><string>$minimum.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
PLIST

# A signature without a certificate ("ad hoc"): enough to run it on this Mac.
codesign --force --deep --sign - "$app" > /dev/null 2>&1 || true
echo "Done: ./monacoframe and ./monacoframe.app"
