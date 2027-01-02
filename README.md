# MonacoFrame

A simple editor in its own window: the editor of VS Code (Monaco) in a
[Wails](https://wails.io) program. The functions you need, without endless plugins and without keys that behave strangely.
Windows, Linux, macOS.

Website: <https://r11s.github.io/monacoframe/> (the folder `docs/`, shown by GitHub Pages: Settings > Pages > Branch `main`, folder `/docs`).

Status: version 0.3.0. Menu bar. Open, edit and save text files, several at a time in tabs, with a file tree, in several windows. Remembers the session. Settings and color schemes. Plugins (Help > Plugins). Markdown and SVG can be shown rendered. Notices when a file was changed by another program.

## Build

You need Go (1.26 or newer). Windows needs nothing else. Linux and macOS need a C compiler too (cgo):
Wails talks to the system's window library through C.

- **Ubuntu 24.04 or newer:** `sudo apt install build-essential pkg-config libgtk-4-dev libwebkitgtk-6.0-dev`
  (and `golang-1.26-go` if your `go` is older; `scripts/build-unix.sh` then finds `/usr/lib/go-1.26/bin/go` itself).
  Ubuntu 22.04 has no WebKitGTK 6.0: `libgtk-3-dev libwebkit2gtk-4.1-dev` instead, the script builds with GTK 3 then.
- **macOS:** the Xcode command line tools, `xcode-select --install`.

    go mod tidy        # once: downloads Wails and writes go.sum
    go test ./...      # tests of the Go code (all packages)
    npm test           # tests of the search, texts, settings, shortcuts and of the checkers of the rules and of the syntax (needs only Node)
    npm run check-rules    # the rules of docs/dev/rules/ on frontend/js (needs only Node)
    npm run check-gofmt    # the Go files are formatted like gofmt wants (needs Go)
    npm run check-syntax   # the syntax of the HTML, CSS, Markdown, JSON and SVG files and their links (needs only Node)
    npm run test:browser   # the window in a browser (Chromium); needs npm install and npx playwright install chromium
    scripts/build-unix.sh    # Linux  (macOS: scripts/build-macos.sh, Windows: .\scripts\build-windows.ps1)

`.\scripts\test-and-build.ps1` (Windows) or `scripts/test-and-build.sh` (Linux, macOS) runs the checks of the rules, of the syntax and of the Go formatting, `go vet`, `npm test` and `go test`, and builds only if all of
them pass (`-TestsOnly` / `tests` and `-SkipTests` / `build` do one part).

The editor (Monaco) is already in `frontend/vendor/monaco/`, so the build needs no npm.
To update Monaco or change what is in it: `npm install` and `npm run build-monaco`.

Tests, and what to try by hand in the real window: `docs/dev/TESTING.md`.
How the JavaScript of the window is written (the rules, and the tools that check them): `docs/dev/rules/`.

## Install

### From a package

Ready-made packages are on the [Releases page](https://github.com/r11s/monacoframe/releases/latest), with `SHA256SUMS.txt`:
`MonacoFrame-<version>-windows-amd64.zip`, `…-linux-amd64.tar.gz` and `…-macos-arm64.zip`. The program is not signed, so the
system may warn about it once.

**Windows.** Unblock the ZIP *before* you unpack it: Windows marks every file from the internet, and a file unpacked from a marked ZIP is
marked too (then SmartScreen stops the program and PowerShell refuses the install script). Right-click the ZIP, Properties, tick *Unblock*.
Or in PowerShell:

    Get-FileHash .\MonacoFrame-*-windows-amd64.zip -Algorithm SHA256   # compare with SHA256SUMS.txt
    Unblock-File .\MonacoFrame-*-windows-amd64.zip

Unpack it, then double-click `install-windows.cmd` (it starts `install-windows.ps1`; or run `.\install-windows.ps1` in PowerShell, or just `monacoframe.exe`). If Windows still shows "Windows protected your PC": *More info*, *Run anyway*.
If you unpacked before unblocking, once in the unpacked folder (one command per line):

    Get-ChildItem -Recurse | Unblock-File
    powershell -ExecutionPolicy Bypass -File .\install-windows.ps1

**Linux** (Ubuntu 24.04 or newer; needs `libgtk-4-1` and `libwebkitgtk-6.0-4`): `tar xzf MonacoFrame-*-linux-amd64.tar.gz`, then `sh install-linux.sh` in the folder.

**macOS** (13 or newer, Apple silicon): unpack the ZIP, remove the block once with `xattr -dr com.apple.quarantine monacoframe.app`, then `sh install-macos.sh`.

### From the source

Build first (see above), then run the script of your system in the same folder. It asks what it needs to
know (there are no options), installs for the current user only (no administrator rights, no root), and offers to
update or remove an existing installation. The scripts do not change the folder of the shell (`go build -C`, `git -C`). The settings (`session.json`, `settings.json`, `recent.json`) are never touched.
Afterwards the source folder can be deleted.

| System | Build | Install | What it does |
| --- | --- | --- | --- |
| Windows | `.\scripts\build-windows.ps1` | `.\scripts\install-windows.ps1` | copies `monacoframe.exe` to `%LocalAppData%\Programs\MonacoFrame`, Start menu entry, desktop shortcut on request |
| Linux | `scripts/build-unix.sh` | `sh scripts/install-linux.sh` | copies `monacoframe` to `~/.local/bin`, entry in the application menu with icon, desktop launcher on request |
| macOS | `scripts/build-macos.sh` | `sh scripts/install-macos.sh` | builds `monacoframe.app`, copies it to `~/Applications`, alias on the desktop on request |

If PowerShell refuses to run the script (execution policy):
`powershell -ExecutionPolicy Bypass -File .\scripts\install-windows.ps1`. A running MonacoFrame cannot be replaced; the
script waits until you have closed it (it never closes it itself).

## Structure (MVC)

| Part | Files |
| --- | --- |
| Model: files, settings, session, plugins (no Wails) | `internal/` (see the map below) |
| Controller: dialogs and calls from the window | `internal/app/` (Go), `frontend/js/app/` (the parts of the window: tabs, files, closing, folder, menus, keys, settings; started by `frontend/js/app.js`) |
| View: the page with Monaco | `frontend/index.html`, `style.css`, `js/editor/view.js` |

`cmd/monacoframe/` only connects the parts. `frontend/js/backend.js` is the only file that knows Wails.

### Folders of the repository

| Folder | What is in it |
| --- | --- |
| `cmd/monacoframe/` | the program: `main.go`, the version number (`version.go`), the icon (`icon_*.go`, `rsrc_windows_amd64.syso`) |
| `internal/` | the Go code (map below) |
| `frontend/` | the user interface that the program carries inside (`embed.go`): `index.html`, `style.css`, `js/`, `vendor/` (Monaco, Markdown), `manual/`, `plugins/` (the plugins that come with the program), `img/` |
| `frontend/js/` | `app.js` (starts the window), `backend.js` (the calls to Go), `i18n.js` (texts); in folders: `app/` (the parts of the window), `editor/` (Monaco, hex view, pictures), `preview/` (Markdown and SVG view), `ui/` (menu, dialogs, tree, Quick Open), `settings/` (settings page, color schemes, plugins) |
| `optional-plugins/` | plugins that are **not** part of the program (`vim-syntax`); install them with Help > Plugins |
| `scripts/` | build, install and test-and-build scripts for Windows, Linux and macOS |
| `tools/` | tools for the developer: making Monaco and the other bundles (`build-*.mjs`), the tests of the page (`test-*.mjs`, `browser/`), the data of the Vim plugin (`vim/`, `themes/`) |
| `docs/` | the web site (GitHub Pages); `docs/dev/` has `TESTING.md`, `RELEASE_NOTES.md` and the rules for the JavaScript (`rules/`) |
| `icon/`, `licenses/` | the icon of the program, the license texts of everything that is in the program |

### Map of the Go code

The packages in `internal/` know nothing about Wails and can be read (and tested with `go test ./...`) one by one. The files
in `internal/app/` are the glue: `FileService` with the methods that the window calls, the dialogs, the windows and the menu.

| Package | What it does |
| --- | --- |
| `internal/problem` | the one kind of error that the window can explain: a code and a detail (`err_<code>` in `i18n.js`) |
| `internal/files` | read and write text files (encoding, line ends, checks), list folders, create, rename, copy, move, trash, pictures, the hex view |
| `internal/store` | what is kept between two runs in `~/.monacoframe`: session (the windows), settings, recent folders and files |
| `internal/themes` | the color scheme files of the user (`~/.monacoframe/themes`) |
| `internal/plugins` | find, read, install, remove, switch off and on the plugins; serve the files of the plugins of the user |
| `internal/page` | the files of an HTML page that is shown in the view (only below its folder) |
| `internal/platform` | the things that differ by system: trash, show in the file manager, open a link, one program at a time |
| `internal/web` | the small web server for View > Open in Browser (with the Markdown page in `assets/`) |

| File | What it does |
| --- | --- |
| `cmd/monacoframe/main.go`, `version.go` | start, put the parts together, version and build time |
| `internal/app/run.go` | the program: service, windows of the last session, the Wails application |
| `internal/app/controller.go` | `FileService`: the calls from the window and the dialogs, the answer type `Result` |
| `internal/app/windowservice.go` | the methods of `FileService` about the window (new window, folder, session, closing): they only pass the call on to `windowSet` |
| `internal/app/windows.go`, `closing.go`, `launch.go`, `window.go` | `windowSet`: the windows (one record for each), the session file, closing and quitting, the command line, size and place; tested without a window (`windowset_test.go`) |
| `internal/app/webservice.go` | connects the web server to the windows |
| `internal/app/appmenu_*.go`, `cmd/monacoframe/icon_*.go` | the menu of macOS, the icon |

To read the program: `cmd/monacoframe/main.go` -> `internal/app/run.go` -> `controller.go` -> the package that the method calls.

## Menu bar

File, Edit, View, Go, Help, like VS Code but only what MonacoFrame can do. The menus are part of the page (the same
on Windows, Linux and macOS), not the menu of the system. Click, or Alt+letter (Alt+F, Alt+E, ... on Windows and
Linux; the letter is underlined while Alt is held), then Up/Down/Left/Right, Enter, Esc. Help has the list of shortcuts
(made from the menus) and "About". Edit works on the editor (undo, clipboard, find, replace, comment, move and
duplicate lines); View switches side bar, minimap, scroll bar, word wrap, whitespace and the font size, and keeps it in the settings.
`Ctrl +` / `Ctrl -` / `Ctrl 0` change the font size, `Ctrl+Q` quits on Linux.

## Keys

Ctrl/Cmd+N new, +Shift+N new window, +O open, +S save, +Shift+S save as, +W close file,
Ctrl+Tab / Ctrl+Shift+Tab (or Ctrl+PageDown / PageUp) next and previous tab,
Ctrl/Cmd+B show or hide the side bar, Ctrl/Cmd+P quick open, Ctrl/Cmd+, settings. Closing a window and Quit (File > Quit, Cmd+Q on macOS, Ctrl+Q on Linux) always ask first in one dialog,
which names the files with unsaved changes (Save All, Don't Save, Cancel); see "Several windows".

File tree: "Open Folder" (or a folder on the command line, `monacoframe C:\work\project`). Opening **another** folder
closes the open files first (one question about unsaved changes: Save All, Don't Save, Cancel; Cancel keeps everything as it is);
the same folder again, or the first folder when none was open, leaves the tabs alone. If two open files have the same name
(`main.go` in two folders) their tabs show the last folders of the path beside the name (`main.go  src`, `main.go  cmd`),
as few as it takes to tell them apart (`frontend/js/ui/tablabels.js`); the full path is in the tooltip. Click opens a
file in a tab; in the tree the arrow keys, Enter and Space work. `.git`, `node_modules`, `.svn`, `.hg` are
not shown. The tree reads folders again when the window gets the focus and with the reload button.

Context menus (right click, or the menu key in the tree), as in VS Code. A tab: Close, Close Others, Close to the Right, Close Saved,
Close All, Copy Path, Copy Relative Path, Reveal in File Explorer (Finder, file manager), Reveal in Side Bar. The tree: New File, New Folder,
Reveal in File Explorer, Cut, Copy, Paste, Copy Path, Copy Relative Path, Rename (F2) and Delete. A new name is typed in the row itself.
Delete asks first and moves the item to the trash of the system (Recycle Bin, Trash); where that is not possible it asks again before
deleting for good. Open tabs follow a rename or move; a file that is deleted closes its tab, or, if it has unsaved changes, keeps the text in
a tab without a name. Cut and Copy work inside the tree (not with other programs), and there is one item at a time.
**Edit > Format Document** (Shift+Alt+F, also in the context menu of the editor) formats a JSON file: every value on its own line,
indented like the setting says (spaces or tabs), `{}` and `[]` when empty. Keys keep their order, strings and numbers are copied
letter for letter, so only the white space changes (`frontend/js/editor/jsonformat.js`, tested in `tools/test-logic.mjs`). A step of undo takes it back.
Text that is no JSON stays as it is and the message bar names the place of the mistake (JSON with comments is not formatted).
The Monaco of MonacoFrame has no language services (they would need workers and several MB), so there is no formatter for CSS,
HTML or JavaScript. JSON is a language of its own here (`frontend/js/editor/jsonlanguage.js`: colors, brackets, quotes) because it is one of the
services that were left out.
Everything else is Monaco: Ctrl+F find,
Ctrl+H replace, Alt+click or Ctrl+Alt+Up/Down more cursors, Ctrl+Z undo, and so on.

## Session

On the next start MonacoFrame shows the windows where they were (if that is still on a screen), each with the folder of
the tree, the side bar and the tabs with their files and cursors. Files that are gone are left out. Texts
that were not saved are not remembered: closing asks about them. Files and folders named on the command
line come on top of the last session (in the window that was used last).

The session is the file `session.json` in the settings folder of the user (Windows `%AppData%\MonacoFrame`,
Linux `~/.config/MonacoFrame`, macOS `~/Library/Application Support/MonacoFrame`). Deleting it starts clean. It has one record for each window
(`{ "windows": [{ "id", "window": place and size, "ui": folder, tabs ..., "seen": time of the last use }] }`); a file of the time with one window
(`window` and `ui` at the top) is read as one record and written in the new form. The places of the windows are written a second after every move; tabs and
folder a second after a change, the cursor after five seconds of calm; nothing is written if nothing changed.
So a crash loses almost nothing.

## Several windows

**File > New Window** (Ctrl/Cmd+Shift+N) opens another window next to this one, without a folder, with the size of this one a little
lower and to the right. **File > Open Folder in New Window …** asks for a folder and shows it in a window of its own; in the list of
**Open Recent Folders …** Shift+Enter does the same. If another window shows that folder already, that window comes to the front instead.
Placing the windows side by side is left to the system (Windows: Win+arrow keys). At most 12 windows can be open.

One program runs: every window has its own folder, tabs and side bar, and they share the settings (a change in one window is taken over
by the others at once), the lists of recent folders and files, and the color schemes. The title of a window names its file and folder, so the taskbar tells
them apart. If the same file is open in two windows and one saves it, the other finds "changed by another program" when it saves
(the check of "Changed files" below), so nothing is overwritten by accident.

- **Closing a window** (its close button, Alt+F4 on Windows) closes that window only. It asks as before about unsaved changes; without any it asks
  "Close this window?". The window is then no longer part of the session, so it does not come back. The last window closes the program.
- **Quit** (File > Quit, Cmd+Q, Ctrl+Q on Linux) asks every window in turn, this one first (one question about unsaved changes each, "Quit
  MonacoFrame?" once at the beginning). All windows stay in the session. "Cancel" in any window ends the quit; windows that were closed already stay closed.
- **Windows at start** (setting, General): *All* brings back every window that was open (the default), *The one used last* only that
  one, *None* starts with one empty window.
- **Starting the program again** (a file or folder opened from the file manager, or `monacoframe C:\work\other` in a shell) does not start a second program:
  the one that runs opens a window for it (a folder that is open already is brought to the front). This uses a lock of the system (a named object on Windows, the
  session bus of the desktop on Linux, the system itself on macOS). Without a session bus on Linux, or if the variable
  `MONACOFRAME_NO_SINGLE_INSTANCE` is set, every start is a program of its own (then two programs write the same `session.json`).
- **The web server** (View > Open in Browser) has one site folder at a time: that of the window that opened a folder or used "Open in
  Browser" last. A page that is open in the browser from the folder of another window shows the other folder after a reload.

How it works: `windowSet` (`internal/app/windows.go`) keeps a record for every window (`winState`) and finds the window of a call (Wails puts it into the context of the call;
the methods of `FileService` that need it take `context.Context` first, the user interface does not pass it). An event for one window carries the
name of the window (`WindowKey`), because Wails sends every event to all windows; `backend.js` lets only the matching ones through. The tests are
in `windows_test.go` and `session_test.go`.

## Open Recent

**File > Open Recent Folders …** and **Open Recent Files …** list the folders or the files opened last, the newest first, each in a list to
search in (type a few letters of the name or the path, Up/Down, Enter opens, Esc closes). A folder replaces the open one (the open files
are closed first, see above), a file opens in a tab. What is open already is left out, and so is what cannot be found now (a drive that is
not there; the entry stays and comes back with the drive). The last line, **Clear Both Lists**, empties both lists. It keeps the last 40
and shows 20.

## Without a file, close file, close folder

There is not always a tab: after the last file is closed (and at the start without a session) the window shows no empty "Untitled" tab.
Without a folder it shows the start view (`#start` in `index.html`: a hint and the buttons Open Folder, Open File, New File, Recent
Folders); with a folder the place stays empty. **File > Close File** (Ctrl/Cmd+W) closes the tab that is shown and is off without a tab;
**File > Close Folder** closes all files (one question about unsaved changes, as for another folder), empties the file tree
(`tree.clearRoot()`) and tells the web server that there is no folder. Save and Save As do nothing without a tab. File > New File
(Ctrl/Cmd+N) still makes an "Untitled" tab. The program then has no state in which `active` may not be empty: everything in `frontend/js/app/`
that uses it asks first.

A folder or file is noted when the user opens it (menu, tree, Quick Open, command line, a link in the view), not when the last session is
built again. It is kept by Go in `recent.json` next to `session.json` and read and written anew each time, so several windows do not
overwrite each other (`internal/store/recent.go`, tested with `go test`).

## Hex view

A file that is no text (it has zero bytes: programs, archives, documents) opens in a tab as hex and ASCII, read only:

    00000000  25 50 44 46 2d 31 2e 37  0a 25 e2 e3 cf d3 0a 31  |%PDF-1.7.%.....1|

Go reads 64 KB at a time (`internal/app/hex.go`, `FileSection`), buttons move between the sections, so a file of any size opens at once.
Control characters are red and the bytes from 80 on (umlauts, byte order mark, no-break space) orange, so that hidden characters
stand out; both colors are checked for contrast like the others (`contrast.js`). **View > Hex View** shows any named file this way,
also a text or a picture, and takes it back; a text with changes that are not saved shows the saved file, with a note. The bytes
cannot be edited here. The lines are made by `frontend/js/editor/hexdump.js` (tested with `npm test`), the window is `hexview.js`.

## View and source of Markdown and SVG

A file with the ending .md, .markdown, .mdown, .mkd or .svg shows either its **source** (the editor) or its **rendered view**, never
both: **View > Show Source / Show Rendered View** (Ctrl/Cmd+Shift+V), the button at the right of the status bar ("View" / "Source")
and the context menus (editor, tab, view) switch. A file that is opened starts in the view; a new tab without a file starts in the
source. The setting belongs to the tab and is saved with the session. The place in the text stays when you switch.

- **Markdown:** a double click on a block goes to the source, with the cursor in its line. **Links:** `#name` scrolls to a place in
  the page, a web address opens in the browser of the system, a link to a file beside it (a `.md` file, say) opens it in a new tab.
- **Front matter** (the fields at the top of a file for Hugo or Jekyll: `---` YAML `---`, `+++` TOML `+++` or a JSON object) is shown
  as a folded box "Front Matter · title". A block that is not closed, or JSON that is not valid, is just text.
- **HTML in Markdown:** a short list of safe tags and attributes stays (`<p align="center"><img …></p>`, `<details>`, tables, links,
  check boxes of task lists), the rest is removed: scripts, event attributes, styles, forms, frames (DOMPurify, `markdown.js`).
- **SVG** is text (XML) and is edited as text. The view is an `<img>` with the file as a data address on a light check pattern, under a
  strict content policy: nothing in the file runs or loads. `frontend/js/preview/svgprofile.js` says what an SVG may contain (shapes, text,
  gradients, filters, `<style>` that does not reach out, `<image>` with `data:image/…` only). When a file is opened or saved and contains
  scripts, event attributes, embedded HTML or web addresses, a message names them (editor data such as Inkscape's and animations give
  no message). Such a file gets a **\*** after its name in the tab (live, while you type) and in the file tree (checked in the
  background when a folder is shown: files up to 2 MB, at most 200 per drawing). **Edit > Clean SVG** replaces the text by the cleaned one as one step that undo takes back; it needs well-formed XML.
- **HTML files** have no view: they are source (View > Open in Browser shows them with their scripts).

Nothing in the page can run. The frame has no scripts (`sandbox`), the page gets a strict Content-Security-Policy (only what is
in the page itself), and what would load or lead somewhere is removed (`frontend/js/preview/page.js`). Style sheets, images and fonts beside the file
are read by Go (`internal/app/page.go`, only inside the opened folder or the folder of the file, only these file types, at most 5 MB each) and put
into the page; pictures from the web are never loaded, their description is shown instead.
Markdown is made by `marked` and cleaned by DOMPurify (`frontend/vendor/markdown/`, built by `npm run build-markdown`, see
THIRD-PARTY-NOTICES.md); the pure parts are `previewlib.js`, `markdown.js` and `svgprofile.js` (tested with `npm test`), the frame is `preview.js`.

## Browser and printing

Two entries of the menu View (also in the context menus of the editor and the tab, and **Open in Browser** in that of a file
in the file tree) show a file in the browser of the system:

- **View > Open in Browser** shows the saved file at its address on a small **web server**, like the one at a hoster. The
  folder in the file tree is the site (`http://localhost:8080/`, if that port is taken the next free one up to 8099; the message at
  the top says which). Every sub-folder is a site of its own: `shop/` is at `http://shop.localhost:8080/`, so links such as
  `/css/style.css` work as they will at the hoster, scripts run, and `fetch()` works (it does not from a `file://` page). A folder gets its
  `index.html`, nothing is listed. Text files of any kind are shown as plain text. A **Markdown** file is shown as a page (with its
  local images, safe HTML as in the view, black on white when printed). `?raw` at the end of the address gives the text. The
  browser shows the file on the disk: unsaved changes are not in it, and a change shows after a reload. Without an opened folder, or for a file
  outside of it, an HTML file is opened as a file of the system instead (no server).
- **View > Show as HTML** makes a page **for printing** and shows it in the browser, where you print it or save it as PDF. For a
  Markdown or SVG file it is the page as the view shows it, with unsaved changes. For any other
  file it is the text with the colors of the editor (the rules of Vim, if a color scheme of Vim is chosen) and line numbers; long
  lines wrap. On paper it is black on white; with a dark color scheme the syntax colors are left out too, a light scheme keeps them.
  The page is a copy: show it again after a change. The pages are in a temporary folder that is removed when MonacoFrame ends.

The server is in the folder `internal/web/` (standard library only, tested with `go test ./internal/web`), connected by `internal/app/webservice.go`. It listens on
`127.0.0.1` only, answers only to the names `localhost`, `127.0.0.1` and `*.localhost` (against DNS rebinding), reads files and
writes nothing; files and folders whose name starts with a dot (`.git`, `.env`) are never sent, and no link leads out of the folder.
It is started by the first use and ends with MonacoFrame. The pages for printing are made by `frontend/js/preview/export.js` and `preview.js`.

## Pictures

A file with the ending .png, .jpg, .jpeg, .jpe, .gif, .bmp, .ico, .webp, or .avif opens in a tab like any file (tree, Quick Open,
Open, command line, the session) but shows the picture instead of text: all of it in the window, never larger than it is;
a click shows its real size (the window scrolls) and a second click goes back. A checkerboard shows the transparent
parts. The status bar names the type, the size in pixels and the size of the file. A picture is not edited and cannot be
saved. (SVG is text: see above.) Go reads the bytes (`image.go`, at most 32 MB), `frontend/js/editor/imageview.js`
shows them; what the web view of the system cannot decode (a damaged file) gives a message and no tab.

## Manual

**Help > Manual** shows the manual in your browser, in the language of the program (German or English): the page is made like the view
of a Markdown file (so it has the colors of the chosen color scheme and can be printed) and shown by the local web server, as
**View > Show as HTML** does. The texts are `frontend/manual/manual.en.md` and `manual.de.md`; they are part of the program (`go:embed`),
so the manual works without a network. `tools/test-logic.mjs` checks that every link in the contents list has its heading and that
the German manual has the structure of the English one (headings, tables, code blocks). The page `docs/manual.html` of the website is the
English text again: change the Markdown first, then the page.

## Color theme

**File > Color Theme Light …** and **Color Theme Dark …** each open a list of the color schemes of that look, sorted by name (the
standard colors "MonacoFrame", the schemes of the user and the 34 of Vim together). Ctrl/Cmd+K, then Ctrl/Cmd+T opens the list of the look
that is shown now (the key is shown at its entry). Up/Down show the theme at once on the whole window, Enter keeps it, Esc (or a click
outside) brings back the old one. Typing searches ("desert"). A theme from the list of the other look changes the
appearance setting too ("like the system" stays when the system shows that look already). The same choice is on the
settings page (also sorted by name); the list is `frontend/js/ui/picker.js`, what a choice sets is `frontend/js/settings/themepick.js`.

## Own color schemes

**File > New Color Scheme from the Current One …** copies the color scheme that is shown (any of the 34, or the standard colors
"MonacoFrame") into a new file. It asks for a name first (the button stays off while the field is empty or a scheme of that name exists);
the name is shown in the lists and, with blanks as `-`, is the name of the file (`My Desert` -> `My-Desert.json`). Then the new scheme is
chosen and the file is opened in a tab to edit. When the file is saved the scheme is read again and
shown at once; a scheme that is not valid keeps its last good version and the message bar names the file and the mistake
(`vim/name.json: syntax.Comment: …`). The schemes of the user are in the list of Color Theme … and on the settings page, marked
"custom (vim)" or "custom (monaco)". Files that are made or changed outside of MonacoFrame are found when the list is opened.

The files are in the home folder of the user, like the ones of VS Code (`~/.vscode`): `~/.monacoframe/themes/vim/` and
`~/.monacoframe/themes/monaco/` (Windows: `C:\Users\<name>\.monacoframe\themes`). The folders are made with the first file. A new file
never replaces another one. Only normal `.json` files are read (a link is followed),
at most 50 of each kind and 64 KB of each file. The settings (`settings.json`, `session.json`, `recent.json`) stay where they are.

**`vim/`: the colors of a color scheme of Vim.** A copy of a built-in scheme looks like this (shortened):

    {
      "name": "desert custom",
      "type": "dark",
      "base": "desert",
      "colors": { "background": "#333333", "foreground": "#ffffff", "selection": "#...", "lineHighlight": "#...", "lineNumber": "#...", "cursor": "#..." },
      "window": { "bar": "#...", "line": "#...", "accent": "#...", "errorBg": "#...", "errorFg": "#..." },
      "syntax": { "Comment": "87ceeb", "Statement": "f0e68c b", "Constant": "ffa0a0", "Special": "ffdead" }
    }

- `base` is a built-in scheme. What the file leaves out is taken from it, so a file can be as short as
  `{ "base": "desert", "syntax": { "Comment": "ff0000 i" } }`. Without `base`, `type` ("light" or "dark") is needed.
- `colors`: the editor (`background`, `foreground`, `selection`, `lineHighlight`, `lineNumber`, `cursor`), as `#rrggbb` (`#rrggbbaa` is possible).
- `window`: the window around the editor. Left out, it follows `background` and `foreground`.
- `syntax`: a color for a group of Vim, `rrggbb` and then the letters `b` (bold), `i` (italic), `u` (underline). It colors the code with
  "Syntax colors like Vim" (the setting is on by default), and Monaco's own languages too:

| Group | Colors |
| --- | --- |
| `Normal` | text that nothing else colors |
| `Comment` | comments |
| `Constant` | strings, numbers, constants |
| `Special` | escapes in strings, regular expressions |
| `Statement` | keywords, tags, keys in JSON and YAML |
| `PreProc` | directives, annotations, meta |
| `Type` | types, attribute names |
| `Identifier` | variables, predefined names |
| `Underlined` | links |
| `Error` | invalid text |

**`monaco/`: what `monaco.editor.defineTheme` takes.** The copy of the standard colors is one:

    {
      "name": "MonacoFrame custom",
      "base": "vs-dark",
      "inherit": true,
      "rules": [{ "token": "comment", "foreground": "6a9955" }],
      "colors": { "editor.background": "#1e1e1e", "editor.foreground": "#d4d4d4" },
      "window": { "bar": "#252526", "line": "#3c3c3c", "accent": "#3794ff" }
    }

`base` is `vs`, `vs-dark`, `hc-black` or `hc-light` (it decides light or dark), `rules` color Monaco's tokens (`token`, `foreground` as
`rrggbb`, `background`, `fontStyle`: `bold italic underline strikethrough`), `colors` are the colors of the editor
(`editor.background`, `editor.selectionBackground`, `editorLineNumber.foreground` ...). Such a scheme colors with Monaco's own rules, not with
the ones of Vim, and brackets get Monaco's colors by depth. The names of the colors are in the documentation of Monaco and VS Code.

Behind it: `internal/themes` (reads the folder, makes a file; `go test`), `frontend/js/settings/schemeimport.js` (files <-> schemes, pure functions,
tested in `tools/test-logic.mjs`), `schemebuild.js` (colors and rules that this and `tools/build-schemes.mjs` share), `ownschemes.js` (loads
them while the program runs; `schemes.js` has the list `own` and asks it in `find`, `ids`, `nameOf`).

## Plugins

A plugin is a folder with a `plugin.json` that says what the plugin brings. The first one is **vim-colors**: the 34 color
schemes of Vim are no longer part of the program's code but a plugin that comes with it (`frontend/plugins/vim-colors/`). The second one is
**netbeans-earth** (`frontend/plugins/netbeans-earth/`): the "Earth" scheme of Apache NetBeans (light, white background, dark blue keywords, orange strings), made by
`node tools/build-netbeans-earth.mjs` from the VS Code theme in `tools/plugin-sources/netbeans-earth/` (Apache-2.0, see `THIRD-PARTY-NOTICES.md`).
A plugin can bring one scheme or many; a scheme may also say `"vimScheme": "default"`, the scheme of Vim whose links "Syntax colors like Vim" uses.
Most plugins give **data only** (color schemes): no code runs, MonacoFrame checks what it reads. A plugin that colors text (a **colorizer**) brings
a JavaScript module and more files; it runs in the window with the rights of the program, so installing one asks first (see below).
Later kinds of contributions (menus, commands) come with the plugins that need them.

The third plugin is **vim-syntax**, "Syntax colors like Vim": the syntax rules of Vim (6.6 MB, the engine of vim-semantic and the data) are
**not part of the program** (that is why the program is much smaller); the plugin is the folder `optional-plugins/vim-syntax/` of this repository. Install it
with Help > Plugins > Install from folder … and choose that folder. Without it the setting "Syntax colors like Vim" does nothing and the editor
keeps the colors of Monaco.

    frontend/plugins/<id>/            comes with the program (go:embed)
    plugins/<id>/                     in the repository only, not in the program: plugins to install (vim-syntax)
    ~/.monacoframe/plugins/<id>/      the plugins of the user; the same id replaces the bundled one (if it works)

    { "api": 1, "id": "vim-colors", "name": "Vim color schemes", "version": "1.0.0",
      "description": "...", "license": "Vim",
      "contributes": { "schemes": "schemes.json" } }

`api` is the version of this form (1), `id` is the name of the folder (lower case letters, digits, `-`), `contributes` lists the
files of the plugin that are used: `schemes` is a JSON file `{ "schemes": [ { "id", "name", "type", "ui", "editor" } ] }`
(the form is described in `frontend/js/settings/pluginparse.js`; the ones of vim-colors are examples). A scheme with a mistake is left out
with the reason, the others of the plugin are used. At most 30 plugins of each place, 200 schemes of a plugin, 2 MB for a file
(plugin.json 16 KB); only the files that `plugin.json` names are read, and a name is a plain `.json` file name, never a path.
The plugins are read when the program starts and again after every change below. **Help > Plugins …** lists them and
what is wrong with them (a problem also shows in the message bar at the start) and manages them:

- **Switch off / Switch on**, for every plugin. Plugins that come with the program cannot be deleted, so this is how they go.
  Which are off is kept in `plugins.json` next to the settings (`{ "disabled": ["vim-colors"] }`). A switched-off plugin is listed, but gives nothing.
- **Remove**, for plugins of the user: after a question their folder in `~/.monacoframe/plugins` is deleted (a bundled plugin that it replaced is back).
- **Install from folder …** and **Install from ZIP …**: a dialog chooses a folder or a `.zip` with a `plugin.json` (in the top, or in the one
  folder that is the top of the zip). Only `plugin.json` and the files it names are copied, each within the limits above (a plugin with a colorizer is copied whole, see below); the copy
  is read once more like at the start, and only then put in place, so a mistake leaves everything as it was. A plugin with the id of an installed
  one is replaced (an update). At most 30 plugins of the user.

A change works at once and in all windows (`plugins:changed`). A scheme that is gone (its plugin switched off or removed) is replaced by the
standard colors in the settings. Schemes of the user whose `base` is a scheme of a plugin that is switched off wait (no message) until it is on again; a base that no plugin has is still a mistake.

Without the plugin vim-colors only the standard colors "MonacoFrame" (and the own schemes of the user) are left; a setting
that names a scheme that is gone is reset to the standard colors.

**A plugin with a colorizer** has `"contributes": { "colorizer": "colorizer.js" }`: a JavaScript module (a plain `.js` file name) that
MonacoFrame loads with `import()` when the plugin is on, and that gives `start(monaco, host)` (the form is in `frontend/js/editor/vimcolor.js`).
All files of the plugin are copied (at most 2000 files, 40 MB, 8 MB for one file, 6 folders deep; names with letters, digits and `._- `,
no names that begin with a dot, no links), because the module loads more files (a Web Worker, data). Before that a question tells that
the plugin brings program code, which runs with the rights of the program; the answer is "Install" or "Cancel". The files are served to the
window as `/plugins/<id>/<path>` by `internal/plugins/files.go` from `~/.monacoframe/plugins` (`os.Root`: no way out of the folder, not by `..`, not by a link; only
`GET` and `HEAD`). Only the first colorizer that is on and in order is used. If its module does not load, Help > Plugins … says why.

Behind it: `internal/plugins/plugins.go` (finds and reads the folders), `install.go` (install, remove, switch off and on), `files.go` (the files of the plugins of the user for the window), `frontend/js/settings/pluginparse.js` (checks the data, pure
functions, tested in `tools/test-logic.mjs`), `plugins.js` (asks Go and hands the schemes to `schemes.js`), `vimcolor.js` (loads and uses the colorizer). `node tools/build-schemes.mjs`
makes `frontend/plugins/vim-colors/` from the themes in `tools/themes/`.

## Contrast

The colors of the schemes come from Vim, which does not care for our window (a chosen line in white letters on a white
accent color). So `frontend/js/ui/contrast.js` works out, from the colors of the scheme, the letters of a chosen line,
the letters of an error message, and how far a dimmed text (hints, paths, key names) may fade; each is at least
4.5:1, the WCAG limit for easy reading. `appearance.js` sets the results as `--accent-fg`, `--error-text` and `--dim`.
`node tools/test-logic.mjs` checks this for every scheme. The colors of the *editor* (code, line numbers, comments)
are left as Vim has them.

## Quick Open

Ctrl/Cmd+P opens a small window: type a few letters of a file name (or of its path, `js/set`) and the files of
the open folder appear, best match first. Up/Down choose, Enter opens, Esc closes. With an empty field the
files of the open tabs come first. Without an open folder Ctrl+P asks for one first. The list is read again
every time, so new files are found. `.git`, `node_modules` and the like are left out, as in the tree; links to
folders are not followed; at most 20000 files are searched (the window says so if there are more).
The search itself is `frontend/js/ui/fuzzy.js`, tested with `node tools/test-fuzzy.mjs`.

## Changed files

Every file has a fingerprint (SHA-256 of its bytes) from the moment it was read or saved. Before saving,
MonacoFrame compares it with the file on disk. If another program changed the file in the meantime, a dialog
asks: Overwrite, Save As, or Cancel. The check happens on saving only; open tabs are not reloaded by themselves.

## Settings

"Settings" in the File menu (or Ctrl/Cmd+,) opens the settings page, like in VS Code: it covers the editor and has a
tab of its own (close it with Esc, Ctrl/Cmd+W, the × of the tab, or by clicking a file tab). At the top is a search
box; at the left the categories (General, Editor); each setting has a title, an explanation and its control. A
setting that differs from the default has a bar at its left edge and a "Reset" link; "Reset all" restores all defaults.
Changes work at once and are kept in `settings.json` next to `session.json`: appearance (like the system, light,
dark), a color scheme for each of light and dark, language (automatic, German, English), font size, font (a list of known fonts, the font of the system or an own name, for the editor, the hex view and the print page), line height (in percent of the font size, 100 to 250, default 150), tab width, indent with spaces, detect indentation, word wrap,
minimap, scroll bar (it can be hidden), show whitespace, which windows come back at the start (all, the one used last, none). The 34 color schemes of Vim are there to choose from ("MonacoFrame" is the standard); they make the editor, the tabs, the side bar and the dialogs look like Vim's schemes, see `THIRD-PARTY-NOTICES.md` (made by `node tools/build-schemes.mjs` from the themes in `tools/themes/`). A wrong or missing value is replaced by the default, so the file can be edited by hand.
The language applies to MonacoFrame; the built-in menus and the find box of Monaco stay English.

## Syntax colors like Vim (experiment)

With a color scheme of Vim chosen, the code is colored with the syntax rules of Vim itself, so it looks as it does in gVim
(Vim does not have to be installed). This is the engine of [vim-semantic](https://github.com/r11s/vim-semantic): it gives
every piece of text the group Vim would give it (Comment, Constant, Statement ...), and Monaco shows these as "semantic
tokens" in the colors of the scheme. It works for the 87 languages and formats that vim-semantic knows; the file type
is detected as in Vim (by its name and content, so a file that is not saved yet has no Vim colors). Any other file keeps the
colors of Monaco, which also happens when the setting "Syntax colors like Vim" (Editor) is off.
This is the plugin **vim-syntax** (`optional-plugins/vim-syntax/`, 6.6 MB; not part of the program, see Plugins; `colorizer.js` is its module). The engine is in `tools/vim/` and the data (6 MB) in `optional-plugins/vim-syntax/`; `node tools/build-vim.mjs` makes `vim.js` and
`worker.js` from the engine (with the folder of a newer vim-semantic as argument it takes engine and data from there
first). A file type is loaded when it is first needed. Vim's rules read a text from the top (what a line is depends on the lines before it), so only the
part up to the end of the screen plus three pages is colored, and it grows as you scroll down. The engine runs in a Web
Worker (`optional-plugins/vim-syntax/worker.js`), so typing is not held up; where there is none, the page does the work itself.
Limits: after a change only the lines it reaches are colored again (a few more above it), so typing in a large file stays
fast (about 15 ms at most for 13000 lines of C, in the worker); texts of more than 100000 lines keep Monaco's colors, brackets are not colored by depth while the Vim coloring is on, and backgrounds (of Todo and Error, for example) are not shown.


## Icon

The icon is in `icon/monacoframe.png` (macOS Dock, compiled in by `icon/embed.go`, used in `cmd/monacoframe/icon_darwin.go`) and `icon/monacoframe.ico`
(Windows). Windows takes the icon of the `.exe` from `cmd/monacoframe/rsrc_windows_amd64.syso`, which `go build` picks up by
itself. To make it again after changing the icon: `python3 tools/make_syso.py icon/monacoframe.ico
cmd/monacoframe/rsrc_windows_amd64.syso` (or `windres`, see `icon/monacoframe.rc`).

## Limits

Only UTF-8 files up to 20 MB. A file with mixed line endings gets one kind (Monaco's choice)
when saved.

MonacoFrame is MIT licensed (`LICENSE`), except the color schemes of Vim (`frontend/plugins/vim-colors/`, `tools/themes/`), NetBeans Earth (`frontend/plugins/netbeans-earth/`, Apache-2.0) and the Vim coloring
(`optional-plugins/vim-syntax/`, `tools/vim/`): they come from Vim and are under the Vim license (`licenses/Vim-license.txt`). Monaco is MIT licensed, see `frontend/vendor/monaco/LICENSE.txt`.
All third-party components and their licenses are listed in `THIRD-PARTY-NOTICES.md` (texts in `licenses/`).
