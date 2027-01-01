// export.js: the page of a text with its colors and line numbers, to print or save as PDF in the browser
// (View > Show as HTML). Pure: the pieces come from view.js (coloredLines), the page goes to Go
// (WebService.ShowPage), which shows it in the browser. For the printer the page is black on white; with a
// dark color scheme the colors are left out too (they are made for a dark background), a light scheme
// keeps them.

import { clamp } from "../clamp.js";
import { defaultStack } from "../settings/fonts.js";

const escapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escapeHtml = text => String(text).replace(/[&<>"]/g, ch => escapes[ch]);

// codePage({ title, lines, colors, dark, fontSize, fontFamily, tabSize }) makes the page.
//   lines:  [[{ text, color, bold, italic, underline }]] for each line the pieces
//   colors: { bg, fg, number } of the editor (texts for CSS; "" for the defaults)
//   dark:   the color scheme is a dark one
export function codePage({ title, lines, colors = {}, dark = false, fontSize = 14, fontFamily = defaultStack, tabSize = 4 }) {
  const bg = colors.bg || (dark ? "#1e1e1e" : "#ffffff");
  const fg = colors.fg || (dark ? "#d4d4d4" : "#1f2328");
  const number = colors.number || "#888888";
  const classes = new Map(); // style -> name
  const rules = [];
  const classOf = piece => {
    const rule = [
      piece.color ? `color:${piece.color}` : "",
      piece.bold ? "font-weight:bold" : "",
      piece.italic ? "font-style:italic" : "",
      piece.underline ? "text-decoration:underline" : "",
    ].filter(Boolean).join(";");
    if (!rule) return "";
    if (!classes.has(rule)) {
      classes.set(rule, `s${classes.size}`);
      rules.push(`.${classes.get(rule)}{${rule}}`);
    }
    return classes.get(rule);
  };
  const width = String(lines.length).length;
  const body = lines.map((pieces, i) => {
    const text = pieces.map(piece => {
      const name = classOf(piece);
      const escaped = escapeHtml(piece.text);
      return name ? `<span class="${name}">${escaped}</span>` : escaped;
    }).join("");
    return `<div class="l"><span class="n">${i + 1}</span><span class="c">${text}</span></div>`;
  }).join("\n");
  const size = clamp(Number(fontSize) || 14, 8, 40);
  const family = String(fontFamily).replace(/[;{}<>\\]/g, " ");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
html { background: ${bg}; }
body { margin: 0; padding: 16px 24px 32px; background: ${bg}; color: ${fg};
  font: ${size}px/1.45 ${family}; }
h1 { font: 600 14px/1.3 system-ui, "Segoe UI", sans-serif; margin: 0 0 12px; padding-bottom: 8px; border-bottom: 1px solid ${number}; }
.l { display: flex; min-height: 1.45em; }
.n { flex: none; width: ${width}ch; text-align: right; padding-right: 1.2em; color: ${number}; user-select: none; }
.c { flex: 1; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: ${tabSize}; }
${rules.join("\n")}
@media print {
  html, body { background: #fff !important; color: #000 !important; }
  body { padding: 0; font-size: 9.5pt; }
  h1 { color: #000; border-color: #999; }
  .n { color: #666 !important; }
  .l { break-inside: avoid; }
${dark ? "  .c span { color: #000 !important; }\n" : ""}}
</style>
</head>
<body>
<h1>${escapeHtml(title)}</h1>
<div class="code">
${body}
</div>
</body>
</html>
`;
}
