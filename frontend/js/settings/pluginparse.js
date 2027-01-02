// pluginparse.js: what a plugin gives, checked. Pure functions, no page, so they can be tested with node
// (tools/test-logic.mjs). The files come from internal/plugins (the folders of frontend/plugins and
// ~/.monacoframe/plugins); a plugin runs no code, it only gives data, and this is where the data is
// looked at before the program uses it.
//
// schemes.json (contributes.schemes):
//   { "schemes": [ { "id": "desert", "name": "desert", "type": "dark",
//       "ui":     { "bg", "fg", "bar", "line", "accent", "errorBg", "errorFg": "#rrggbb" },
//       "editor": { "colors": { "editor.background": "#rrggbb" ... },        what monaco.editor.defineTheme takes
//                   "rules":  [ { "token": "comment", "foreground": "rrggbb", "fontStyle": "italic" } ],
//                   "semantic": { "Comment": "rrggbb i", ... } },            the groups of Vim (b, i, u after the color)
//       "vimScheme": "default" } ] }   optional: the scheme of Vim whose links "Syntax colors like Vim" uses (without it: name)
//
// A scheme with a mistake is left out, with the reason; the others of the plugin are used.

export const MAX_SCHEMES = 200; // of a plugin
const PLUGIN_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const HEX6 = /^#[0-9a-f]{6}$/i;
const MONACO_COLOR = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RULE_COLOR = /^[0-9a-f]{6}$/i;
const SEMANTIC = /^[0-9a-f]{6}( [biu]{1,3})?$/i;
const FONT_STYLE = /^(bold|italic|underline|strikethrough)( (bold|italic|underline|strikethrough)){0,3}$|^$/;
const UI_KEYS = ["bg", "fg", "bar", "line", "accent", "errorBg", "errorFg"];

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// A text for a message or a name: no control characters, no space around it, at most max characters.
function clean(text, max) {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what a plugin must not bring into the window
  return String(text).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}

// One scheme: { scheme } (rebuilt, so nothing else gets through) or { error }.
export function parseScheme(data, standard) {
  if (!isObject(data)) return { error: "no object" };
  if (typeof data.id !== "string" || !PLUGIN_ID.test(data.id)) return { error: 'id: lower case letters, digits and "-"' };
  if (data.id === standard) return { error: `id: "${standard}" is the standard colors` };
  const where = `${data.id}`;
  if (typeof data.name !== "string" || !clean(data.name, 60)) return { error: `${where}: name is missing` };
  if (data.type !== "light" && data.type !== "dark") return { error: `${where}: type is "light" or "dark"` };
  if (!isObject(data.ui)) return { error: `${where}: ui is missing` };
  const ui = {};
  for (const key of UI_KEYS) {
    if (typeof data.ui[key] !== "string" || !HEX6.test(data.ui[key])) return { error: `${where}: ui.${key} is no color like #rrggbb` };
    ui[key] = data.ui[key].toLowerCase();
  }
  if (!isObject(data.editor)) return { error: `${where}: editor is missing` };
  const { colors, rules, semantic } = data.editor;
  if (!isObject(colors)) return { error: `${where}: editor.colors is missing` };
  const editorColors = {};
  for (const [key, value] of Object.entries(colors)) {
    if (!/^[A-Za-z][A-Za-z0-9.]{0,60}$/.test(key) || typeof value !== "string" || !MONACO_COLOR.test(value)) {
      const keyText = clean(key, 40);
      return { error: `${where}: editor.colors.${keyText} is no color` };
    }
    editorColors[key] = value.toLowerCase();
  }
  if (!editorColors["editor.background"] || !editorColors["editor.foreground"]) {
    return { error: `${where}: editor.colors needs editor.background and editor.foreground` };
  }
  if (!Array.isArray(rules) || rules.length > 500) return { error: `${where}: editor.rules is a list` };
  const editorRules = [];
  for (const rule of rules) {
    if (!isObject(rule) || typeof rule.token !== "string" || rule.token.length > 60) return { error: `${where}: editor.rules: a rule without token` };
    const item = { token: rule.token };
    if (rule.foreground !== undefined) {
      if (typeof rule.foreground !== "string" || !RULE_COLOR.test(rule.foreground)) {
        const tokenText = clean(rule.token, 30);
        return { error: `${where}: editor.rules: "${tokenText}" has no color like rrggbb` };
      }
      item.foreground = rule.foreground.toLowerCase();
    }
    if (rule.fontStyle !== undefined) {
      if (typeof rule.fontStyle !== "string" || !FONT_STYLE.test(rule.fontStyle)) {
        const tokenText = clean(rule.token, 30);
        return { error: `${where}: editor.rules: "${tokenText}" has a wrong fontStyle` };
      }
      item.fontStyle = rule.fontStyle;
    }
    editorRules.push(item);
  }
  const editorSemantic = {};
  if (semantic !== undefined) {
    if (!isObject(semantic)) return { error: `${where}: editor.semantic is an object` };
    for (const [group, value] of Object.entries(semantic)) {
      if (!/^[A-Za-z][A-Za-z0-9]{0,40}$/.test(group) || typeof value !== "string" || !SEMANTIC.test(value)) {
        const groupText = clean(group, 30);
        return { error: `${where}: editor.semantic.${groupText} is no "rrggbb" with b, i or u` };
      }
      editorSemantic[group] = value.toLowerCase();
    }
  }
  const scheme = { id: data.id, name: clean(data.name, 60), type: data.type, ui, editor: { colors: editorColors, rules: editorRules, semantic: editorSemantic } };
  if (data.vimScheme !== undefined) {
    if (typeof data.vimScheme !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(data.vimScheme)) return { error: `${where}: vimScheme is the name of a color scheme of Vim` };
    scheme.vimScheme = data.vimScheme;
  }
  return { scheme };
}

// The text of a schemes file: { schemes, problems } (problems: texts, one for each scheme left out).
// taken: the ids that exist already (a plugin cannot take over the scheme of another one).
export function parseSchemes(text, standard, taken = new Set()) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    const why = clean(error.message, 80);
    return { schemes: [], problems: [`no valid JSON (${why})`] };
  }
  const list = isObject(data) ? data.schemes : null;
  if (!Array.isArray(list)) return { schemes: [], problems: ['"schemes" must be a list'] };
  const schemes = [];
  const problems = [];
  const seen = new Set(taken);
  for (const item of list.slice(0, MAX_SCHEMES)) {
    const read = parseScheme(item, standard);
    if (read.error) {
      problems.push(read.error);
    } else if (seen.has(read.scheme.id)) {
      problems.push(`${read.scheme.id}: this id is used twice`);
    } else {
      seen.add(read.scheme.id);
      schemes.push(read.scheme);
    }
  }
  if (list.length > MAX_SCHEMES) problems.push(`more than ${MAX_SCHEMES} schemes: the rest is left out`);
  return { schemes, problems };
}
