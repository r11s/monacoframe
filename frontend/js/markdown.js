// markdown.js: Markdown to HTML for the preview. `marked` (frontend/vendor/markdown/marked.js, made by
// tools/build-markdown.mjs) does the work; here it is set so that the text of a file can never bring
// anything into the page: HTML in the text is shown as text. page.js removes what would load or run
// besides, and the frame of the preview has no scripts at all.
//
// Every block is put into a <div data-line="n" data-end="m"> with the lines of the text that it comes
// from (counted from 0), so that the preview can follow the editor (preview.js).

import { marked } from "../vendor/markdown/marked.js";

const escapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = text => String(text).replace(/[&<>"']/g, ch => escapes[ch]);

// The id of a heading for links to it ("#my-heading"), as GitHub makes it: lower case, letters, digits,
// "-" and "_" stay, spaces become "-", the rest goes. The same heading again gets "-1", "-2" ...
export function slug(text, seen) {
  const base = String(text).trim().toLowerCase().replace(/[^\p{L}\p{N}\p{M} _-]/gu, "").replace(/ /g, "-");
  const count = seen.get(base) || 0;
  seen.set(base, count + 1);
  return count ? `${base}-${count}` : base;
}

let seen = new Map(); // the headings of the text that is rendered now

marked.use({
  gfm: true,
  renderer: {
    // HTML in the text is text: the angle brackets show.
    html: token => escapeHtml(typeof token === "string" ? token : token.text),
    heading(token) {
      const id = slug(token.text.replace(/<[^>]*>/g, ""), seen);
      return `<h${token.depth} id="${escapeHtml(id)}">${this.parser.parseInline(token.tokens)}</h${token.depth}>\n`;
    },
  },
});

// render(text) gives the HTML of the body.
export function render(text) {
  seen = new Map();
  const tokens = marked.lexer(String(text));
  const out = [];
  let line = 0;
  for (const token of tokens) {
    const newlines = (token.raw.match(/\n/g) || []).length;
    if (token.type !== "space") {
      const list = [token];
      list.links = tokens.links;
      // A block ends before its closing blank lines: the next block starts at the line after them.
      const used = token.raw.replace(/\n+$/, "");
      const end = line + (used.match(/\n/g) || []).length + 1;
      out.push(`<div data-line="${line}" data-end="${end}">${marked.parser(list)}</div>`);
    }
    line += newlines;
  }
  return out.join("\n");
}
