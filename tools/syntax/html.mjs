// html.mjs: the syntax of HTML and of SVG (as XML): a scanner for the tags and the checks of what it finds.
// It looks at the syntax only (are the tags, the quotes and the ids right), never at the looks.
//
// A finding is { offset, code, message }. The codes (SH1 ...) are listed in docs/dev/rules/checks.md.

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const RAW_TAGS = new Set(["script", "style", "textarea", "title"]);
const XML_RAW_TAGS = new Set(["script", "style"]);
// Tags whose end tag may be left out in HTML.
const OPTIONAL_END = new Set(["li", "p", "dt", "dd", "tr", "td", "th", "thead", "tbody", "tfoot", "option", "optgroup", "colgroup", "html", "head", "body"]);
// A start tag of these ends an open <p>.
const ENDS_PARAGRAPH = new Set([
  "address", "article", "aside", "blockquote", "details", "div", "dl", "fieldset", "figure", "footer", "form",
  "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "main", "nav", "ol", "p", "pre", "section", "table", "ul",
]);
// A start tag (the key) ends an open tag of the list, when that one is the innermost.
const ENDS_OPEN = { li: ["li"], dt: ["dt", "dd"], dd: ["dt", "dd"], tr: ["tr", "td", "th"], td: ["td", "th"], th: ["td", "th"] };

