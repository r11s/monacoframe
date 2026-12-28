// previewlib.js: the pure parts of the rendered view of Markdown and SVG files (no page, so they can be
// tested with node: tools/test-logic.mjs): what kind of file it is, where a link leads, the style sheet
// of a Markdown page, the page of a picture.

import { dataPlace, queryPlace, tablePlace } from "./daten/model.js";

// "markdown", "svg", "table", "query", "tabelle" or "" (no rendered view) for the name of a file. A HTML file has none: it is shown as
// source, and a page with scripts is for the browser (View > Open in Browser). A table is a data file of a project
// (.monacoframe/daten/<name>.daten.json, see daten/FORMAT.md): that needs the path, the name is not enough.
export function kindOf(name, path = "") {
  if (path && dataPlace(path)) return "table";
  if (path && queryPlace(path)) return "query";
  if (path && tablePlace(path)) return "tabelle"; // the columns of a table
  const m = /\.([^./\\]+)$/.exec(String(name || ""));
  const ending = m ? m[1].toLowerCase() : "";
  if (ending === "md" || ending === "markdown" || ending === "mdown" || ending === "mkd") return "markdown";
  if (ending === "svg") return "svg";
  return "";
}

// Where does a link in a page lead? `base` is the path of the file that has the page (with the
// separators of the system), `href` the address as written.
//   { type: "anchor", id }   a place in the page ("#top")
//   { type: "web", url }     http, https or mail: the browser
//   { type: "file", path }   a file beside it: it opens in MonacoFrame
//   { type: "none" }         anything else (a script, an empty link, a file with no name yet)
export function linkTarget(base, href) {
  const ref = String(href || "").trim();
  if (!ref) return { type: "none" };
  if (ref.startsWith("#")) {
    let id = ref.slice(1);
    try { id = decodeURIComponent(id); } catch { /* as it is */ }
    return { type: "anchor", id };
  }
  if (/^(https?:|mailto:)/i.test(ref)) return { type: "web", url: ref };
  if (/^\s*[a-z][a-z0-9+.-]*:/i.test(ref) || ref.startsWith("//") || !base) return { type: "none" };
  let plain = ref.replace(/[#?].*$/, "");
  try { plain = decodeURIComponent(plain); } catch { /* as it is */ }
  if (!plain) return { type: "none" };
  const separator = base.includes("\\") && !base.includes("/") ? "\\" : "/";
  const parts = base.split(/[\\/]/);
  const drive = /^[a-z]:$/i.test(parts[0]) ? parts.shift() : null; // "C:"
  const absolute = parts[0] === "" ; // "/home/..." (the first part is empty)
  parts.pop(); // the name of the file: the folder remains
  let walk = plain.startsWith("/") ? [] : parts.filter(part => part !== "");
  for (const part of plain.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") walk.pop();
    else walk.push(part);
  }
  const joined = walk.join(separator);
  if (drive) return { type: "file", path: drive + separator + joined };
  return { type: "file", path: (absolute || plain.startsWith("/") ? separator : "") + joined };
}

// The style sheet of a Markdown page. colors: { bg, fg, bar, line, link } (hex texts), fontSize in px.
export function markdownCss(colors, fontSize) {
  const size = Math.max(8, Math.min(40, Number(fontSize) || 14));
  return `
:root { color-scheme: ${isDark(colors.bg) ? "dark" : "light"}; }
html { background: ${colors.bg}; }
body { margin: 0; padding: 16px 28px 48px; background: ${colors.bg}; color: ${colors.fg};
  font: ${size}px/1.6 system-ui, "Segoe UI", sans-serif; overflow-wrap: break-word; }
h1, h2, h3, h4, h5, h6 { line-height: 1.25; margin: 1.4em 0 0.6em; font-weight: 600; }
h1 { font-size: 2em; padding-bottom: 0.3em; border-bottom: 1px solid ${colors.line}; }
h2 { font-size: 1.5em; padding-bottom: 0.3em; border-bottom: 1px solid ${colors.line}; }
h3 { font-size: 1.25em; } h4 { font-size: 1em; } h5 { font-size: 0.875em; } h6 { font-size: 0.85em; }
p, ul, ol, blockquote, pre, table { margin: 0 0 1em; }
ul, ol { padding-left: 2em; }
li > ul, li > ol { margin-bottom: 0; }
a { color: ${colors.link}; text-decoration: underline; cursor: pointer; }
code, pre { font-family: Consolas, Menlo, Monaco, "DejaVu Sans Mono", "Droid Sans Mono", "Courier New", monospace; font-size: 0.9em; }
code { background: ${colors.bar}; padding: 0.15em 0.35em; border-radius: 4px; }
pre { background: ${colors.bar}; padding: 12px 14px; border-radius: 6px; overflow: auto; line-height: 1.45; }
pre code { background: none; padding: 0; font-size: 1em; }
blockquote { margin-left: 0; padding: 0 1em; border-left: 4px solid ${colors.line}; opacity: 0.9; }
hr { border: 0; border-top: 1px solid ${colors.line}; margin: 1.5em 0; }
table { border-collapse: collapse; display: block; overflow: auto; max-width: 100%; }
th, td { border: 1px solid ${colors.line}; padding: 6px 12px; }
th { background: ${colors.bar}; font-weight: 600; }
img { max-width: 100%; }
details.front-matter { border: 1px solid ${colors.line}; border-radius: 6px; padding: 4px 12px; margin: 0 0 1em; background: ${colors.bar}; }
details.front-matter summary { cursor: pointer; opacity: 0.85; font-size: 0.9em; }
details.front-matter pre { margin: 8px 0 4px; padding: 0; background: transparent; }
input[type="checkbox"] { margin: 0 0.4em 0 0; }
.md-image { border: 1px dashed ${colors.line}; border-radius: 4px; padding: 0 6px; opacity: 0.85; }
`;
}

// The rules for the printer: black on white, whatever the colors on the screen are, and no page break in
// the middle of a block where it can be avoided. (Pages that are made to be printed: web/ and export.js.)
export const printCss = `
@media print {
  html, body { background: #fff !important; color: #000 !important; }
  body { padding: 0 !important; font-size: 11pt; }
  a { color: #000 !important; }
  code, pre, th { background: #f3f3f3 !important; color: #000 !important; }
  pre { white-space: pre-wrap; overflow: visible; border: 1px solid #ccc; }
  h1, h2, h3, h4, h5, h6 { break-after: avoid; border-color: #999 !important; }
  pre, table, img, blockquote, figure, tr { break-inside: avoid; }
  th, td, blockquote, hr { border-color: #999 !important; }
  .md-image { border-color: #999 !important; }
}
`;

// Is a color (hex text) dark? For the color scheme of the frame (scroll bars, form parts).
export function isDark(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 128;
}

// liveLinks: the page of prepare() (page.js) has no real links, its links keep their address in data-href
// for the preview to follow. A page that is shown in the browser (Help > Manual, View > Show as HTML) has
// no program for that, so the links to a place in the page and to the web are made real links again; the
// web ones open in a new tab. Other links (files that are not there) stay as they are.
export function liveLinks(page) {
  return page.replace(/ data-link="" data-href="([^"]*)"/g, (whole, target) => {
    if (target.startsWith("#")) return ` href="${target}"`;
    if (/^https?:\/\//i.test(target)) return ` href="${target}" target="_blank"`;
    return whole;
  });
}

// --- SVG ---

// The text as an address with its content (data:image/svg+xml;base64,...). A picture that is shown by <img> from such
// an address can run no script and load nothing, whatever the file says.
export function svgDataUrl(text) {
  const bytes = new TextEncoder().encode(String(text));
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return "data:image/svg+xml;base64," + btoa(binary);
}

// The style sheet of the page of an SVG: the picture fills the window and keeps its shape, on a light check
// pattern (the colors of a picture are made for a light ground, and "currentColor" is black in an <img>).
export const svgCss = `
html, body { margin: 0; height: 100%; }
body { display: flex; background-color: #fff; background-image: conic-gradient(#eee 25%, transparent 0 50%, #eee 0 75%, transparent 0); background-size: 20px 20px; }
img { box-sizing: border-box; width: 100%; height: 100%; padding: 24px; object-fit: contain; color: #333; }
`;

// The page of an SVG. alt is what is shown if the picture cannot be drawn.
export function svgPage(text, alt = "") {
  const escaped = String(alt).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  return `<!DOCTYPE html><html><head><meta charset="utf-8">`
    + `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">`
    + `<style>${svgCss}</style></head><body><img src="${svgDataUrl(text)}" alt="${escaped}"></body></html>`;
}
