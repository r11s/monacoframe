// schemebuild.js: what both the generator of the color schemes (tools/build-schemes.mjs) and the
// reading of the schemes of the user (schemeimport.js) need: colors, the groups of Vim that
// color Monaco's tokens, and the colors of the window around the editor. Pure functions, no page.

// --- Colors ---
export function rgb(color) {
  const digits = color.replace("#", "");
  const numbers = [];
  for (const start of [0, 2, 4]) {
    const pair = digits.slice(start, start + 2);
    numbers.push(Number(`0x${pair}`));
  }
  return numbers;
}

function byteHex(value) {
  return Math.round(value).toString(16).padStart(2, "0");
}

export function hex([red, green, blue]) {
  const digits = [];
  for (const value of [red, green, blue]) digits.push(byteHex(value));
  const text = digits.join("");
  return `#${text}`;
}

// Without alpha.
export function opaque(color) {
  const digits = color.replace("#", "").slice(0, 6).toLowerCase();
  return `#${digits}`;
}

// `amount` is the share of second.
export function mix(first, second, amount) {
  const x = rgb(first);
  const y = rgb(second);
  const out = [];
  for (let i = 0; i < x.length; i++) out.push(x[i] + (y[i] - x[i]) * amount);
  return hex(out);
}

function channel(value) {
  const unit = value / 255;
  if (unit <= 0.03928) return unit / 12.92;
  return ((unit + 0.055) / 1.055) ** 2.4;
}

export function luminance(color) {
  const [red, green, blue] = rgb(color);
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

export function contrast(first, second) {
  const firstLight = luminance(first);
  const secondLight = luminance(second);
  return (Math.max(firstLight, secondLight) + 0.05) / (Math.min(firstLight, secondLight) + 0.05);
}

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
    const styles = [];
    if (flags.includes("b")) styles.push("bold");
    if (flags.includes("i")) styles.push("italic");
    if (flags.includes("u")) styles.push("underline");
    const fontStyle = styles.join(" ");
    if (fontStyle) rule.fontStyle = fontStyle;
    rules.push(rule);
  }
  for (const [token, fontStyle] of Object.entries(fontStyles)) rules.push({ token, fontStyle });
  return rules;
}

// Vim does not color brackets by depth: all the color of the text, a lone one as an error.
export function bracketColors(colors, foreground, errorFg) {
  for (let i = 1; i <= 6; i++) colors[`editorBracketHighlight.foreground${i}`] = foreground;
  colors["editorBracketHighlight.unexpectedBracket.foreground"] = errorFg;
}

// The colors of the window around the editor (tabs, side bar, dialogs): the variables of style.css.
// colors: colors in the manner of VS Code (the keys of the themes), where some may be missing.
export function windowColors(colors, background, foreground) {
  function first(keys, test) {
    for (const key of keys) {
      if (!colors[key]) continue;
      const color = opaque(colors[key]);
      if (test === undefined || test(color)) return color;
    }
    return undefined;
  }
  function strongEnough(color) {
    return contrast(color, background) >= 2.5;
  }
  let bar = first(["editorGroupHeader.tabsBackground", "tab.inactiveBackground", "sideBar.background"]) || mix(background, foreground, 0.08);
  if (bar === background) bar = mix(background, foreground, 0.08);
  let line = first(["tab.border", "sideBar.border", "widget.border", "editorGroup.border"]) || mix(background, foreground, 0.25);
  if (contrast(line, background) < 1.2) line = mix(background, foreground, 0.25);
  const accent = first(["tab.activeBorderTop", "focusBorder", "editorCursor.foreground", "editor.foreground"], strongEnough) || foreground;
  const errorFg = opaque(colors.errorForeground || "#ff0000");
  const errorBg = mix(background, errorFg, 0.25);
  return { bg: background, fg: foreground, bar, line, accent, errorBg, errorFg: contrast(errorFg, errorBg) >= 3 ? errorFg : foreground };
}
