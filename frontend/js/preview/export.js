// export.js: the page of a text with its colors and line numbers, to print or save as PDF in the browser
// (View > Show as HTML). Pure: the pieces come from view.js (coloredLines), the page goes to Go
// (WebService.ShowPage), which shows it in the browser. For the printer the page is black on white; with a
// dark color scheme the colors are left out too (they are made for a dark background), a light scheme
// keeps them.

import { clamp } from "../clamp.js";
import { defaultStack } from "../settings/fonts.js";

const escapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

function escapeChar(char) {
  return escapes[char];
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"]/g, escapeChar);
}

// codePage({ title, lines, colors, dark, fontSize, fontFamily, tabSize }) makes the page.
//   lines:  [[{ text, color, bold, italic, underline }]] for each line the pieces
//   colors: { bg, fg, number } of the editor (texts for CSS; "" for the defaults)
//   dark:   the color scheme is a dark one
export function codePage({ title, lines, colors = {}, dark = false, fontSize = 14, fontFamily = defaultStack, tabSize = 4 }) {
  const background = colors.bg || (dark ? "#1e1e1e" : "#ffffff");
  const foreground = colors.fg || (dark ? "#d4d4d4" : "#1f2328");
  const number = colors.number || "#888888";
  const classes = new Map(); // style -> name
  const rules = [];
  // The name of the class for the style of a piece ("" for plain text); a new style gets a new class.
  function classOf(piece) {
    const declarations = [];
    if (piece.color) declarations.push(`color:${piece.color}`);
    if (piece.bold) declarations.push("font-weight:bold");
    if (piece.italic) declarations.push("font-style:italic");
    if (piece.underline) declarations.push("text-decoration:underline");
    const rule = declarations.join(";");
    if (!rule) return "";
    if (!classes.has(rule)) {
      const name = `s${classes.size}`;
      classes.set(rule, name);
      rules.push(`.${name}{${rule}}`);
    }
    return classes.get(rule);
  }
  const width = String(lines.length).length;
  const rows = [];
  for (let i = 0; i < lines.length; i++) {
    const parts = [];
    for (const piece of lines[i]) {
      const name = classOf(piece);
      const escaped = escapeHtml(piece.text);
      parts.push(name ? `<span class="${name}">${escaped}</span>` : escaped);
    }
    const text = parts.join("");
    const lineNumber = i + 1;
    rows.push(`<div class="l"><span class="n">${lineNumber}</span><span class="c">${text}</span></div>`);
  }
  const body = rows.join("\n");
  const ruleText = rules.join("\n");
  const pageTitle = escapeHtml(title);
  const printInk = dark ? "  .c span { color: #000 !important; }\n" : "";
  const size = clamp(Number(fontSize) || 14, 8, 40);
  const family = String(fontFamily).replace(/[;{}<>\\]/g, " ");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${pageTitle}</title>
<style>
html { background: ${background}; }
body { margin: 0; padding: 16px 24px 32px; background: ${background}; color: ${foreground};
  font: ${size}px/1.45 ${family}; }
h1 { font: 600 14px/1.3 system-ui, "Segoe UI", sans-serif; margin: 0 0 12px; padding-bottom: 8px; border-bottom: 1px solid ${number}; }
.l { display: flex; min-height: 1.45em; }
.n { flex: none; width: ${width}ch; text-align: right; padding-right: 1.2em; color: ${number}; user-select: none; }
.c { flex: 1; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: ${tabSize}; }
${ruleText}
@media print {
  html, body { background: #fff !important; color: #000 !important; }
  body { padding: 0; font-size: 9.5pt; }
  h1 { color: #000; border-color: #999; }
  .n { color: #666 !important; }
  .l { break-inside: avoid; }
${printInk}}
</style>
</head>
<body>
<h1>${pageTitle}</h1>
<div class="code">
${body}
</div>
</body>
</html>
`;
}
