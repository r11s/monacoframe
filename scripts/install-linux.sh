#!/bin/sh
# install-linux.sh: puts MonacoFrame in place for the current user (run it in the project
# folder after scripts/build-unix.sh; in the package of a release it is next to monacoframe):
#
#   sh scripts/install-linux.sh
#
# It asks what it needs to know, there are no options. It copies monacoframe to a
# folder of the current user (no root needed), puts MonacoFrame into the application
# menu with its icon, and on request a launcher on the desktop. If MonacoFrame is
# installed already, it offers to update or remove it. Settings (~/.config/MonacoFrame)
# are never touched. Afterwards this folder can be deleted.
set -e                # stop at the first error
cd "$(dirname "$0")"  # go to the script's folder
# The program is next to this script (the package of a release) or in the project folder, above scripts/ (after the build).
if [ ! -e "./monacoframe" ] && [ -e "../monacoframe" ]; then cd ..; fi
here=$PWD
source="$here/monacoframe"
default_folder="$HOME/.local/bin"
data="${XDG_DATA_HOME:-$HOME/.local/share}"
# GTK on Wayland names the window "org.wails.monacoframe" (the id Wails derives from
# the program name), and the menu matches the window by the name of this file.
launcher="$data/applications/org.wails.monacoframe.desktop"
old="$data/applications/monacoframe.desktop"  # an earlier version of this script
icon="$data/icons/hicolor/256x256/apps/monacoframe.png"
# The folder of the desktop: the one the system names, or Desktop in the home folder.
desktop_dir=$(xdg-user-dir DESKTOP 2>/dev/null || true)
[ -n "$desktop_dir" ] || desktop_dir="$HOME/Desktop"
desktop_link="$desktop_dir/MonacoFrame.desktop"

# Asks a yes/no question. $1 is the question, $2 the answer for Enter (y or n).
ask() {
    if [ "$2" = y ]; then hint="Y/n"; else hint="y/N"; fi
    while true; do
        printf '%s [%s] ' "$1" "$hint"
        read -r answer || answer=""
        answer=$(printf '%s' "$answer" | tr 'A-Z' 'a-z')
        case "$answer" in
            "") if [ "$2" = y ]; then return 0; else return 1; fi ;;
            y|yes|j|ja) return 0 ;;
            n|no|nein) return 1 ;;
        esac
    done
}

# Refreshes the caches. Not every system has these tools.
refresh() {
    gtk-update-icon-cache -q -f -t "$data/icons/hicolor" 2>/dev/null || true
    update-desktop-database -q "$data/applications" 2>/dev/null || true
}

# Writes the launcher file to $1. It points to the installed program $2.
# StartupWMClass is the window class that X11 reports.
write_launcher() {
    cat > "$1" <<LAUNCHER
[Desktop Entry]
Type=Application
Name=MonacoFrame
Comment=A simple editor with the Monaco editor of VS Code
Exec="$2" %F
Icon=monacoframe
Terminal=false
Categories=Utility;TextEditor;Development;
MimeType=text/plain;
StartupWMClass=monacoframe
LAUNCHER
}

install_to() {
    folder=$1
    case "$folder" in
        "~"*) folder="$HOME${folder#"~"}" ;;
    esac
    case "$folder" in
        /*) ;;
        *) echo "Please give the folder with its full path." >&2; exit 1 ;;
    esac
    if printf '%s' "$folder" | grep -q '["\\`$]'; then
        echo "The folder must not contain the characters \" \\ \` \$." >&2
        exit 1
    fi
    if [ ! -x "$source" ]; then
        echo "./monacoframe was not found. Run scripts/build-unix.sh first." >&2
        exit 1
    fi
    target="$folder/monacoframe"
    if ask "Put a launcher on the desktop?" y; then desktop=yes; else desktop=no; fi

    mkdir -p "$folder"
    if [ "$source" -ef "$target" ]; then
        echo "The program is in place already."
    else
        # Copy beside the target and rename, so that a program that is running
        # can be replaced, and a failed copy leaves the old file as it was.
        tmp=$(mktemp "$folder/.monacoframe.XXXXXX")
        cp "$source" "$tmp"
        chmod 755 "$tmp"
        mv -f "$tmp" "$target"
        echo "Copied: $target"
    fi

    mkdir -p "$(dirname "$launcher")" "$(dirname "$icon")"
    rm -f "$old"
    # the picture is in icon/ of the project folder, or next to the program in the package of a release
    if [ -f icon/monacoframe.png ]; then cp icon/monacoframe.png "$icon"; else cp "$here/monacoframe.png" "$icon"; fi
    write_launcher "$launcher" "$target"
    refresh
    echo "Application menu: $launcher"

    if [ "$desktop" = yes ]; then
        mkdir -p "$desktop_dir"
        write_launcher "$desktop_link" "$target"
        chmod +x "$desktop_link"
        # GNOME shows the icon only if the file is marked as trusted. Without gio
        # the icon asks once: right-click, Allow Launching.
        gio set "$desktop_link" metadata::trusted true 2>/dev/null || true
        echo "Desktop: $desktop_link"
    elif [ -f "$desktop_link" ]; then
        # An update without the wish for a launcher takes the old one away.
        rm -f "$desktop_link"
        echo "Removed: $desktop_link"
    fi

    echo "Done. Settings are in ~/.config/MonacoFrame and stay as they are."
    case ":$PATH:" in
        *":$folder:"*) ;;
        *) echo "Note: $folder is not in your search path; start MonacoFrame from the menu or with its full path." ;;
    esac
    if ask "Start MonacoFrame now?" n; then
        nohup "$target" > /dev/null 2>&1 &
    fi
}

remove_installed() {
    program=$1
    rm -f "$desktop_link" "$launcher" "$old" "$icon"
    refresh
    rm -f "$program"
    echo "Removed: the launchers, the icon and $program"
    echo "Done. Settings are in ~/.config/MonacoFrame and stay as they are."
}

# Is MonacoFrame installed already? The launcher says where.
installed=""
if [ -f "$launcher" ]; then
    installed=$(sed -n 's/^Exec="\(.*\)" %F$/\1/p' "$launcher" | head -n 1)
fi
if [ -z "$installed" ] || [ ! -f "$installed" ]; then
    installed=""
    if [ -f "$default_folder/monacoframe" ]; then installed="$default_folder/monacoframe"; fi
fi

if [ -n "$installed" ]; then
    echo "MonacoFrame is installed: $installed"
    printf '[U]pdate, [R]emove or [C]ancel? [U] '
    read -r choice || choice=""
    choice=$(printf '%s' "$choice" | tr 'A-Z' 'a-z')
    case "$choice" in
        ""|u) install_to "$(dirname "$installed")" ;;
        r) if ask "Remove MonacoFrame?" n; then remove_installed "$installed"; fi ;;
        *) echo "Nothing was changed." ;;
    esac
else
    printf 'Install to [%s] ' "$default_folder"
    read -r answer || answer=""
    install_to "${answer:-$default_folder}"
fi
