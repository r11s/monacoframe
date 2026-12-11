# MonacoFrame

A simple editor in its own window: the editor of VS Code (Monaco) in a
[Wails](https://wails.io) program. No plugins, no surprises. Windows, Linux, macOS.

Status: step 3. Open, edit and save text files, several at a time in tabs, with a file tree.

## Build

You need Go (1.26 or newer) and, on Linux, the Wails dependencies (GTK 3 and WebKitGTK).

    go mod tidy        # once: downloads Wails and writes go.sum
    go test ./...      # tests of the model
    ./build-unix.sh    # Linux, macOS  (Windows: .\build-windows.ps1)

The editor (Monaco) is already in `frontend/vendor/monaco/`, so the build needs no npm.
To update Monaco or change what is in it: `npm install` and `npm run build-monaco`.

## Structure (MVC)

| Part | Files |
| --- | --- |
| Model: reads and writes text files | `model.go`, `model_test.go` |
| Controller: dialogs and calls from the window | `controller.go`, `frontend/js/app.js` |
| View: the page with Monaco | `frontend/index.html`, `style.css`, `js/view.js` |

`main.go` only connects the parts. `frontend/js/backend.js` is the only file that knows Wails.

## Keys

Ctrl/Cmd+N new, +O open, +S save, +Shift+S save as, +W close tab,
Ctrl+Tab / Ctrl+Shift+Tab (or Ctrl+PageDown / PageUp) next and previous tab,
Ctrl/Cmd+B show or hide the side bar.

File tree: "Open Folder" (or a folder on the command line, `monacoframe C:\work\project`). Click opens a
file in a tab; in the tree the arrow keys, Enter and Space work. `.git`, `node_modules`, `.svn`, `.hg` are
not shown. The tree reads folders again when the window gets the focus and with the reload button. Everything else is Monaco: Ctrl+F find,
Ctrl+H replace, Alt+click or Ctrl+Alt+Up/Down more cursors, Ctrl+Z undo, and so on.

## Limits

Only UTF-8 files up to 20 MB. A file with mixed line endings gets one kind (Monaco's choice)
when saved. No settings, no memory of the window size, the folder or the open tabs. The tree cannot create, rename or delete.

Monaco is MIT licensed, see `frontend/vendor/monaco/LICENSE.txt`.
