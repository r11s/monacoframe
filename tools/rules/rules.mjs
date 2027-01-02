// rules.mjs: the rules of docs/dev/rules/ that Biome does not know. checkSource() takes the text of a file and gives a
// list of { rule, message, offset }. There is no way to switch a rule off in the code: a rule that does not fit is
// changed in the documents.

import { checkComments } from "./comments.mjs";
import { tokenize } from "./lexer.mjs";
import { checkNames } from "./names.mjs";
import { closingParen, isAccess, isKeyword, isName, isPunct, isText } from "./tokenutil.mjs";

export const MESSAGES = {
  F1: "a function has a name: function name() { ... } (no arrow, no function without a name)",
  F5: "no class, no this, no super",
  F7: "a function of 10 lines or more has a comment directly above it: one sentence, in English, what it does and why",
  F6: "a name has at least three letters (short names that are fine: see SHORT_NAMES in tools/rules/names.mjs)",
  L2: "only for loops: no while, do, for...in, and no forEach, map, filter, find, some, every, reduce",
  E3: "no .then, .catch, .finally: use async function and await",
  E4: "a catch that does nothing says why: catch { /* why */ }",
  T1: "text is built with a template, not with +",
  T2: "inside ${...} only a name or a simple access (a.b, a[i]); calculate first and give it a name",
  T4: "only === and !==",
  T5: "const or let, never var",
  T8: "text to number with Number(...): no parseInt, no parseFloat, no unary +",
  T9: "HTML or CSS of more than 8 lines is a file in frontend/templates/ (template.js), not a text in the code",
};

// Rules that are advice: they are shown, but they do not stop the check (docs/dev/rules/README.md).
export const ADVICE = new Set(["F6", "F7", "T2"]);

// Methods that take a function and loop (L2) or chain (E3).
const LOOP_METHODS = new Set([
  "forEach", "map", "filter", "find", "findIndex", "findLast", "findLastIndex", "some", "every", "reduce", "reduceRight",
  "flatMap",
]);
const CHAIN_METHODS = new Set(["then", "catch", "finally"]);
const PARSE_FUNCTIONS = new Set(["parseInt", "parseFloat"]);

// A text of more lines than this that holds HTML or CSS belongs in a file (T9).
const MAX_MARKUP_LINES = 8;
const HTML_TAG = /<[a-z!/]/i;
const CSS_BLOCK = /\{[^{}]*:[^{}]*;[^{}]*\}/;

// Names that make an expression more than a name.
const OPERATOR_WORDS = new Set([
  "typeof", "await", "new", "void", "delete", "in", "instanceof", "function", "class", "yield", "async",
]);

// After these names comes what they work on: a + after them is no sum.
const BEFORE_OPERAND = new Set([...OPERATOR_WORDS, "return", "case", "throw", "else", "do"]);

// A value ends at the token: a + after it is a sum. After anything else (an operator, "(", "return") the + is a
// sign that turns what follows into a number.
function endsValue(token) {
  if (token === undefined) return false;
  if (token.type === "punct") return token.value === ")" || token.value === "]" || token.value === "}";
  if (token.type === "name") return !BEFORE_OPERAND.has(token.value);
  return true;
}

// for (... in ...): the name "in" stands directly in the brackets of the for.
function isForIn(tokens, index) {
  const open = index + 1;
  if (!isPunct(tokens[open], "(")) return false;
  const close = closingParen(tokens, open);
  let depth = 0;
  for (let at = open; at < close; at++) {
    const token = tokens[at];
    if (token.type === "punct" && (token.value === "(" || token.value === "[" || token.value === "{")) depth++;
    if (token.type === "punct" && (token.value === ")" || token.value === "]" || token.value === "}")) depth--;
    if (depth === 1 && isName(token, "in")) return true;
  }
  return false;
}

// The "while" at `index` ends a do ... while: the "}" before it closes a block that a "do" opened.
function endsDoWhile(tokens, index) {
  if (!isPunct(tokens[index - 1], "}")) return false;
  let depth = 0;
  for (let at = index - 1; at >= 0; at--) {
    if (isPunct(tokens[at], "}")) depth++;
    if (isPunct(tokens[at], "{")) {
      depth--;
      if (depth === 0) return isName(tokens[at - 1], "do");
    }
  }
  return false;
}

