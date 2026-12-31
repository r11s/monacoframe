// schemebuild.js: what both the generator of the color schemes (tools/build-schemes.mjs) and the
// reading of the schemes of the user (schemeimport.js) need: colors, the groups of Vim that
// color Monaco's tokens, and the colors of the window around the editor. Pure functions, no page.

// --- Colors ---
export const rgb = hex => {
  const h = hex.replace("#", "");
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
};
const byteHex = v => Math.round(v).toString(16).padStart(2, "0");
export const hex = ([r, g, b]) => {
  const digits = [r, g, b].map(byteHex).join("");
  return `#${digits}`;
};
export const opaque = color => { // without alpha
  const digits = color.replace("#", "").slice(0, 6).toLowerCase();
  return `#${digits}`;
};
export const mix = (a, b, amount) => { // amount of b
  const x = rgb(a), y = rgb(b);
  return hex(x.map((v, i) => v + (y[i] - v) * amount));
};
export const luminance = color => {
  const [r, g, b] = rgb(color).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// Which of the colors of a VS Code theme Monaco uses (the keys that start like this). Anything else is for VS Code.
export const colorPrefixes = [
  "editor.", "editorCursor.", "editorLineNumber.", "editorWhitespace.", "editorIndentGuide.", "editorRuler.",
  "editorBracketMatch.", "editorGutter.", "editorWidget.", "editorHoverWidget.", "editorSuggestWidget.",
  "editorOverviewRuler.", "editorError.", "editorWarning.", "editorInfo.", "editorLink.", "scrollbar.",
  "scrollbarSlider.", "minimap.", "minimapSlider.", "input.", "inputOption.", "list.", "focusBorder", "foreground",
  "widget.", "dropdown.", "badge.",
];

// --- What Monaco calls its tokens -> the group of Vim whose color it gets ---
// Monaco matches a token by its name up to the dots: "string.escape.js" is first
// looked up as "string.escape.js", then "string.escape", then "string".
export const tokens = {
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

// The rules for Monaco's tokens out of the colors of the groups of Vim. semantic: group -> "rrggbb"
// and then the flags b (bold), i (italic), u (underline). errorFg: the color of the group Error.
export function rulesOf(semantic, errorFg) {
  const rules = [];
  for (const [token, group] of Object.entries(tokens)) {
    const style = semantic[group];
    if (!style) continue;
    const [color, flags = ""] = style.split(" ");
    const rule = { token, foreground: group === "Error" ? opaque(errorFg).slice(1) : color };
    const fontStyle = [flags.includes("b") && "bold", flags.includes("i") && "italic", flags.includes("u") && "underline"].filter(Boolean).join(" ");
    if (fontStyle) rule.fontStyle = fontStyle;
    rules.push(rule);
  }
  for (const [token, fontStyle] of Object.entries(fontStyles)) rules.push({ token, fontStyle });
  return rules;
}

// Vim does not color brackets by depth: all the color of the text, a lone one as an error.
export function bracketColors(colors, fg, errorFg) {
  for (let i = 1; i <= 6; i++) colors[`editorBracketHighlight.foreground${i}`] = fg;
  colors["editorBracketHighlight.unexpectedBracket.foreground"] = errorFg;
}

// The colors of the window around the editor (tabs, side bar, dialogs): the variables of style.css.
// colors: colors in the manner of VS Code (the keys of the themes), where some may be missing.
export function windowColors(colors, bg, fg) {
  const first = (keys, test = () => true) => keys.map(key => colors[key]).filter(Boolean).map(opaque).find(test);
  let bar = first(["editorGroupHeader.tabsBackground", "tab.inactiveBackground", "sideBar.background"]) || mix(bg, fg, 0.08);
  if (bar === bg) bar = mix(bg, fg, 0.08);
  let line = first(["tab.border", "sideBar.border", "widget.border", "editorGroup.border"]) || mix(bg, fg, 0.25);
  if (contrast(line, bg) < 1.2) line = mix(bg, fg, 0.25);
  const accent = first(["tab.activeBorderTop", "focusBorder", "editorCursor.foreground", "editor.foreground"],
    color => contrast(color, bg) >= 2.5) || fg;
  const errorFg = opaque(colors.errorForeground || "#ff0000");
  const errorBg = mix(bg, errorFg, 0.25);
  return { bg, fg, bar, line, accent, errorBg, errorFg: contrast(errorFg, errorBg) >= 3 ? errorFg : fg };
}
