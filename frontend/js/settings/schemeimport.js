// schemeimport.js: the color schemes of the user. Files in ~/.monacoframe/themes/vim and
// ~/.monacoframe/themes/monaco become schemes in the form of schemes.js, and a scheme (also the
// standard one) becomes the text of such a file, to start an own scheme from it.
// Pure functions, no page, so they can be tested with node (tools/test-logic.mjs).
//
// Two kinds of files, both JSON:
//
//   vim/   the colors of a color scheme of Vim: its groups (Comment, Constant, Statement ...)
//     { "name": "My Desert", "type": "dark", "base": "desert",
//       "colors": { "background": "#333333", "foreground": "#ffffff", "selection": ..., "lineHighlight": ...,
//                   "lineNumber": ..., "cursor": ... },
//       "window": { "bar": ..., "line": ..., "accent": ..., "errorBg": ..., "errorFg": ... },
//       "syntax": { "Comment": "87ceeb i", "Statement": "f0e68c b" } }
//     base: a color scheme of MonacoFrame; what the file leaves out is taken from it. Without base,
//     type is needed. syntax: "rrggbb" and then b (bold), i (italic), u (underline). Works with
//     "Syntax colors like Vim".
//
//   monaco/   what monaco.editor.defineTheme takes
//     { "base": "vs-dark", "inherit": true, "rules": [{ "token": "comment", "foreground": "6a9955" }],
//       "colors": { "editor.background": "#1e1e1e" }, "window": { ... as above } }
//     "name" is possible here as well.
//
// The answer is { scheme } or { error: "what is wrong" }.

import { opaque, rulesOf, bracketColors, windowColors } from "./schemebuild.js";
import { schemes as builtin, off as switchedOff } from "./schemes.js";

export const kinds = ["vim", "monaco"];
export const MAX_FILES = 50;      // for each kind
export const MAX_BYTES = 64 * 1024; // of a file

export function idOf(kind, file) {
  const name = stem(file);
  return `own:${kind}/${name}`;
}

export function stem(file) {
  return file.replace(/\.json$/i, "");
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

const SIX = /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i;
const MONACO_COLOR = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

// "#rrggbb" (alpha kept: "#rrggbbaa") of a text, or null.
function color(value) {
  if (typeof value !== "string") return null;
  const found = SIX.exec(value.trim());
  if (!found) return null;
  const rgbPart = found[1].toLowerCase();
  const alphaPart = (found[2] || "").toLowerCase();
  return `#${rgbPart}${alphaPart}`;
}

// "#rrggbb" of any color that Monaco knows, or null.
function solid(value) {
  if (typeof value !== "string" || !MONACO_COLOR.test(value)) return null;
  let hexText = value.slice(1).toLowerCase();
  if (hexText.length <= 4) {
    const doubled = [];
    for (const char of hexText) doubled.push(char + char);
    hexText = doubled.join("");
  }
  const digits = hexText.slice(0, 6);
  return `#${digits}`;
}

// The text as JSON: { value } for an object, else { error } with the reason.
function parse(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    const why = String(error.message).slice(0, 80);
    return { error: `no valid JSON (${why})` };
  }
  return isObject(value) ? { value } : { error: "a JSON object { ... } is needed" };
}

function displayName(data, file) {
  const name = typeof data.name === "string" ? data.name.trim() : "";
  return name && name.length <= 60 ? name : stem(file);
}

// The colors of the window: what "window" says, over what is derived.
function windowOf(data, derived) {
  if (data.window === undefined) return { ui: derived };
  if (!isObject(data.window)) return { error: "window: an object is needed" };
  const ui = { ...derived };
  const names = { bar: "bar", line: "line", accent: "accent", errorBg: "errorBg", errorFg: "errorFg" };
  for (const [key, value] of Object.entries(data.window)) {
    if (!(key in names)) {
      const known = Object.keys(names).join(", ");
      return { error: `window.${key}: unknown (${known})` };
    }
    const parsed = color(value);
    if (!parsed) return { error: `window.${key}: no color like #rrggbb` };
    ui[key] = opaque(parsed);
  }
  return { ui };
}

