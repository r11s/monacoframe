// markdown.js: Markdown to HTML, for the preview (preview.js) and for the page that the web server
// makes of a Markdown file (internal/web/, the same code is bundled into internal/web/assets/md.js by
// tools/build-markdown.mjs). `marked` (frontend/vendor/markdown/marked.js) does the work.
//
// HTML in the text: without a sanitizer it is shown as text. With one (makeSanitizer, DOMPurify) a
// short list of safe tags and attributes stays, for example <p align="center"><img …></p> or
// <details>, and scripts, event attributes, styles, forms and frames are removed. page.js and the
// policy of the page remove or stop what would load or run besides.
//
// Front matter (the block of fields at the top of a file of Hugo, Jekyll ...: --- YAML ---, +++ TOML +++ or a JSON
// object) is no text of the page. It is shown as a folded box before the text (frontMatter, render).
//
// Before every block comes an empty marker <span data-line="n" data-end="m"> with the lines of the
// text that it comes from (counted from 0). The preview uses them to follow the editor, and to go
// back to the line of a block (a marker does not change the structure of the HTML in between, as a
// <div> around the block would when the text has HTML that is opened in one block and closed in
// another).

import { marked } from "../../vendor/markdown/marked.js";

const escapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeChar(char) {
  return escapes[char];
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, escapeChar);
}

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
    html(token) {
      const text = typeof token === "string" ? token : token.text;
      return htmlAllowed ? text : escapeHtml(text);
    },
    heading(token) {
      const id = slug(token.text.replace(/<[^>]*>/g, ""), seen);
      const safeId = escapeHtml(id);
      const inner = marked.Parser.parseInline(token.tokens);
      return `<h${token.depth} id="${safeId}">${inner}</h${token.depth}>\n`;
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
  function afterAttributes(node) {
    // A page that a link opens must not know ours.
    if (node.tagName === "A") node.setAttribute("rel", "noopener noreferrer");
    // The only inputs are the check boxes of task lists, and they stay as they are.
    if (node.tagName === "INPUT") {
      node.setAttribute("type", "checkbox");
      node.setAttribute("disabled", "");
    }
  }
  function sanitize(html) {
    return DOMPurify.sanitize(html, {
      ALLOWED_TAGS: allowedTags,
      ALLOWED_ATTR: allowedAttributes,
      ALLOW_DATA_ATTR: false,
      ALLOW_ARIA_ATTR: false,
    });
  }
  DOMPurify.addHook("afterSanitizeAttributes", afterAttributes);
  return sanitize;
}

// frontMatter(text) finds the block of fields at the very start of the text: { kind: "yaml" | "toml" | "json",
// inner (the text between the lines of the markers), lines (the lines it takes, counted from the line of the first
// marker to the closing marker line), rest (the text after it) }, or null. The first line must be exactly "---" or
// "+++" (or "{" for JSON) and a closing line must follow: otherwise it is no front matter and the text stays as it is
// (a "---" at the top that is only a line, or a block that is never closed, is text). A JSON block must be valid JSON.
export function frontMatter(text) {
  const source = String(text).replace(/\r\n?/g, "\n").replace(/^\uFEFF/, "");
  const open = /^(---|\+\+\+|\{)[ \t]*\n/.exec(source);
  if (!open) return null;
  const marker = open[1];
  const closing = marker === "---" ? /\n(?:---|\.\.\.)[ \t]*(?:\n|$)/ : marker === "+++" ? /\n\+\+\+[ \t]*(?:\n|$)/ : /\n\}[ \t]*(?:\n|$)/;
  const from = open[0].length - 1; // the line break after the first marker may be the one before the closing line
  const found = closing.exec(source.slice(from));
  if (!found) return null;
  const endAt = from + found.index + found[0].length;
  const innerEnd = from + found.index;
  const inner = source.slice(open[0].length, innerEnd < open[0].length ? open[0].length : innerEnd);
  if (marker === "{") {
    try { JSON.parse(source.slice(0, innerEnd + 2).replace(/\n$/, "")); } catch { return null; }
  }
  const kind = marker === "---" ? "yaml" : marker === "+++" ? "toml" : "json";
  const consumed = source.slice(0, endAt);
  return { kind, inner: marker === "{" ? source.slice(0, innerEnd + 2).replace(/\n$/, "") : inner, lines: (consumed.match(/\n/g) || []).length, rest: source.slice(endAt) };
}

// The title in a front matter, or "".
function frontTitle(front) {
  let title = "";
  if (front.kind === "json") {
    try { title = String(JSON.parse(front.inner).title ?? ""); } catch { title = ""; }
  } else {
    const titleLine = /^title[ \t]*[:=][ \t]*(.*?)[ \t]*$/m.exec(front.inner);
    if (titleLine) title = titleLine[1].replace(/^(["'])(.*)\1$/, "$2");
  }
  return title.trim().slice(0, 120);
}

// render(text, sanitize) gives the HTML of the body. sanitize: see above; without it HTML in the text
// is shown as text.
export function render(text, sanitize) {
  seen = new Map();
  htmlAllowed = typeof sanitize === "function";
  // The front matter is cut out; its lines stay as empty lines, so that the blocks keep their numbers.
  const front = frontMatter(text);
  const body = front ? "\n".repeat(front.lines) + front.rest : String(text);
  const tokens = marked.lexer(body);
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
      const block = marked.parser(list);
      out.push(`<span data-line="${line}" data-end="${end}"></span>${block}`);
    }
    line += newlines;
  }
  const html = out.join("\n");
  const rendered = htmlAllowed ? sanitize(html) : html;
  if (!front) return rendered;
  // The box is made here from escaped text, so it needs no cleaning; the class is for the style sheet.
  const title = frontTitle(front);
  const safeTitle = escapeHtml(title);
  const titleText = title ? ` · ${safeTitle}` : "";
  const safeInner = escapeHtml(front.inner);
  const box = [
    `<span data-line="0" data-end="${front.lines}"></span><details class="front-matter"><summary>Front Matter`,
    `${titleText}</summary><pre>${safeInner}</pre></details>\n`,
  ].join("");
  return box + rendered;
}
