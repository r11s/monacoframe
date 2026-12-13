// build-schemes.mjs: makes frontend/js/schemes.js, the color schemes of MonacoFrame, out of
// the themes of vim-semantic (https://github.com/r11s/vim-semantic). Those are the color
// schemes of Vim 9.2 as VS Code themes.
//
//   node tools/build-schemes.mjs                      from the themes in tools/themes/
//   node tools/build-schemes.mjs <folder with the vim-semantic themes>   from newer ones
//
// tools/themes/ has a copy of the themes. The result is part of the repository, so the program
// needs neither this nor vim-semantic.
// For each scheme the file has
//   ui      the colors of the window around the editor (tabs, side bar, dialogs): the
//           variables of style.css
//   editor  what Monaco needs: the colors of the editor, a color for every kind of token
//           that Monaco's languages know (the groups of Vim: Comment, Constant ...), and the
//           colors of the groups of Vim themselves (for vimcolor.js)
import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const from = process.argv[2] || path.join(here, "themes");
const out = path.join(here, "..", "frontend", "js", "schemes.js");

// --- Colors ---
const rgb = hex => {
  const h = hex.replace("#", "");
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
};
const hex = ([r, g, b]) => "#" + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
const opaque = color => "#" + color.replace("#", "").slice(0, 6).toLowerCase(); // without alpha
const mix = (a, b, amount) => { // amount of b
  const x = rgb(a), y = rgb(b);
  return hex(x.map((v, i) => v + (y[i] - v) * amount));
};
const luminance = color => {
  const [r, g, b] = rgb(color).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// --- What Monaco calls its tokens -> the group of Vim whose color it gets ---
// Monaco matches a token by its name up to the dots: "string.escape.js" is first
// looked up as "string.escape.js", then "string.escape", then "string".
const tokens = {
  "": "Normal",
  comment: "Comment",
  string: "Constant",
  "string.escape": "Special",
  "string.key": "Statement",       // keys in JSON and YAML (Vim: Label)
  "string.link": "Underlined",
  "string.invalid": "Error",
  regexp: "Special",
  number: "Constant",
  constant: "Constant",
  keyword: "Statement",
  "keyword.directive": "PreProc",
  type: "Type",
  identifier: "Normal",
  variable: "Identifier",
  predefined: "Identifier",
  tag: "Statement",
  "attribute.name": "Type",
  "attribute.value": "Constant",
  metatag: "PreProc",
  meta: "PreProc",
  annotation: "PreProc",
  delimiter: "Normal",
  "delimiter.html": "Identifier",  // the < > of tags (Vim: htmlTag)
  "delimiter.xml": "Identifier",
  operator: "Normal",
  "operator.sql": "Statement",
  invalid: "Error",
};
const fontStyles = { emphasis: "italic", strong: "bold" };

// Which of the colors of the themes Monaco uses. Anything else is for VS Code.
const colorPrefixes = [
  "editor.", "editorCursor.", "editorLineNumber.", "editorWhitespace.", "editorIndentGuide.", "editorRuler.",
  "editorBracketMatch.", "editorGutter.", "editorWidget.", "editorHoverWidget.", "editorSuggestWidget.",
  "editorOverviewRuler.", "editorError.", "editorWarning.", "editorInfo.", "editorLink.", "scrollbar.",
  "scrollbarSlider.", "minimap.", "minimapSlider.", "input.", "inputOption.", "list.", "focusBorder", "foreground",
  "widget.", "dropdown.", "badge.",
];

const first = (colors, keys, test = () => true) => keys.map(key => colors[key]).filter(Boolean).map(opaque).find(test);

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
  let bar = first(colors, ["editorGroupHeader.tabsBackground", "tab.inactiveBackground", "sideBar.background"]) || mix(bg, fg, 0.08);
  if (bar === bg) bar = mix(bg, fg, 0.08);
  let line = first(colors, ["tab.border", "sideBar.border", "widget.border", "editorGroup.border"]) || mix(bg, fg, 0.25);
  if (contrast(line, bg) < 1.2) line = mix(bg, fg, 0.25);
  const accent = first(colors, ["tab.activeBorderTop", "focusBorder", "editorCursor.foreground", "editor.foreground"],
    color => contrast(color, bg) >= 2.5) || fg;
  const errorFg = opaque(colors.errorForeground || "#ff0000");
  const errorBg = mix(bg, errorFg, 0.25);
  const ui = { bg, fg, bar, line, accent, errorBg, errorFg: contrast(errorFg, errorBg) >= 3 ? errorFg : fg };
  if (contrast(fg, bg) < 4.5) notes.push(`${id}: text contrast ${contrast(fg, bg).toFixed(1)}`);

  // Monaco: colors and token rules.
  const editorColors = {};
  for (const [key, value] of Object.entries(colors)) {
    if (colorPrefixes.some(prefix => key === prefix || key.startsWith(prefix))) editorColors[key] = value;
  }
  const rules = [];
  const rule = (token, group, extra = {}) => {
    // Normal is the text color of the editor; some schemes do not name it.
    const style = group === "Normal" && !groups.vim_Normal ? { foreground: fg } : groups["vim_" + group];
    if (!style) return;
    const r = { token };
    r.foreground = opaque(group === "Error" ? errorFg : style.foreground).slice(1);
    const fontStyle = [style.bold && "bold", style.italic && "italic", style.underline && "underline"].filter(Boolean).join(" ");
    if (fontStyle) r.fontStyle = fontStyle;
    Object.assign(r, extra);
    rules.push(r);
  };
  for (const [token, group] of Object.entries(tokens)) rule(token, group);
  // Vim does not color brackets by depth: all the color of the text, a lone one as an error.
  for (let i = 1; i <= 6; i++) editorColors[`editorBracketHighlight.foreground${i}`] = fg;
  editorColors["editorBracketHighlight.unexpectedBracket.foreground"] = errorFg;
  for (const [token, fontStyle] of Object.entries(fontStyles)) rules.push({ token, fontStyle });

  // The colors of the groups of Vim, for the coloring with Vim's own rules (vimcolor.js): the
  // group without "vim_", "rrggbb" and then b (bold), i (italic), u (underline).
  const semantic = {};
  for (const [name, style] of Object.entries(groups)) {
    if (!name.startsWith("vim_") || !style.foreground) continue;
    const flags = [style.bold && "b", style.italic && "i", style.underline && "u"].filter(Boolean).join("");
    semantic[name.slice(4)] = opaque(style.foreground).slice(1) + (flags ? " " + flags : "");
  }
  semantic.Normal ??= fg.slice(1);

  schemes.push({ id, name: theme.vimScheme, type, ui, editor: { colors: editorColors, rules, semantic } });
}
schemes.sort((a, b) => a.name.localeCompare(b.name) || a.type.localeCompare(b.type));