const DEFAULT = {
  light: { bg: "#ffffff", fg: "#1f1f1f", error: "#e51400" },
  dark: { bg: "#1e1e1e", fg: "#d4d4d4", error: "#f14c4c" },
};

// The keys of "colors" of a file for Vim and what they are in Monaco.
const vimColors = {
  background: "editor.background",
  foreground: "editor.foreground",
  selection: "editor.selectionBackground",
  lineHighlight: "editor.lineHighlightBackground",
  lineNumber: "editorLineNumber.foreground",
  cursor: "editorCursor.foreground",
};
const SYNTAX = /^#?([0-9a-f]{6})(?: ([biu]{1,3}))?$/i;

// The scheme of MonacoFrame with this id, or undefined.
function builtinById(id) {
  for (const scheme of builtin) if (scheme.id === id) return scheme;
  return undefined;
}

// The flags b, i, u of a syntax entry, in this order ("" if there are none).
function flagsOf(text) {
  const lower = (text || "").toLowerCase();
  const flags = [];
  for (const flag of ["b", "i", "u"]) if (lower.includes(flag)) flags.push(flag);
  return flags.join("");
}

// Reads a color scheme file of the kind "vim" (colors like a Vim scheme, with an optional base): { scheme } or { error }
// with the reason; { skip } when the base is the scheme of a plugin that is switched off.
export function parseVim(text, file) {
  const read = parse(text);
  if (read.error) return read;
  const data = read.value;
  let base = null;
  if (data.base !== undefined) {
    base = builtinById(data.base);
    if (!base) {
      // The scheme of a plugin that is switched off: not wrong, it waits (skip: no message, not kept).
      const shown = String(data.base).slice(0, 40);
      if (switchedOff.has(data.base)) return { error: `base: the plugin of "${shown}" is switched off`, skip: true };
      return { error: `base: no color scheme "${shown}"` };
    }
  }
  const type = data.type === undefined ? base?.type : data.type;
  if (type !== "light" && type !== "dark") return { error: 'type: "light" or "dark" is needed (or a base)' };

  const given = {};
  if (data.colors !== undefined) {
    if (!isObject(data.colors)) return { error: "colors: an object is needed" };
    for (const [key, value] of Object.entries(data.colors)) {
      if (!(key in vimColors)) {
        const known = Object.keys(vimColors).join(", ");
        return { error: `colors.${key}: unknown (${known})` };
      }
      const parsed = color(value);
      if (!parsed) return { error: `colors.${key}: no color like #rrggbb` };
      given[key] = parsed;
    }
  }
  const syntax = {};
  if (data.syntax !== undefined) {
    if (!isObject(data.syntax)) return { error: "syntax: an object is needed" };
    for (const [group, value] of Object.entries(data.syntax)) {
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(group)) return { error: `syntax.${group}: not the name of a group` };
      const found = typeof value === "string" ? SYNTAX.exec(value.trim()) : null;
      if (!found) return { error: `syntax.${group}: "rrggbb" and then b, i or u is needed` };
      const flags = flagsOf(found[2]);
      const colorText = found[1].toLowerCase();
      syntax[group] = flags ? `${colorText} ${flags}` : colorText;
    }
  }

  const fallback = DEFAULT[type];
  const background = opaque(given.background || base?.ui.bg || fallback.bg);
  const foreground = opaque(given.foreground || base?.ui.fg || fallback.fg);
  const editorColors = { ...(base?.editor.colors || {}) };
  for (const [key, value] of Object.entries(given)) editorColors[vimColors[key]] = value;
  editorColors["editor.background"] = background;
  editorColors["editor.foreground"] = foreground;
  const errorFg = editorColors["editorBracketHighlight.unexpectedBracket.foreground"] || fallback.error;
  bracketColors(editorColors, foreground, errorFg);

  const semantic = { ...(base?.editor.semantic || {}), ...syntax };
  if (given.foreground && !syntax.Normal) semantic.Normal = foreground.slice(1);
  semantic.Normal ??= foreground.slice(1);
  const rules = rulesOf(semantic, errorFg);

  const same = base && background === base.ui.bg && foreground === base.ui.fg;
  const derived = same ? { ...base.ui } : windowColors({ ...editorColors, errorForeground: errorFg }, background, foreground);
  const win = windowOf(data, derived);
  if (win.error) return win;

  return { scheme: {
    id: idOf("vim", file),
    name: displayName(data, file),
    type,
    ui: win.ui,
    editor: { colors: editorColors, rules, semantic, inherit: !base, base: type === "dark" ? "vs-dark" : "vs" },
    vimScheme: base ? base.name : "default", // the scheme whose links Vim's rules use
    own: { kind: "vim", file, text },
  } };
}

