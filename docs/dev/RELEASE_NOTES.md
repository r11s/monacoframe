## MonacoFrame 0.2.1

A simple desktop editor: the editor of VS Code (Monaco) in its own window, built with Go and Wails.
Windows, Linux and macOS.

0.2.1 has the same program as 0.2.0. What changed is the Windows install (see "Install" below): double-click `install-windows.cmd`,
`q` cancels the installer's first question, and there are instructions for the packages (unblock the ZIP before unpacking, checksums).

### New

- **Several windows.** Each window has its own folder, tabs and session.
- **Plugins.** Color schemes and Vim syntax coloring are plugins now. Help > Plugins installs one from a folder, switches one off or removes it.
  Two come with the program: the Vim color schemes and NetBeans Earth.
- **Vim syntax coloring** is a plugin of its own (`optional-plugins/vim-syntax`). It makes the program about 6 MB smaller; install it from the
  folder `optional-plugins/vim-syntax` of the package (Help > Plugins > install from a folder).
- **Source or view for Markdown and SVG.** A tab shows either the source or the rendered view; Ctrl+Shift+V, View > Show Source / Show Rendered View
  or the button in the status bar switch. A file that you open starts in the view; the choice is kept with the session.
- **Front matter** (Hugo, Jekyll: YAML, TOML or JSON at the top of a Markdown file) is shown as a folded box.
- **SVG is text now.** It opens in the editor, with the same switch. A file with scripts, event attributes, embedded HTML or web addresses
  gets a message and a `*` after its name in the tab and in the file tree. **Edit > Clean SVG** removes them (and editor data such as Inkscape's) in one step.
  Nothing in an SVG is ever run or loaded in the view.
- **Format Document** for JSON.
- Scripts that test and build: `test-and-build.ps1` and `test-and-build.sh`.

### Changed

- **HTML files have no preview any more.** They open as source; View > Open in Browser shows them. The split view, its sash and the scroll
  coupling are gone: the view takes the place of the editor.
- **Pictures from the web are never loaded** in the Markdown view; their description is shown instead. Pictures beside the file still show.

### Install

Download the package for your system, unpack it and run the install script in it (it asks what it needs to know and needs no administrator rights):

| System | Package | Install |
| --- | --- | --- |
| Windows | `MonacoFrame-0.2.1-windows-amd64.zip` | double-click `install-windows.cmd` (or `.\install-windows.ps1` in PowerShell, or just run `monacoframe.exe`) |
| Linux | `MonacoFrame-0.2.1-linux-amd64.tar.gz` | `sh install-linux.sh` (Ubuntu 24.04 or newer: needs GTK 4 and WebKitGTK 6.0) |
| macOS 13 or newer, Apple silicon | `MonacoFrame-0.2.1-macos-arm64.zip` | `sh install-macos.sh` |

`SHA256SUMS.txt` has the checksums of the packages. The program is not signed, so the system may warn about it once.

**Windows:** unblock the ZIP *before* you unpack it (right-click the ZIP > Properties > tick "Unblock"), because Windows marks every file
from the internet and a file unpacked from a marked ZIP is marked too. Then SmartScreen stops the program and PowerShell refuses the install
script. In PowerShell: `Unblock-File .\MonacoFrame-0.2.1-windows-amd64.zip`. Unpack it and double-click `install-windows.cmd` (or run `.\install-windows.ps1` in PowerShell).
If SmartScreen still warns: "More info" > "Run anyway". If you unpacked first, run in the unpacked folder (one command per line):

    Get-ChildItem -Recurse | Unblock-File
    powershell -ExecutionPolicy Bypass -File .\install-windows.ps1

**macOS:** after the download macOS may say that the program is damaged or from an unknown developer. Remove the block once:

    xattr -dr com.apple.quarantine monacoframe.app

then install as above.

### Licenses

MIT, except the Vim color schemes and Vim coloring (Vim license) and NetBeans Earth (Apache-2.0). See `LICENSE`, `THIRD-PARTY-NOTICES.md` and the folder `licenses/`.
