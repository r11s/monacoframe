# Syntax colors like Vim (plugin for MonacoFrame)

Colors code with the syntax rules of Vim 9.2, as gVim shows it (an experiment). It works with the color schemes of Vim
(plugin `vim-colors`) and for the 87 languages and formats that [vim-semantic](https://github.com/r11s/vim-semantic)
knows. The file type is detected as in Vim.

This plugin is not part of the MonacoFrame program (it is 6.6 MB). Install it in MonacoFrame with
**Help > Plugins > Install from folder …** and choose this folder (`optional-plugins/vim-syntax`), or make a ZIP of the folder
and use **Install from ZIP …**. MonacoFrame asks first, because the plugin brings program code.

Files:

- `plugin.json`: the description of the plugin (`contributes.colorizer`).
- `colorizer.js`: the module that MonacoFrame loads (`frontend/js/editor/vimcolor.js` shows what it must offer).
- `vim.js`, `worker.js`: the engine of vim-semantic and the coloring (made by `tools/build-vim.mjs`); `worker.js` is the same as a Web Worker.
- `syntax/*.json`: the rules of the syntax files of Vim, as data. `schemata/*.json`: where a color scheme gives a group another color.
- `LICENSE`, `licenses/`: the Vim license and the licenses of the syntax files that have one of their own.

License: Vim license (see `LICENSE`); the rules of some languages have their own, see `licenses/` and
`THIRD-PARTY-NOTICES.md` of MonacoFrame.