const MONACO_BASES = { vs: "light", "vs-dark": "dark", "hc-black": "dark", "hc-light": "light" };
const MONACO_DEFAULT = {
  vs: { bg: "#ffffff", fg: "#000000" },
  "vs-dark": { bg: "#1e1e1e", fg: "#d4d4d4" },
  "hc-black": { bg: "#000000", fg: "#ffffff" },
  "hc-light": { bg: "#ffffff", fg: "#292929" },
};
const FONT_STYLES = new Set(["bold", "italic", "underline", "strikethrough"]);
const MAX_ENTRIES = 500;

// The words of a fontStyle, or null if it is not a text.
function fontWords(value) {
  if (typeof value !== "string") return null;
  const words = [];
  for (const word of value.split(/\s+/)) if (word) words.push(word);
  return words;
}

function onlyFontStyles(words) {
  for (const word of words) if (!FONT_STYLES.has(word)) return false;
  return true;
}

// Reads a color scheme file of the kind "monaco" (a Monaco theme: base, rules, colors): { scheme } or { error } with the
// reason.
export function parseMonaco(text, file) {
  const read = parse(text);
  if (read.error) return read;
  const data = read.value;
  const base = data.base === undefined ? "vs-dark" : data.base;
  if (!(base in MONACO_BASES)) return { error: `base: "vs", "vs-dark", "hc-black" or "hc-light" is needed` };
  if (data.inherit !== undefined && typeof data.inherit !== "boolean") return { error: "inherit: true or false is needed" };

  const rules = [];
  if (data.rules !== undefined) {
    if (!Array.isArray(data.rules)) return { error: "rules: a list is needed" };
    if (data.rules.length > MAX_ENTRIES) return { error: `rules: more than ${MAX_ENTRIES}` };
    for (const [i, rule] of data.rules.entries()) {
      const where = `rules[${i}]`;
      if (!isObject(rule) || typeof rule.token !== "string") return { error: `${where}: "token" is needed` };
      const out = { token: rule.token };
      for (const key of ["foreground", "background"]) {
        if (rule[key] === undefined) continue;
        const match = typeof rule[key] === "string" ? /^#?([0-9a-f]{6})$/i.exec(rule[key].trim()) : null;
        if (!match) return { error: `${where}.${key}: no color like rrggbb` };
        out[key] = match[1].toLowerCase();
      }
      if (rule.fontStyle !== undefined) {
        const words = fontWords(rule.fontStyle);
        if (!words || !onlyFontStyles(words)) return { error: `${where}.fontStyle: bold, italic, underline or strikethrough` };
        out.fontStyle = words.join(" ");
      }
      rules.push(out);
    }
  }
  const colors = {};
  if (data.colors !== undefined) {
    if (!isObject(data.colors)) return { error: "colors: an object is needed" };
    const entries = Object.entries(data.colors);
    if (entries.length > MAX_ENTRIES) return { error: `colors: more than ${MAX_ENTRIES}` };
    for (const [key, value] of entries) {
      if (!/^[A-Za-z][A-Za-z0-9.]*$/.test(key)) return { error: `colors.${key}: not the name of a color` };
      if (typeof value !== "string" || !MONACO_COLOR.test(value)) return { error: `colors.${key}: no color like #rrggbb` };
      colors[key] = value.toLowerCase();
    }
  }
  const background = solid(colors["editor.background"]) || MONACO_DEFAULT[base].bg;
  const foreground = solid(colors["editor.foreground"]) || MONACO_DEFAULT[base].fg;
  colors["editor.background"] ??= background;
  colors["editor.foreground"] ??= foreground;
  const win = windowOf(data, windowColors({ ...colors, errorForeground: colors.errorForeground ? solid(colors.errorForeground) : undefined }, background, foreground));
  if (win.error) return win;

  return { scheme: {
    id: idOf("monaco", file),
    name: displayName(data, file),
    type: MONACO_BASES[base],
    ui: win.ui,
    editor: { colors, rules, inherit: data.inherit ?? true, base },
    own: { kind: "monaco", file, text },
  } };
}

