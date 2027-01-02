// comments.mjs: F7, a function of some length has a comment directly above it. The comment is a line that starts
// with "//" (not a line of biome-ignore) or ends with "*/". What it says (English, what and why) is for the review.
// `export` and `async` stand in the line of `function`, so the line of `function` is the line of the declaration.

import { lineStartsOf, positionOf } from "./lexer.mjs";
import { closingParen, isPunct } from "./tokenutil.mjs";

// A function of this many lines (from `function` to its last "}") needs a comment.
export const MIN_LINES_FOR_COMMENT = 10;

// The "}" that ends the block that starts at the "{" at `open`.
function closingBrace(tokens, open) {
  let depth = 0;
  for (let at = open; at < tokens.length; at++) {
    if (isPunct(tokens[at], "{")) depth++;
    if (isPunct(tokens[at], "}")) {
      depth--;
      if (depth === 0) return at;
    }
  }
  return -1;
}

// The "{" of the body of the function at `index` (after its name and its brackets), or -1.
function bodyOpen(tokens, index) {
  const open = index + 2;
  if (!isPunct(tokens[open], "(")) return -1;
  const close = closingParen(tokens, open);
  if (close === -1 || !isPunct(tokens[close + 1], "{")) return -1;
  return close + 1;
}

// True when the line before `offset` is a comment line.
function hasCommentAbove(source, starts, offset) {
  const { line } = positionOf(starts, offset);
  if (line < 2) return false;
  const text = source.slice(starts[line - 2], starts[line - 1]).trim();
  if (text.startsWith("// biome-ignore")) return false;
  return text.startsWith("//") || text.endsWith("*/");
}

// Calls `add(token)` for every function declaration that is long enough and has no comment directly above it.
export function checkComments(tokens, source, add) {
  const starts = lineStartsOf(source);
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    if (token.type !== "name" || token.value !== "function") continue;
    const open = bodyOpen(tokens, index);
    if (open === -1) continue;
    const close = closingBrace(tokens, open);
    if (close === -1) continue;
    const firstLine = positionOf(starts, token.offset).line;
    const lastLine = positionOf(starts, tokens[close].offset).line;
    if (lastLine - firstLine + 1 < MIN_LINES_FOR_COMMENT) continue;
    if (!hasCommentAbove(source, starts, token.offset)) add(token);
  }
}
