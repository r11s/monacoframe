// build-schemes.mjs: makes the plugin frontend/plugins/vim-colors (plugin.json and schemes.json), the
// color schemes of Vim for MonacoFrame, out of the themes of vim-semantic (https://github.com/r11s/vim-semantic). Those are the color
// schemes of Vim 9.2 as VS Code themes.
//
//   node tools/build-schemes.mjs                      from the themes in tools/themes/
//   node tools/build-schemes.mjs <folder with the vim-semantic themes>   from newer ones
//
// tools/themes/ has a copy of the themes. The result is part of the repository, so the program
// needs neither this nor vim-semantic. The plugin is loaded by the program like any other plugin
// (plugins.go, frontend/js/plugins.js); the form of schemes.json is checked by frontend/js/pluginparse.js.
// For each scheme the file has
//   ui      the colors of the window around the editor (tabs, side bar, dialogs): the
//           variables of style.css
//   editor  what Monaco needs: the colors of the editor, a color for every kind of token
//           that Monaco's languages know (the groups of Vim: Comment, Constant ...), and the
//           colors of the groups of Vim themselves (for vimcolor.js)
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { opaque, contrast, rulesOf, bracketColors, windowColors } from "../frontend/js/schemebuild.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const from = process.argv[2] || path.join(here, "themes");
const out = path.join(here, "..", "frontend", "plugins", "vim-colors");

// Which of the colors of the themes Monaco uses. Anything else is for VS Code.
const colorPrefixes = [
  "editor.", "editorCursor.", "editorLineNumber.", "editorWhitespace.", "editorIndentGuide.", "editorRuler.",
  "editorBracketMatch.", "editorGutter.", "editorWidget.", "editorHoverWidget.", "editorSuggestWidget.",
  "editorOverviewRuler.", "editorError.", "editorWarning.", "editorInfo.", "editorLink.", "scrollbar.",
  "scrollbarSlider.", "minimap.", "minimapSlider.", "input.", "inputOption.", "list.", "focusBorder", "foreground",
  "widget.", "dropdown.", "badge.",
];

const files = (await readdir(from)).filter(name => name.endsWith("-color-theme.json")).sort();
const themes = [];
for (const file of files) themes.push(JSON.parse(await readFile(path.join(from, file), "utf8")));
const count = {};
for (const theme of themes) count[theme.vimScheme] = (count[theme.vimScheme] || 0) + 1;

const schemes = [];
const notes = [];
for (const theme of themes) {
  const { colors, semanticTokenColors: groups } = theme;
  const type = theme.type;
  const id = count[theme.vimScheme] > 1 ? `${theme.vimScheme}-${type}` : theme.vimScheme;
  const bg = opaque(colors["editor.background"]);
  const fg = opaque(colors["editor.foreground"]);

  // The window around the editor.
  const ui = windowColors(colors, bg, fg);
  const errorFg = opaque(colors.errorForeground || "#ff0000");
  if (contrast(fg, bg) < 4.5) notes.push(`${id}: text contrast ${contrast(fg, bg).toFixed(1)}`);

  // Monaco: colors and token rules.
  const editorColors = {};
  for (const [key, value] of Object.entries(colors)) {
    if (colorPrefixes.some(prefix => key === prefix || key.startsWith(prefix))) editorColors[key] = value;
  }
  // The colors of the groups of Vim, for the coloring with Vim's own rules (vimcolor.js): the
  // group without "vim_", "rrggbb" and then b (bold), i (italic), u (underline).
  const semantic = {};
  for (const [name, style] of Object.entries(groups)) {
    if (!name.startsWith("vim_") || !style.foreground) continue;
    const flags = [style.bold && "b", style.italic && "i", style.underline && "u"].filter(Boolean).join("");
    semantic[name.slice(4)] = opaque(style.foreground).slice(1) + (flags ? " " + flags : "");
  }
  semantic.Normal ??= fg.slice(1);

  // Vim does not color brackets by depth: all the color of the text, a lone one as an error.
  bracketColors(editorColors, fg, errorFg);
  const rules = rulesOf(semantic, errorFg);

  schemes.push({ id, name: theme.vimScheme, type, ui, editor: { colors: editorColors, rules, semantic } });
}
schemes.sort((a, b) => a.name.localeCompare(b.name) || a.type.localeCompare(b.type));

const manifest = {
  api: 1,
  id: "vim-colors",
  name: "Vim color schemes",
  version: "1.0.0",
  description: `${schemes.length} color schemes of Vim, for the editor and the window around it, and for "Syntax colors like Vim".`,
  license: "Vim",
  contributes: { schemes: "schemes.json" },
};
const body = schemes.map(scheme => "    " + JSON.stringify(scheme)).join(",\n");
await mkdir(out, { recursive: true });
await writeFile(path.join(out, "plugin.json"), JSON.stringify(manifest, null, 2) + "\n");
await writeFile(path.join(out, "schemes.json"), `{\n  "schemes": [\n${body}\n  ]\n}\n`);
console.log(`${schemes.length} schemes (${schemes.filter(s => s.type === "light").length} light, ${schemes.filter(s => s.type === "dark").length} dark) -> ${path.relative(process.cwd(), out)}`);
for (const note of notes) console.log("note:", note);
