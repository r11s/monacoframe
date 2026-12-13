// markdown.js: Markdown to HTML, for the preview (preview.js) and for the page that the web server
// makes of a Markdown file (web/, the same code is bundled into web/assets/md.js by
// tools/build-markdown.mjs). `marked` (frontend/vendor/markdown/marked.js) does the work.
//
// HTML in the text: without a sanitizer it is shown as text. With one (makeSanitizer, DOMPurify) a
// short list of safe tags and attributes stays, for example <p align="center"><img …></p> or
// <details>, and scripts, event attributes, styles, forms and frames are removed. page.js and the
// policy of the page remove or stop what would load or run besides.
//
// Before every block comes an empty marker <span data-line="n" data-end="m"> with the lines of the
// text that it comes from (counted from 0). The preview uses them to follow the editor, and to go
// back to the line of a block (a marker does not change the structure of the HTML in between, as a
// <div> around the block would when the text has HTML that is opened in one block and closed in
// another).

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

let seen = new Map();   // the headings of the text that is rendered now
let htmlAllowed = false; // render() with a sanitizer: HTML in the text is passed on (to be cleaned)

marked.use({
  gfm: true,
  renderer: {
    html: token => {
      const text = typeof token === "string" ? token : token.text;
      return htmlAllowed ? text : escapeHtml(text);
    },
    heading(token) {
      const id = slug(token.text.replace(/<[^>]*>/g, ""), seen);
      return `<h${token.depth} id="${escapeHtml(id)}">${this.parser.parseInline(token.tokens)}</h${token.depth}>\n`;
    },
  },
});

// What of the HTML in a Markdown text stays (the same list as in VimFrame).
export const allowedTags = ["a", "abbr", "b", "blockquote", "br", "caption", "center", "code", "dd",
  "del", "details", "div", "dl", "dt", "em", "figcaption", "figure", "h1", "h2", "h3", "h4", "h5", "h6",
  "hr", "i", "img", "input", "ins", "kbd", "li", "mark", "ol", "p", "picture", "pre", "q", "s", "samp",
  "small", "source", "span", "strong", "sub", "summary", "sup", "table", "tbody", "td", "tfoot", "th",
  "thead", "tr", "u", "ul", "var"];
export const allowedAttributes = ["align", "alt", "checked", "colspan", "data-end", "data-line", "disabled",
  "height", "href", "id", "media", "open", "rowspan", "src", "srcset", "title", "type", "valign", "width"];

// makeSanitizer(DOMPurify) gives the function html -> clean html for render().
export function makeSanitizer(DOMPurify) {
  DOMPurify.addHook("afterSanitizeAttributes", node => {
    // A page that a link opens must not know ours.
    if (node.tagName === "A") node.setAttribute("rel", "noopener noreferrer");
    // The only inputs are the check boxes of task lists, and they stay as they are.
    if (node.tagName === "INPUT") {
      node.setAttribute("type", "checkbox");
      node.setAttribute("disabled", "");
    }
  });
  return html => DOMPurify.sanitize(html, {
    ALLOWED_TAGS: allowedTags,
    ALLOWED_ATTR: allowedAttributes,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
}

// render(text, sanitize) gives the HTML of the body. sanitize: see above; without it HTML in the text
// is shown as text.
export function render(text, sanitize) {
  seen = new Map();
  htmlAllowed = typeof sanitize === "function";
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
      out.push(`<span data-line="${line}" data-end="${end}"></span>${marked.parser(list)}`);
    }
    line += newlines;
  }
  const html = out.join("\n");
  return htmlAllowed ? sanitize(html) : html;
}
