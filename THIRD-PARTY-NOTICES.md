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

## In the preview (`frontend/vendor/markdown/`)

| Component | Version | License | Text |
| --- | --- | --- | --- |
| [marked](https://github.com/markedjs/marked) (Markdown to HTML, bundled by `tools/build-markdown.mjs`; also in `web/assets/md.js`) | 14.0.0 | MIT | `licenses/marked-MIT.txt` |
| [DOMPurify](https://github.com/cure53/DOMPurify) (cleans the HTML in a Markdown text; same bundles) | 3.4.17 | MPL-2.0 or Apache-2.0 (our choice: Apache-2.0) | `licenses/dompurify-MPL-2.0-or-Apache-2.0.txt` |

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

## NetBeans Earth (the plugin `frontend/plugins/netbeans-earth/`)

The color scheme "NetBeans Earth" is a port of the "Earth" fonts and colors profile of [Apache NetBeans](https://netbeans.apache.org/)
(developed at The Apache Software Foundation, donated by Oracle). The port is the author's own
[VS Code theme](https://github.com/r11s/netbeans-earth-theme) (a copy is in `tools/plugin-sources/netbeans-earth/`);
`tools/build-netbeans-earth.mjs` turns it into the plugin. The syntax colors are those of the profile, the colors of the window
were measured from a NetBeans 32 screenshot, the rest is derived. It is **not** affiliated with or endorsed by the Apache Software
Foundation; Apache, Apache NetBeans and NetBeans are trademarks of the Apache Software Foundation.

License: **Apache License 2.0** (`licenses/NetBeans-Earth-Apache-2.0.txt`; the plugin folder has `LICENSE` and `NOTICE`). The rest of
MonacoFrame is MIT.

## Color schemes (the plugin `frontend/plugins/vim-colors/`)

The color schemes in the settings (blue, desert, elflord, habamax, morning and so on, 34 in all) are the color
schemes of [Vim](https://github.com/vim/vim) 9.2 (`colors/*.vim`, repository [vim/colorschemes](https://github.com/vim/colorschemes)).
They came here through the themes of [vim-semantic](https://github.com/r11s/vim-semantic) (the author's own project),
which turned them into VS Code themes (a copy is in `tools/themes/`). `tools/build-schemes.mjs` turns those into the plugin `frontend/plugins/vim-colors/` (`schemes.json`).
So the colors were **changed**: the colors of Vim's highlight groups (Comment, Constant, Statement ...) are given to
the tokens of Monaco, and the colors of the tabs, the side bar and the dialogs are derived from them. The result looks
like Vim, but it is not identical to Vim's own coloring.

`frontend/plugins/vim-colors/schemes.json` is under the Vim license (`licenses/Vim-license.txt`, unmodified); the rest of MonacoFrame
is MIT. Contact (section II 2a of the Vim license): <https://github.com/r11s/monacoframe/issues>

Author and license of each scheme, as the header of its Vim file says:

| Scheme | Author | License according to the file |
| --- | --- | --- |
| blue | Steven Vertigan | same as Vim |
| catppuccin | The Catppuccin Community (maintained by Mao-Yining) | not named in the file |
| darkblue | Bohdan Vlasyuk | same as Vim |
| default | The Vim Project (formerly Bram Moolenaar) | not named in the file |
| delek | David Schweikert | same as Vim |
| desert | Hans Fugal | same as Vim |
| elflord | Ron Aaron | same as Vim |
| evening | Bram Moolenaar (maintained by Steven Vertigan) | same as Vim |
| habamax | Maxim Kim | same as Vim |
| industry | Shian Lee | same as Vim |
| koehler | Ron Aaron | same as Vim |
| lunaperche | Maxim Kim | not named in the file |
| morning | Bram Moolenaar | same as Vim |
| murphy | Ron Aaron | same as Vim |
| novum | Charan Mandati | Vim license |
| pablo | Ron Aaron | same as Vim |
| peachpuff | David Nečas (Yeti) | same as Vim |
| quiet | Maxence Weynans | Vim license |
| retrobox | Maxim Kim, taken from gruvbox8 (Lifepillar); gruvbox by morhetz | not named in the file |
| ron | Ron Aaron | same as Vim |
| shine | Yasuhiro Matsumoto | same as Vim |
| slate | Ralph Amissah | same as Vim |
| sorbet | Maxence Weynans | Vim license |
| torte | Thorsten Maerz | same as Vim |
| unokai | k-37, similar to Monokai by Wimer Hazenberg | not named in the file |
| wildcharm | Maxim Kim | same as Vim |
| zaibatsu | Romain Lafourcade | same as Vim |
| zellner | Ron Aaron | same as Vim |

Where "not named in the file" stands, the header names no license. The headers are quoted in full in `LIZENZEN.md` of vim-semantic.

## Syntax colors like Vim (the plugin `optional-plugins/vim-syntax/`, not part of the program)

The setting "Syntax colors like Vim" (an experiment) colors the code with the syntax rules of Vim, as gVim shows it.
All of it comes from [vim-semantic](https://github.com/r11s/vim-semantic) (the author's own project), made into this
folder by `tools/build-vim.mjs`. The plugin folder has the licenses with it (`LICENSE`, `licenses/`):

- `vim.js` and `worker.js`: the engine (`faerben.js`) and the detection of the file type (`erkennen.js`, `dateitypen.json`) of
  vim-semantic, bundled and minified (`worker.js` is the same engine as a Web Worker). The detection is derived from `filetype.vim` of Vim.
- `tools/vim/`: the engine as it is bundled (`faerben.js`, `kolorierer.js`, `erkennen.js`, `dateitypen.json`, `scheme.json`), copied from
  vim-semantic, so that `tools/build-vim.mjs` needs no other folder.
- `syntax/*.json`: the rules of the syntax files of Vim 9.2 (`syntax/*.vim`), run through Vim and written down as data.
- `schemata/*.json`: where a color scheme of Vim gives a group another color.

This is Vim's work, **changed** (turned into data and into a program in another language), and it is under the Vim
license (`licenses/Vim-license.txt`, unmodified). Contact (section II 2a): <https://github.com/r11s/monacoframe/issues>.

Some of the syntax files of Vim have a license of their own, which then applies to the data made from them. Their texts
are in `licenses/`:

| Rules for | Origin | License | Text |
| --- | --- | --- | --- |
| go | Go, and [vim-go](https://github.com/fatih/vim-go) | BSD-3-Clause | `licenses/Go-BSD-3-Clause.txt`, `licenses/vim-go-BSD-3-Clause.txt` |
| swift | [swift](https://github.com/swiftlang/swift) | Apache-2.0 (with Runtime Library Exception) | `licenses/swift-Apache-2.0.txt` |
| nix | [vim-nix](https://github.com/LnL7/vim-nix) | MIT | `licenses/vim-nix-MIT.txt` |
| nu | [nushell-syntax-vim](https://github.com/elkasztano/nushell-syntax-vim) | MIT | `licenses/nushell-syntax-vim-MIT.txt` |
| elm | [elm-vim](https://github.com/ElmCast/elm-vim) | BSD-3-Clause | `licenses/elm-vim-BSD-3-Clause.txt` |
| rust | [rust.vim](https://github.com/rust-lang/rust.vim) | MIT or Apache-2.0 | `licenses/rust.vim-MIT.txt`, `licenses/rust.vim-Apache-2.0.txt` |
| json | Vim | MIT | in `licenses/vim-semantic-LIZENZEN.md` |
| jsonc | Vim | MIT (named in the file only) | |
| dockerfile | Vim | BSD (named in the file only) | |

The headers of all the Vim files that were used, with author and license as they are in the files, are in
`licenses/vim-semantic-LIZENZEN.md` (from vim-semantic; in German). It also says that it was not checked whether the
original repositories of further files have licenses of their own that the files do not name.

## Program icon

The program icon (`icon/`, and `cmd/monacoframe/rsrc_windows_amd64.syso` which is built from it) is the author's own work: the
idea and the prompt are his, the picture was generated with Microsoft Copilot (microsoft.ai), and the icon files
were made from it. Microsoft does not claim ownership of images created with Copilot; the use follows the terms
of that service. No other license is stated for it, so the license of the repository (`LICENSE`) applies.

## Only needed to build, not part of the program

esbuild (MIT) bundles Monaco (`npm run build-monaco`). Nothing of it is in the result.

`tools/build-schemes.mjs` and `tools/build-vim.mjs` make the color schemes (from `tools/themes/`) and the Vim coloring (from `tools/vim/`) (see above); they are run by hand and the results are in the repository. Both can take the folder of a newer vim-semantic as input (see the first lines of each).