const header = `// schemes.js: the color schemes. GENERATED by tools/build-schemes.mjs from the color schemes
// of Vim (through the themes of vim-semantic): do not edit by hand. The license of the colors
// is in THIRD-PARTY-NOTICES.md.
//
// ui      the colors of the window around the editor: the variables of style.css (app.js sets them)
// editor  for Monaco: monaco.editor.defineTheme (view.js). semantic: the colors of Vim's groups

// The scheme that MonacoFrame has had from the start: no entry here, the colors are in style.css
// and Monaco's own "vs" and "vs-dark".
export const standard = "monacoframe";

export const schemes = [
`;
const body = schemes.map(scheme => "  " + JSON.stringify(scheme)).join(",\n");
const footer = `
];

// The scheme with this id, or undefined (also for the standard one).
export const find = id => schemes.find(scheme => scheme.id === id);

// The ids of the schemes of one type ("light" or "dark"), the standard one first.
export const ids = type => [standard, ...schemes.filter(scheme => scheme.type === type).map(scheme => scheme.id)];

// The name to show.
export const nameOf = id => (id === standard ? "MonacoFrame" : find(id)?.name || id);
`;
await writeFile(out, header + body + footer);
console.log(`${schemes.length} schemes (${schemes.filter(s => s.type === "light").length} light, ${schemes.filter(s => s.type === "dark").length} dark) -> ${path.relative(process.cwd(), out)}`);
for (const note of notes) console.log("note:", note);
