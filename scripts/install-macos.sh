#!/bin/sh
# install-macos.sh: puts MonacoFrame in place for the current user (run it in the project
# folder after scripts/build-macos.sh; in the package of a release it is next to monacoframe.app):
#
#   sh scripts/install-macos.sh
#
# It asks what it needs to know, there are no options. It copies monacoframe.app to a
# folder of the current user (no administrator password), and on request puts an
# alias on the desktop. Launchpad and Spotlight find the app in the Applications
# folder. If MonacoFrame is installed already, it offers to update or remove it.
# Settings (~/Library/Application Support/MonacoFrame) are never touched, except for
# one small file "install-path" there, which remembers the folder. Afterwards
# this folder can be deleted.
set -e                # stop at the first error
cd "$(dirname "$0")"  # go to the script's folder
# The program is next to this script (the package of a release) or in the project folder, above scripts/ (after the build).
if [ ! -e "./monacoframe.app" ] && [ -e "../monacoframe.app" ]; then cd ..; fi
here=$PWD
source="$here/monacoframe.app"
default_folder="$HOME/Applications"
support="$HOME/Library/Application Support/MonacoFrame"
record="$support/install-path"
desktop_link="$HOME/Desktop/MonacoFrame"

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

# The app cannot be replaced while it runs. The script never closes it itself,
# because files that are open in it would be lost: you close it, and the script
# waits.
wait_closed() {
    while pgrep -x monacoframe > /dev/null 2>&1; do
        printf 'MonacoFrame is running. Save your files and close it, then press Enter (q = cancel) '
        read -r answer || answer="q"
        case "$answer" in
            q|Q) echo "Cancelled: MonacoFrame is still open." >&2; exit 1 ;;
        esac
    done
}

# Takes the alias or link on the desktop away (only a file or a link, never a
# folder).
remove_desktop_link() {
    if [ -L "$desktop_link" ] || [ -f "$desktop_link" ]; then
        rm -f "$desktop_link"
        echo "Removed: $desktop_link"
    fi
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
    if [ ! -d "$source" ]; then
        echo "./monacoframe.app was not found. Run scripts/build-macos.sh first." >&2
        exit 1
    fi
    target="$folder/monacoframe.app"
    if ask "Put an alias on the desktop?" y; then desktop=yes; else desktop=no; fi

    mkdir -p "$folder"
    if [ "$source" -ef "$target" ]; then
        echo "The program is in place already."
    else
        wait_closed
        # Copy beside the target and rename, so that a failed copy leaves the old
        # app as it was. ditto is part of macOS and copies an app as it is.
        rm -rf "$target.new"
        ditto "$source" "$target.new"
        # A program that was downloaded has a mark that makes the system ask; one
        # that was built here has none, so this is only a precaution.
        xattr -dr com.apple.quarantine "$target.new" 2>/dev/null || true
        rm -rf "$target"
        mv "$target.new" "$target"
        echo "Copied: $target"
    fi
    mkdir -p "$support"
    printf '%s\n' "$target" > "$record"

    if [ "$desktop" = yes ]; then
        remove_desktop_link > /dev/null
        # An alias made by the Finder keeps the icon and works like the app. The
        # first time, macOS asks whether Terminal may control the Finder. If it
        # does not work, a symbolic link is made instead.
        if osascript \
            -e 'on run argv' \
            -e 'tell application "Finder" to make new alias file to (POSIX file (item 1 of argv)) at desktop with properties {name:"MonacoFrame"}' \
            -e 'end run' "$target" > /dev/null 2>&1 && [ -e "$desktop_link" ]; then
            echo "Desktop: alias $desktop_link"
        else
            ln -s "$target" "$desktop_link"
            echo "Desktop: link $desktop_link (the Finder could not make an alias)"
        fi
    else
        remove_desktop_link
    fi

    echo "Done. Settings are in ~/Library/Application Support/MonacoFrame and stay as they are."
    if ask "Start MonacoFrame now?" n; then
        open "$target"
    fi
}

remove_installed() {
    app=$1
    wait_closed
    remove_desktop_link
    rm -rf "$app"
    rm -f "$record"
    echo "Removed: $app"
    echo "Done. Settings are in ~/Library/Application Support/MonacoFrame and stay as they are."
}

# Is MonacoFrame installed already? The record says where; else the usual places.
installed=""
if [ -f "$record" ]; then
    installed=$(head -n 1 "$record")
fi
if [ -z "$installed" ] || [ ! -d "$installed" ]; then
    installed=""
    for candidate in "$default_folder/monacoframe.app" /Applications/monacoframe.app; do
        if [ -d "$candidate" ]; then installed="$candidate"; break; fi
    done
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
