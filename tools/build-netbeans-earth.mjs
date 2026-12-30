// build-netbeans-earth.mjs: makes the plugin frontend/plugins/netbeans-earth (plugin.json and schemes.json) out of the
// VS Code theme "NetBeans Earth" (https://github.com/r11s/netbeans-earth-theme, Apache-2.0, a port of the "Earth" profile
// of Apache NetBeans). The copy of the theme is in tools/plugin-sources/netbeans-earth/ with its LICENSE and NOTICE.
//
//   node tools/build-netbeans-earth.mjs
//
// What is taken over: the colors of the editor and the window (the keys of the theme that Monaco uses, as in
// build-schemes.mjs). What is made new: the rules for Monaco's tokens (below, from the palette of the theme: the
// theme itself has rules for TextMate scopes, which Monaco's languages do not use) and the colors of the groups
// of Vim, for "Syntax colors like Vim" (Vim's own rules for its default colors, with the palette of NetBeans).
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { opaque, bracketColors, windowColors, colorPrefixes } from "../frontend/js/settings/schemebuild.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.join(here, "plugin-sources", "netbeans-earth");
const out = path.join(here, "..", "frontend", "plugins", "netbeans-earth");

const theme = JSON.parse(await readFile(path.join(source, "netbeans-earth-color-theme.json"), "utf8"));
const { colors } = theme;
const bg = opaque(colors["editor.background"]);
const fg = opaque(colors["editor.foreground"]);
const errorFg = opaque(colors.errorForeground || "#ff0000");

const editorColors = {};
for (const [key, value] of Object.entries(colors)) {
  if (colorPrefixes.some(prefix => key === prefix || key.startsWith(prefix))) editorColors[key] = value;
}
bracketColors(editorColors, fg, errorFg); // NetBeans does not color brackets by depth

// The palette of the "Earth" profile (README of the theme).
const black = "000000", keyword = "0a0a7c", comment = "748ab0", string = "cc7800", character = "e08400";
const field = "989800", doctype = "628fb5", invalid = "a42828", link = "0000ff";
const cssSelector = "007c00";

// Monaco's tokens. Monaco takes the longest name that fits ("attribute.value.css" before "attribute.value").
const rules = [
  { token: "", foreground: black },
  { token: "comment", foreground: comment },
  { token: "string", foreground: string },
  { token: "string.escape", foreground: string, fontStyle: "bold" },
  { token: "string.key", foreground: field },          // keys in JSON, YAML: the fields of NetBeans
  { token: "string.link", foreground: link, fontStyle: "underline" },
  { token: "string.invalid", foreground: invalid },
  { token: "regexp", foreground: string },
  { token: "number", foreground: string },
  { token: "constant", foreground: black },
  { token: "keyword", foreground: keyword },
  { token: "keyword.directive", foreground: keyword },
  { token: "type", foreground: black },
  { token: "identifier", foreground: black },
  { token: "variable", foreground: black },
  { token: "predefined", foreground: black },
  { token: "tag", foreground: keyword },
  { token: "tag.css", foreground: cssSelector },
  { token: "attribute.name", foreground: black },
  { token: "attribute.name.css", foreground: link },
  { token: "attribute.value", foreground: field },
  { token: "attribute.value.css", foreground: string },
  { token: "metatag", foreground: doctype },
  { token: "meta", foreground: keyword },
  { token: "annotation", foreground: black },
  { token: "delimiter", foreground: black },
  { token: "delimiter.html", foreground: keyword },
  { token: "delimiter.xml", foreground: keyword },
  { token: "operator", foreground: black },
  { token: "invalid", foreground: invalid, fontStyle: "bold" },
  { token: "emphasis", fontStyle: "italic" },
  { token: "strong", fontStyle: "bold" },
];

// The groups of Vim for "Syntax colors like Vim": Vim's default links decide which group a part of the text is in
// (vimScheme "default"), these colors are the palette.
const semantic = {
  Normal: black,
  Comment: comment,
  Constant: string,
  Special: string + " b",
  Identifier: black,
  Statement: keyword,
  PreProc: keyword,
  Type: keyword,
  Underlined: link + " u",
  Error: invalid + " b",
  Todo: comment + " b",
  htmlBold: black + " b",
  htmlItalic: black + " i",
  htmlUnderline: black + " u",
  htmlBoldItalic: black + " bi",
};

const scheme = {
  id: "netbeans-earth",
  name: theme.name || "NetBeans Earth",
  type: theme.type,
  vimScheme: "default",
  ui: windowColors(colors, bg, fg),
  editor: { colors: editorColors, rules, semantic },
};
const manifest = {
  api: 1,
  id: "netbeans-earth",
  name: "NetBeans Earth",
  version: "0.1.0",
  description: "A light color scheme ported from the \"Earth\" profile of Apache NetBeans: white background, dark blue keywords, orange strings, olive fields.",
  license: "Apache-2.0",
  contributes: { schemes: "schemes.json" },
};
await mkdir(out, { recursive: true });
await writeFile(path.join(out, "plugin.json"), JSON.stringify(manifest, null, 2) + "\n");
await writeFile(path.join(out, "schemes.json"), `{\n  "schemes": [\n    ${JSON.stringify(scheme)}\n  ]\n}\n`);
await copyFile(path.join(source, "NOTICE"), path.join(out, "NOTICE"));
await copyFile(path.join(source, "LICENSE"), path.join(out, "LICENSE"));
console.log(`${scheme.name} (${scheme.type}) -> ${path.relative(process.cwd(), out)}`);
