# Third-party notices

MonacoFrame itself is MIT licensed (see `LICENSE`). It contains or links the following
components. Their license texts are in the folder `licenses/`; whoever passes on a
MonacoFrame program (the `.exe` or any other build) should pass these files on with it.

## Compiled into the program (Go)

| Component | Version | License | Text |
| --- | --- | --- | --- |
| [Wails v3](https://github.com/wailsapp/wails) | 3.1.0 | MIT | `licenses/wails-MIT.txt` |
| [coder/websocket](https://github.com/coder/websocket) | 1.8.14 | ISC | `licenses/coder-websocket-ISC.txt` |
| [ebitengine/purego](https://github.com/ebitengine/purego) | 0.11.1 | Apache-2.0 | `licenses/purego-Apache-2.0.txt` |
| [go-ole/go-ole](https://github.com/go-ole/go-ole) (Windows) | 1.3.0 | MIT | `licenses/go-ole-MIT.txt` |
| [godbus/dbus](https://github.com/godbus/dbus) (Linux) | 5.2.2 | BSD-2-Clause | `licenses/godbus-dbus-BSD-2-Clause.txt` |
| [golang.org/x/sys](https://pkg.go.dev/golang.org/x/sys), [x/term](https://pkg.go.dev/golang.org/x/term) | 0.48.0, 0.46.0 | BSD-3-Clause | `licenses/golang-x-sys-and-term-BSD-3-Clause.txt` |

The Go standard library (BSD-3-Clause, The Go Authors) is part of every Go program.
`go.sum` also lists test-only modules of these components (testify, go-spew, go-difflib,
yaml.v3); they are not part of the program.

## In the editor bundle (`frontend/vendor/monaco/`)

| Component | Version | License | Text |
| --- | --- | --- | --- |
| [Monaco Editor](https://github.com/microsoft/monaco-editor) | 0.58.0 | MIT | `frontend/vendor/monaco/LICENSE.txt` |
| Notices of the parts of Monaco (language definitions, `marked`, and others) | | various | `frontend/vendor/monaco/ThirdPartyNotices.txt` |
| [marked](https://github.com/markedjs/marked) | 14.0.0 | MIT | `licenses/marked-MIT.txt` |
| [DOMPurify](https://github.com/cure53/DOMPurify) | 3.4.17 | MPL-2.0 or Apache-2.0 (our choice: Apache-2.0) | `licenses/dompurify-MPL-2.0-or-Apache-2.0.txt` |
| [@vscode/diff](https://github.com/microsoft/vscode) | 0.0.2 | MIT | `licenses/vscode-diff-MIT.txt` |
| [Codicons](https://github.com/microsoft/vscode-codicons) (`codicon.ttf`, the icon font) | | CC-BY-4.0 | see below |

Codicons: © Microsoft Corporation, licensed under the Creative Commons Attribution 4.0
International License, <https://creativecommons.org/licenses/by/4.0/>. Source:
<https://github.com/microsoft/vscode-codicons>. The font is used unchanged.

## Program icon

The program icon (`icon/`, and `rsrc_windows_amd64.syso` which is built from it) is the author's own work: the
idea and the prompt are his, the picture was generated with Microsoft Copilot (microsoft.ai), and the icon files
were made from it. Microsoft does not claim ownership of images created with Copilot; the use follows the terms
of that service. No other license is stated for it, so the license of the repository (`LICENSE`) applies.

## Only needed to build, not part of the program

esbuild (MIT) bundles Monaco (`npm run build-monaco`). Nothing of it is in the result.
