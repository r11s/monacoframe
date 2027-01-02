// previewlib.js: the pure parts of the rendered view of Markdown and SVG files (no page, so they can be
// tested with node: tools/test-logic.mjs): what kind of file it is, where a link leads, the style sheet
// of a Markdown page, the page of a picture.

import { clamp } from "../clamp.js";
import { fill, templateText } from "./template.js";

// "markdown", "svg" or "" (no rendered view) for the name of a file. A HTML file has none: it is shown as
// source, and a page with scripts is for the browser (View > Open in Browser).
export function kindOf(name) {
  const extension = /\.([^./\\]+)$/.exec(String(name || ""));
  const ending = extension ? extension[1].toLowerCase() : "";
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
  const absolute = parts[0] === ""; // "/home/..." (the first part is empty)
  parts.pop(); // the name of the file: the folder remains
  const walk = [];
  if (!plain.startsWith("/")) {
    for (const part of parts) {
      if (part !== "") walk.push(part);
    }
  }
  for (const part of plain.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") walk.pop();
    else walk.push(part);
  }
  const joined = walk.join(separator);
  if (drive) return { type: "file", path: drive + separator + joined };
  return { type: "file", path: (absolute || plain.startsWith("/") ? separator : "") + joined };
}

// The style sheet of a Markdown page (frontend/templates/markdown.css). colors: { bg, fg, bar, line, link } (hex texts),
// fontSize in px.
export function markdownCss(colors, fontSize) {
  const size = clamp(Number(fontSize) || 14, 8, 40);
  const scheme = isDark(colors.bg) ? "dark" : "light";
  return fill(templateText("markdown.css"), { scheme, bg: colors.bg, fg: colors.fg, line: colors.line, bar: colors.bar, link: colors.link, size });
}

// The rules for the printer: black on white, whatever the colors on the screen are, and no page break in
// the middle of a block where it can be avoided (frontend/templates/print.css). Pages that are made to be printed: web/
// and export.js.
export function printCss() {
  return templateText("print.css");
}

// Is a color (hex text) dark? For the color scheme of the frame (scroll bars, form parts).
export function isDark(hex) {
  const digits = /^#([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!digits) return false;
  const n = Number(`0x${digits[1]}`);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 128;
}

// liveLinks: the page of prepare() (page.js) has no real links, its links keep their address in data-href
// for the preview to follow. A page that is shown in the browser (Help > Manual, View > Show as HTML) has
// no program for that, so the links to a place in the page and to the web are made real links again; the
// web ones open in a new tab. Other links (files that are not there) stay as they are.
export function liveLinks(page) {
  function live(whole, target) {
    if (target.startsWith("#")) return ` href="${target}"`;
    if (/^https?:\/\//i.test(target)) return ` href="${target}" target="_blank"`;
    return whole;
  }
  return page.replace(/ data-link="" data-href="([^"]*)"/g, live);
}

// --- SVG ---

// The text as an address with its content (data:image/svg+xml;base64,...). A picture that is shown by <img> from such
// an address can run no script and load nothing, whatever the file says.
export function svgDataUrl(text) {
  const bytes = new TextEncoder().encode(String(text));
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const encoded = btoa(binary);
  return `data:image/svg+xml;base64,${encoded}`;
}

// The style sheet of the page of an SVG (frontend/templates/svg.css): the picture fills the window and keeps its shape, on
// a light check pattern (the colors of a picture are made for a light ground, and "currentColor" is black in an <img>).
export function svgCss() {
  return templateText("svg.css");
}

const altEscapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

function altEscape(char) {
  return altEscapes[char];
}

// The page of an SVG. alt is what is shown if the picture cannot be drawn.
export function svgPage(text, alt = "") {
  const escaped = String(alt).replace(/[&<>"]/g, altEscape);
  const address = svgDataUrl(text);
  const style = svgCss();
  return [
    `<!DOCTYPE html><html><head><meta charset="utf-8">`,
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">`,
    `<style>${style}</style></head><body><img src="${address}" alt="${escaped}"></body></html>`,
  ].join("");
}
