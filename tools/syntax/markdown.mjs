// markdown.mjs: the syntax of Markdown, read with the same `marked` and the same heading ids as the app
// (frontend/js/preview/markdown.js). Checked: code fences, links and anchors, reference links, the cells of tables and
// the HTML inside the text (only what is inside one piece of HTML). Syntax only, never the looks.

import { marked } from "../../frontend/vendor/markdown/marked.js";
import { slug } from "../../frontend/js/preview/markdown.js";
import { lineStartsOf } from "../rules/lexer.mjs";
import { checkHtml } from "./html.mjs";

const REFERENCE_LINK = /\[[^\]\n]+\]\[[^\]\n]*\]/;
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

// The ids of the headings, the same as the app makes them (the same heading twice gets -1, -2 ...).
export function headingIds(text) {
  const seen = new Map();
  const ids = new Set();
  for (const token of marked.lexer(text)) {
    if (token.type === "heading") ids.add(slug(token.text.replace(/<[^>]*>/g, ""), seen));
  }
  return ids;
}

// A fence that is opened and not closed: the offset of its line, or -1.
function unclosedFence(text) {
  const starts = lineStartsOf(text);
  const lines = text.split("\n");
  let open = null;
  for (let index = 0; index < lines.length; index++) {
    const match = FENCE.exec(lines[index]);
    if (!match) continue;
    if (open === null) {
      open = { char: match[1][0], size: match[1].length, offset: starts[index] };
    } else if (match[1][0] === open.char && match[1].length >= open.size && match[2].trim() === "") {
      open = null;
    }
  }
  return open === null ? -1 : open.offset;
}

// The number of cells of a line of a table: the "|" that is not escaped ends a cell.
function cellsOf(line) {
  const inner = line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "");
  return inner.split(/(?<!\\)\|/).length;
}

// Every row of a table has as many cells as its header, or the row is named.
function checkTable(token, at, text, found) {
  const header = cellsOf(token.raw.split("\n")[0]);
  const lines = token.raw.split("\n");
  let offset = at;
  for (const line of lines) {
    const cells = cellsOf(line);
    if (line.trim() !== "" && cells !== header) {
      found.push({ offset, code: "SM3", message: `a row of the table has ${cells} cells, the header has ${header}` });
    }
    offset += line.length + 1;
  }
}

// Every piece of HTML of the text is checked alone, and its links are collected.
function checkHtmlToken(token, at, state) {
  const result = checkHtml(token.raw, { fragment: true });
  for (const item of result.found) state.found.push({ offset: at + item.offset, code: item.code, message: item.message });
  for (const link of result.links) state.links.push({ value: link.value, kind: link.kind, offset: at + link.offset });
}

function checkToken(token, at, state) {
  if (token.type === "html") checkHtmlToken(token, at, state);
  if (token.type === "link" || token.type === "image") state.links.push({ value: token.href, kind: token.type, offset: at });
  if (token.type === "table") checkTable(token, at, state.text, state.found);
  if (token.type === "text" && !token.tokens && REFERENCE_LINK.test(token.raw)) {
    const match = REFERENCE_LINK.exec(token.raw);
    state.found.push({ offset: at, code: "SM2", message: `a reference link without its definition: ${match[0]}` });
  }
}

// The lists of tokens inside a token: its own tokens, the items of a list, the cells of a table.
function tokensBelow(token) {
  const below = [];
  if (token.tokens) below.push(token.tokens);
  if (token.items) below.push(token.items);
  if (token.type === "table") {
    for (const row of token.rows) {
      for (const cell of row) below.push(cell.tokens);
    }
    for (const cell of token.header) below.push(cell.tokens);
  }
  return below;
}

// Walks the tokens in the order of the text; `from` is where the search for the raw text of a token starts.
function walk(tokens, from, state) {
  let cursor = from;
  for (const token of tokens) {
    const found = state.text.indexOf(token.raw, cursor);
    const at = found === -1 ? cursor : found;
    checkToken(token, at, state);
    for (const list of tokensBelow(token)) walk(list, at, state);
    if (found !== -1) cursor = at + token.raw.length;
  }
}

// Checks a Markdown text. Returns { found, ids, links } like checkHtml.
export function checkMarkdown(text) {
  const state = { text, found: [], links: [] };
  const fence = unclosedFence(text);
  if (fence !== -1) state.found.push({ offset: fence, code: "SM1", message: "a code fence is not closed" });
  walk(marked.lexer(text), 0, state);
  return { found: state.found, ids: headingIds(text), links: state.links };
}
