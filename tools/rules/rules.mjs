// rules.mjs: the rules of docs/dev/rules/ that Biome does not know. checkSource() takes the text of a file and gives a
// list of { rule, message, offset }. There is no way to switch a rule off in the code: a rule that does not fit is
// changed in the documents.

import { tokenize } from "./lexer.mjs";

export const MESSAGES = {
  F1: "a function has a name: function name() { ... } (no arrow, no function without a name)",
  F5: "no class, no this, no super",
  L2: "only for loops: no while, do, for...in, and no forEach, map, filter, find, some, every, reduce",
  E3: "no .then, .catch, .finally: use async function and await",
  T1: "text is built with a template, not with +",
  T2: "inside ${...} only a name or a simple access (a.b, a[i]); calculate first and give it a name",
  T4: "only === and !==",
  T5: "const or let, never var",
};

// Methods that take a function and loop (L2) or chain (E3).
const LOOP_METHODS = new Set([
  "forEach", "map", "filter", "find", "findIndex", "findLast", "findLastIndex", "some", "every", "reduce", "reduceRight",
  "flatMap",
]);
const CHAIN_METHODS = new Set(["then", "catch", "finally"]);

// Names that make an expression more than a name.
const OPERATOR_WORDS = new Set([
  "typeof", "await", "new", "void", "delete", "in", "instanceof", "function", "class", "yield", "async",
]);

function isPunct(token, value) {
  return token !== undefined && token.type === "punct" && token.value === value;
}

function isName(token, value) {
  return token !== undefined && token.type === "name" && token.value === value;
}

function isText(token) {
  return token !== undefined && (token.type === "string" || token.type === "template");
}

function isAccess(token) {
  return isPunct(token, ".") || isPunct(token, "?.");
}

// The name is a key of an object ({ class: 1 }), not the keyword.
function isKey(tokens, index) {
  const before = tokens[index - 1];
  return isPunct(tokens[index + 1], ":") && (isPunct(before, "{") || isPunct(before, ","));
}

// The keyword at `index` is used as a keyword (not as the name of a property or a key).
function isKeyword(tokens, index) {
  return !isAccess(tokens[index - 1]) && !isKey(tokens, index);
}

// Index of the ")" that closes the "(" at `open`, or -1.
function closingParen(tokens, open) {
  let depth = 0;
  for (let at = open; at < tokens.length; at++) {
    if (isPunct(tokens[at], "(")) depth++;
    if (isPunct(tokens[at], ")")) {
      depth--;
      if (depth === 0) return at;
    }
  }
  return -1;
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

function checkTokens(tokens, found) {
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    const next = tokens[index + 1];
    const before = tokens[index - 1];

    if (token.type === "template") {
      for (const expr of token.exprs) {
        if (!isSimpleAccess(expr)) add(found, "T2", expr.length > 0 ? expr[0] : token);
        checkTokens(expr, found);
      }
      continue;
    }

    if (token.type === "punct") {
      if (token.value === "=>") add(found, "F1", token);
      if (token.value === "==" || token.value === "!=") add(found, "T4", token);
      const textAfter = isText(next) && !isAccess(tokens[index + 2]) && !isPunct(tokens[index + 2], "[");
      if (token.value === "+" && (isText(before) || textAfter)) add(found, "T1", token);
      if (token.value === "+=" && textAfter) add(found, "T1", token);
      continue;
    }

    if (token.type !== "name") continue;

    if (isAccess(before) && isPunct(next, "(")) {
      if (LOOP_METHODS.has(token.value)) add(found, "L2", token);
      if (CHAIN_METHODS.has(token.value)) add(found, "E3", token);
      continue;
    }

    if (!isKeyword(tokens, index)) continue;

    if (token.value === "function" && (isPunct(next, "(") || (isPunct(next, "*") && isPunct(tokens[index + 2], "(")))) {
      add(found, "F1", token);
    }
    if (token.value === "class" || token.value === "this" || token.value === "super") add(found, "F5", token);
    if (token.value === "do" || (token.value === "while" && !endsDoWhile(tokens, index))) add(found, "L2", token);
    if (token.value === "for" && isForIn(tokens, index)) add(found, "L2", token);
    if (token.value === "var" && next !== undefined && next.type === "name") add(found, "T5", token);
  }
}

function byOffset(a, b) {
  return a.offset - b.offset;
}

export function checkSource(source) {
  const found = [];
  checkTokens(tokenize(source), found);
  found.sort(byOffset);
  return found;
}