// The scheme of a file: kind "vim" or "monaco".
export function parseFile(kind, file, text) {
  return kind === "vim" ? parseVim(text, file) : parseMonaco(text, file);
}

// --- From a scheme to the text of a file ---

function json(value) {
  const text = JSON.stringify(value, null, 2);
  return `${text}\n`;
}

function byName([first], [second]) {
  return first.localeCompare(second);
}

// The text of a file for Vim out of a color scheme of MonacoFrame.
export function vimFile(scheme, name) {
  const editorColors = scheme.editor.colors;
  const colors = { background: scheme.ui.bg, foreground: scheme.ui.fg };
  for (const key of ["selection", "lineHighlight", "lineNumber", "cursor"]) if (color(editorColors[vimColors[key]])) colors[key] = editorColors[vimColors[key]];
  const { bar, line, accent, errorBg, errorFg } = scheme.ui;
  const syntax = Object.fromEntries(Object.entries(scheme.editor.semantic).sort(byName));
  return json({ name, type: scheme.type, base: scheme.id, colors, window: { bar, line, accent, errorBg, errorFg }, syntax });
}

// The text of a file for Monaco: the standard colors (ui: their colors in style.css).
export function monacoFile(dark, ui, name) {
  const rules = dark
    ? [["comment", "6a9955"], ["keyword", "569cd6"], ["string", "ce9178"], ["number", "b5cea8"]]
    : [["comment", "008000"], ["keyword", "0000ff"], ["string", "a31515"], ["number", "098658"]];
  const { bar, line, accent, errorBg, errorFg } = ui;
  const tokenRules = [];
  for (const [token, foreground] of rules) tokenRules.push({ token, foreground });
  return json({
    name,
    base: dark ? "vs-dark" : "vs",
    inherit: true,
    rules: tokenRules,
    colors: { "editor.background": ui.bg, "editor.foreground": ui.fg },
    window: { bar, line, accent, errorBg, errorFg },
  });
}

// The text of the new file for a scheme: scheme is null for the standard one. dark: the look that is
// shown. ui: the colors of the standard scheme (style.css). name: how the new scheme is called.
// The answer is { kind, text, stem }; stem is the start of the name of the file.
export function copyOf(scheme, dark, ui, name) {
  if (!scheme) return { kind: "monaco", text: monacoFile(dark, ui, name), stem: "monacoframe" };
  if (scheme.own) {
    // A scheme of the user: the file itself, with another name.
    let data = {};
    try { data = JSON.parse(scheme.own.text); } catch { /* the text was read before */ }
    return { kind: scheme.own.kind, text: json({ ...data, name }), stem: stem(scheme.own.file) };
  }
  return { kind: "vim", text: vimFile(scheme, name), stem: scheme.id };
}

// Is the path a .json file below the folder? windows: letters of any case are the same.
export function inFolder(dir, path, windows) {
  if (!dir || !path) return false;
  function norm(text) {
    const cased = windows ? text.toLowerCase() : text;
    const slashed = cased.replaceAll("\\", "/").replace(/\/+$/, "");
    return `${slashed}/`;
  }
  return norm(path).startsWith(norm(dir)) && /\.json$/i.test(path);
}

// The name of the file for a name that the user typed: characters that a file name cannot have are
// dropped, blanks become "-" ("My Desert" -> "My-Desert.json"). "" if nothing is left.
export function fileNameOf(name) {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what a file name must not contain
  const clean = String(name).replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim().replace(/\s+/g, "-").replace(/^\.+/, "").replace(/[. ]+$/, "").slice(0, 60);
  return clean ? `${clean}.json` : "";
}