const TAG_HEAD = /<(\/?)([A-Za-z][A-Za-z0-9-]*)/y;
const ATTRIBUTE_NAME = /[^\s"'<>/=]+/y;
const UNQUOTED_VALUE = /[^\s>]*/y;

function matchAt(regex, text, at) {
  regex.lastIndex = at;
  return regex.exec(text);
}

function isSpace(char) {
  return char === " " || char === "\n" || char === "\t" || char === "\r" || char === "\f";
}

function skipSpace(text, from) {
  let pos = from;
  for (; pos < text.length && isSpace(text[pos]); ) pos++;
  return pos;
}

// The value after "=": in quotes, or without. Returns null when a quote is not closed (and says so).
function readValue(text, from, attr, found) {
  const quote = text[from];
  if (quote === '"' || quote === "'") {
    const end = text.indexOf(quote, from + 1);
    if (end === -1) {
      found.push({ offset: attr.offset, code: "SH3", message: `attribute ${attr.name}: the quote is not closed` });
      return null;
    }
    return { value: text.slice(from + 1, end), end: end + 1 };
  }
  const value = matchAt(UNQUOTED_VALUE, text, from)[0];
  if (/["'<=`]/.test(value)) {
    found.push({ offset: attr.offset, code: "SH4", message: `attribute ${attr.name}: a value without quotes has a quote, "<", "=" or a backtick` });
  }
  return { value, end: from + value.length };
}

// The attributes of a tag, from the end of its name. closed: the ">" was found; quoteBroken: a quote was not closed.
function readAttributes(text, from, found) {
  const attrs = [];
  let pos = from;
  for (;;) {
    pos = skipSpace(text, pos);
    if (pos >= text.length) return { attrs, end: pos, closed: false, selfClose: false, quoteBroken: false };
    if (text[pos] === ">") return { attrs, end: pos + 1, closed: true, selfClose: false, quoteBroken: false };
    if (text.startsWith("/>", pos)) return { attrs, end: pos + 2, closed: true, selfClose: true, quoteBroken: false };
    const nameMatch = matchAt(ATTRIBUTE_NAME, text, pos);
    if (!nameMatch) return { attrs, end: pos, closed: false, selfClose: false, quoteBroken: false };
    const attr = { name: nameMatch[0].toLowerCase(), value: null, offset: pos };
    pos += nameMatch[0].length;
    const afterName = skipSpace(text, pos);
    if (text[afterName] === "=") {
      const read = readValue(text, skipSpace(text, afterName + 1), attr, found);
      if (read === null) return { attrs, end: text.length, closed: false, selfClose: false, quoteBroken: true };
      attr.value = read.value;
      pos = read.end;
    }
    attrs.push(attr);
  }
}

// One thing at a "<": a comment, a declaration, a tag, or just a "<" in a text.
// Returns { end, tokens } or { stop: true } when the rest of the text cannot be read.
function scanAt(text, at, found, rawTags) {
  if (text.startsWith("<!--", at)) {
    const end = text.indexOf("-->", at + 4);
    if (end === -1) {
      found.push({ offset: at, code: "SH1", message: "a comment is not closed" });
      return { stop: true };
    }
    return { end: end + 3, tokens: [] };
  }
  if (text.startsWith("<!", at) || text.startsWith("<?", at)) {
    const end = text.indexOf(">", at);
    if (end === -1) {
      found.push({ offset: at, code: "SH2", message: "a declaration is not closed" });
      return { stop: true };
    }
    return { end: end + 1, tokens: [{ type: "doctype", offset: at, text: text.slice(at, end + 1) }] };
  }
  const head = matchAt(TAG_HEAD, text, at);
  if (!head) return { end: at + 1, tokens: [] };
  const tag = head[2].toLowerCase();
  const read = readAttributes(text, at + head[0].length, found);
  if (!read.closed) {
    if (!read.quoteBroken) found.push({ offset: at, code: "SH5", message: `the tag <${tag}> is not closed with ">"` });
    return { stop: true };
  }
  const isClose = head[1] === "/";
  const tokens = [{ type: isClose ? "close" : "open", tag, attrs: read.attrs, offset: at, selfClose: read.selfClose }];
  if (isClose || read.selfClose || !rawTags.has(tag)) return { end: read.end, tokens };
  const closeTag = new RegExp(`</${tag}\\s*>`, "i").exec(text.slice(read.end));
  if (!closeTag) {
    found.push({ offset: at, code: "SH6", message: `<${tag}> is not closed` });
    return { stop: true };
  }
  const rawEnd = read.end + closeTag.index;
  tokens.push({ type: "raw", tag, offset: read.end, text: text.slice(read.end, rawEnd) });
  return { end: rawEnd, tokens };
}

// The tokens of a text: { type: "open" | "close" | "raw" | "doctype", ... }. Problems of the scanner go to `found`.
export function scanHtml(text, found, xml) {
  const rawTags = xml ? XML_RAW_TAGS : RAW_TAGS;
  const tokens = [];
  let at = 0;
  for (;;) {
    const open = text.indexOf("<", at);
    if (open === -1) return tokens;
    const result = scanAt(text, open, found, rawTags);
    if (result.stop) return tokens;
    for (const token of result.tokens) tokens.push(token);
    at = result.end;
  }
}

function isLink(attr) {
  return attr.value !== null && (attr.name === "href" || attr.name === "src");
}

// Doubled attributes, ids (doubled, empty, with a space) and the links of one start tag.
function noteAttributes(token, state, text) {
  const names = new Set();
  for (const attr of token.attrs) {
    if (names.has(attr.name)) state.found.push({ offset: attr.offset, code: "SH7", message: `<${token.tag}>: the attribute ${attr.name} is there twice` });
    names.add(attr.name);
    if (attr.name === "id" && attr.value !== null) noteId(attr, state, text);
    if (attr.name === "name" && token.tag === "a" && attr.value) state.ids.set(attr.value, attr.offset);
    if (isLink(attr)) state.links.push({ value: attr.value, kind: `${token.tag} ${attr.name}`, offset: attr.offset });
  }
}

// An id must not be empty, must not have a space, and must be the only one of its name in the file.
function noteId(attr, state, text) {
  if (attr.value === "" || /\s/.test(attr.value)) {
    state.found.push({ offset: attr.offset, code: "SH8", message: `the id "${attr.value}" is empty or has a space` });
  } else if (state.ids.has(attr.value)) {
    const first = firstLine(text, state.ids.get(attr.value));
    state.found.push({ offset: attr.offset, code: "SH9", message: `the id "${attr.value}" is there twice (first in line ${first})` });
  } else {
    state.ids.set(attr.value, attr.offset);
  }
}

function firstLine(text, offset) {
  return text.slice(0, offset).split("\n").length;
}

function topTag(stack) {
  return stack.length > 0 ? stack[stack.length - 1].tag : "";
}

// A start tag ends some open tags by itself (<li> ends an open <li>, a block ends an open <p>), in HTML only.
function closeImplied(stack, tag) {
  if (ENDS_PARAGRAPH.has(tag)) {
    for (; topTag(stack) === "p"; ) stack.pop();
  }
  const ends = ENDS_OPEN[tag];
  if (!ends) return;
  for (; ends.includes(topTag(stack)); ) stack.pop();
}

function inSvg(stack) {
  for (const item of stack) {
    if (item.tag === "svg") return true;
  }
  return false;
}

// A start tag: notes its attributes and what the page needs (title, charset), and opens it on the stack unless it has no end.
function openTag(token, state, text, xml) {
  noteAttributes(token, state, text);
  if (token.tag === "title") state.sawTitle = true;
  if (token.tag === "meta" && hasAttribute(token.attrs, "charset")) state.sawCharset = true;
  if (!xml && VOID_TAGS.has(token.tag)) return;
  if (token.selfClose) {
    if (!xml && !inSvg(state.stack)) {
      state.found.push({ offset: token.offset, code: "SH17", message: `<${token.tag}/>: in HTML the slash is ignored and the tag stays open` });
    }
    return;
  }
  if (!xml) closeImplied(state.stack, token.tag);
  state.stack.push({ tag: token.tag, offset: token.offset });
}

function hasAttribute(attrs, name) {
  for (const attr of attrs) {
    if (attr.name === name) return true;
  }
  return false;
}

// An end tag: it closes the nearest open tag of its name. Tags in between that HTML lets stay open are fine, others are named.
function closeTag(token, state, text, xml) {
  if (!xml && VOID_TAGS.has(token.tag)) {
    state.found.push({ offset: token.offset, code: "SH10", message: `</${token.tag}>: ${token.tag} has no end tag` });
    return;
  }
  let foundAt = -1;
  for (let at = state.stack.length - 1; at >= 0; at--) {
    if (state.stack[at].tag === token.tag) {
      foundAt = at;
      break;
    }
  }
  if (foundAt === -1) {
    state.found.push({ offset: token.offset, code: "SH11", message: `</${token.tag}> has no start tag` });
    return;
  }
  const line = firstLine(text, token.offset);
  for (; state.stack.length - 1 > foundAt; ) {
    const open = state.stack.pop();
    if (xml || !OPTIONAL_END.has(open.tag)) {
      state.found.push({ offset: open.offset, code: "SH12", message: `<${open.tag}> is not closed before </${token.tag}> in line ${line}` });
    }
  }
  state.stack.pop();
}

// The checks of the whole page: doctype, title and charset (HTML), the xmlns of an SVG file (xml).
function checkPage(state, tokens, xml) {
  if (xml) {
    const root = firstOpen(tokens);
    if (root && root.tag === "svg" && !hasAttribute(root.attrs, "xmlns")) {
      state.found.push({ offset: root.offset, code: "SH16", message: "<svg> has no xmlns attribute" });
    }
    return;
  }
  if (!hasHtmlDoctype(tokens)) state.found.push({ offset: 0, code: "SH13", message: "the page has no <!doctype html>" });
  if (!state.sawTitle) state.found.push({ offset: 0, code: "SH14", message: "the page has no <title>" });
  if (!state.sawCharset) state.found.push({ offset: 0, code: "SH15", message: "the page has no <meta charset>" });
}

function firstOpen(tokens) {
  for (const token of tokens) {
    if (token.type === "open") return token;
  }
  return null;
}

function hasHtmlDoctype(tokens) {
  for (const token of tokens) {
    if (token.type === "doctype" && /^<!doctype\s+html/i.test(token.text)) return true;
  }
  return false;
}

// Checks a text. options: { fragment: true } a piece of a page (no check of start and end tags, they may be in other pieces),
// { xml: true } SVG as XML, { page: true } is a whole page (without it a text with <html> is one).
// Returns { found, ids, links }: ids is a Map of the ids and anchors, links a list of { value, kind, offset }.
export function checkHtml(text, options = {}) {
  const state = { found: [], ids: new Map(), links: [], stack: [], sawTitle: false, sawCharset: false };
  const xml = options.xml === true;
  const tokens = scanHtml(text, state.found, xml);
  const fragment = options.fragment === true;
  for (const token of tokens) {
    if (token.type === "open") openTag(token, state, text, xml);
    else if (token.type === "close" && !fragment) closeTag(token, state, text, xml);
  }
  if (fragment) return { found: state.found, ids: state.ids, links: state.links };
  for (const open of state.stack) {
    if (xml || !OPTIONAL_END.has(open.tag)) state.found.push({ offset: open.offset, code: "SH12", message: `<${open.tag}> is not closed` });
  }
  const isPage = options.page === true || (options.page === undefined && /<html[\s>]/i.test(text));
  if (isPage || xml) checkPage(state, tokens, xml);
  return { found: state.found, ids: state.ids, links: state.links };
}