// ${...} holds only a name, with .name, ?.name and [name] or [number] after it.
function isSimpleAccess(tokens) {
  if (tokens.length === 0) return false;
  if (tokens[0].type !== "name" || OPERATOR_WORDS.has(tokens[0].value)) return false;
  let at = 1;
  for (; at < tokens.length; ) {
    if (isAccess(tokens[at]) && tokens[at + 1] !== undefined && tokens[at + 1].type === "name") {
      at += 2;
    } else if (isPunct(tokens[at], "[") && isPunct(tokens[at + 2], "]") && tokens[at + 1] !== undefined &&
      (tokens[at + 1].type === "name" || tokens[at + 1].type === "number")) {
      at += 3;
    } else {
      return false;
    }
  }
  return true;
}

function add(found, rule, token) {
  found.push({ rule, message: MESSAGES[rule], offset: token.offset });
}

// An empty block after catch has no comment in it: nothing but blanks between the two brackets.
function isEmptyCatch(tokens, index, source) {
  let at = index + 1;
  if (isPunct(tokens[at], "(")) {
    const close = closingParen(tokens, at);
    if (close === -1) return false;
    at = close + 1;
  }
  if (!isPunct(tokens[at], "{") || !isPunct(tokens[at + 1], "}")) return false;
  return source.slice(tokens[at].offset + 1, tokens[at + 1].offset).trim() === "";
}

// A template (a text with ${...} or in backticks) of more than MAX_MARKUP_LINES lines that holds a tag or a block of CSS.
function isLongMarkup(token) {
  if (token.value.split("\n").length <= MAX_MARKUP_LINES) return false;
  return HTML_TAG.test(token.value) || CSS_BLOCK.test(token.value);
}

// Goes through the tokens and notes every violation that the tokens show; the ${...} of a template are checked the same way.
function checkTokens(tokens, found, source) {
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    const next = tokens[index + 1];
    const before = tokens[index - 1];

    if (token.type === "template") {
      if (isLongMarkup(token)) add(found, "T9", token);
      for (const expr of token.exprs) {
        if (!isSimpleAccess(expr)) add(found, "T2", expr.length > 0 ? expr[0] : token);
        checkTokens(expr, found, source);
      }
      continue;
    }

    if (token.type === "punct") {
      if (token.value === "=>") add(found, "F1", token);
      if (token.value === "==" || token.value === "!=") add(found, "T4", token);
      const textAfter = isText(next) && !isAccess(tokens[index + 2]) && !isPunct(tokens[index + 2], "[");
      if (token.value === "+" && !endsValue(before)) add(found, "T8", token);
      else if (token.value === "+" && (isText(before) || textAfter)) add(found, "T1", token);
      if (token.value === "+=" && textAfter) add(found, "T1", token);
      continue;
    }

    if (token.type !== "name") continue;

    if (PARSE_FUNCTIONS.has(token.value) && isPunct(next, "(")) add(found, "T8", token);

    if (isAccess(before) && isPunct(next, "(")) {
      if (LOOP_METHODS.has(token.value)) add(found, "L2", token);
      if (CHAIN_METHODS.has(token.value)) add(found, "E3", token);
      continue;
    }

    if (!isKeyword(tokens, index)) continue;

    if (token.value === "catch" && isEmptyCatch(tokens, index, source)) add(found, "E4", token);
    if (token.value === "function" && (isPunct(next, "(") || (isPunct(next, "*") && isPunct(tokens[index + 2], "(")))) {
      add(found, "F1", token);
    }
    if (token.value === "class" || token.value === "this" || token.value === "super") add(found, "F5", token);
    if (token.value === "do" || (token.value === "while" && !endsDoWhile(tokens, index))) add(found, "L2", token);
    if (token.value === "for" && isForIn(tokens, index)) add(found, "L2", token);
    if (token.value === "var" && next !== undefined && next.type === "name") add(found, "T5", token);
  }
}

function byOffset(first, second) {
  return first.offset - second.offset;
}

export function checkSource(source) {
  const found = [];
  const tokens = tokenize(source);
  checkTokens(tokens, found, source);
  checkNames(tokens, function addName(rule, token) { add(found, rule, token); });
  checkComments(tokens, source, function addComment(token) { add(found, "F7", token); });
  found.sort(byOffset);
  return found;
}
