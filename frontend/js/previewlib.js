// previewlib.js: the pure parts of the preview of Markdown and HTML files (no page, so they can be
// tested with node: tools/test-logic.mjs): what kind of file it is, where a link leads, the style sheet
// of a Markdown page.

// "markdown", "html", "svg" or "" (no preview) for the name of a file.
export function kindOf(name) {
  const m = /\.([^./\\]+)$/.exec(String(name || ""));
  const ending = m ? m[1].toLowerCase() : "";
  if (ending === "md" || ending === "markdown" || ending === "mdown" || ending === "mkd") return "markdown";
  if (ending === "html" || ending === "htm" || ending === "xhtml") return "html";
  if (ending === "svg") return "svg";
  return "";
}

// The page of an SVG file: the picture fills the pane (a vector picture loses nothing), on a checkerboard
// that shows what is transparent. The picture is an <img> with the text as an address (see makePage): no
// script in it runs and it loads nothing from outside.
export const svgCss = `
html, body { height: 100%; margin: 0; }
body { background-color: #ffffff;
  background-image: conic-gradient(#e4e4e4 25%, #ffffff 0 50%, #e4e4e4 0 75%, #ffffff 0);
  background-size: 16px 16px; }
img { display: block; width: 100%; height: 100%; object-fit: contain; }
@media print { body { background: none; } @page { margin: 12mm; } }
`;

// The address of an SVG text as a picture.
export const svgAddress = text => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(String(text));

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
