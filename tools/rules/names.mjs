// names.mjs: rule F6 (names are written out). declaredNames() finds the names that the code declares (const, let, var,
// functions, parameters, methods, catch); checkNames() says which of them are too short.

import { closingParen, isKeyword, isName, isPunct } from "./tokenutil.mjs";

// Names of one or two letters that are fine: counters (i, j, k, n), coordinates (x, y), short words (id, at, ui) and the
// two helpers that the whole window uses: t() gives a text (i18n.js) and $() finds an element by its id (app/state.js).
export const SHORT_NAMES = new Set(["i", "j", "k", "n", "x", "y", "id", "at", "ui", "t", "$"]);

// Where an expression that starts at `start` ends: the index of the "," ";" ")" "]" "}" that stands outside of every bracket.
function endOfExpression(tokens, start) {
  let depth = 0;
  for (let at = start; at < tokens.length; at++) {
    const token = tokens[at];
    if (token.type === "punct" && (token.value === "(" || token.value === "[" || token.value === "{")) depth++;
    if (token.type === "punct" && (token.value === ")" || token.value === "]" || token.value === "}")) {
      if (depth === 0) return at;
      depth--;
    }
    if (depth === 0 && token.type === "punct" && (token.value === "," || token.value === ";")) return at;
  }
  return tokens.length;
}

// The names that a pattern at `start` declares (a name, [a, b], { a, b: c, ...d }) are added to `names`.
// Gives the index after the pattern.
function readPattern(tokens, start, names) {
  const token = tokens[start];
  if (token === undefined) return start;
  if (token.type === "name") {
    names.push(token);
    return start + 1;
  }
  const closing = isPunct(token, "[") ? "]" : "}";
  if (!isPunct(token, "[") && !isPunct(token, "{")) return start + 1;
  let at = start + 1;
  for (; at < tokens.length && !isPunct(tokens[at], closing); ) {
    if (isPunct(tokens[at], ",")) {
      at++;
    } else if (isPunct(tokens[at], "...")) {
      at = readPattern(tokens, at + 1, names);
    } else if (closing === "}") {
      at = readObjectEntry(tokens, at, names);
    } else {
      at = readPattern(tokens, at, names);
    }
    if (isPunct(tokens[at], "=")) at = endOfExpression(tokens, at + 1);
  }
  return at + 1;
}

// One entry of { ... } in a pattern: key, key: pattern, [computed]: pattern.
function readObjectEntry(tokens, start, names) {
  let at = start;
  if (isPunct(tokens[at], "[")) {
    at = endOfExpression(tokens, at + 1) + 1;
  } else {
    at++;
  }
  if (isPunct(tokens[at], ":")) return readPattern(tokens, at + 1, names);
  if (tokens[start].type === "name") names.push(tokens[start]);
  return at;
}

// The names in the list of parameters that starts at the "(" at `open`.
function readParameters(tokens, open, names) {
  let at = open + 1;
  for (; at < tokens.length && !isPunct(tokens[at], ")"); ) {
    // A "," or a "..." gives no name; readPattern steps over it.
    at = readPattern(tokens, at, names);
    if (isPunct(tokens[at], "=")) at = endOfExpression(tokens, at + 1);
  }
  return at;
}

const NOT_A_METHOD = new Set(["if", "for", "while", "switch", "catch", "with", "function", "return", "typeof", "await", "new"]);

// The name at `index` with "(" after it is the head of a method in an object: { run() { ... } }.
function isMethodHead(tokens, index) {
  const token = tokens[index];
  if (token.type !== "name" || NOT_A_METHOD.has(token.value) || !isPunct(tokens[index + 1], "(")) return false;
  let before = tokens[index - 1];
  if (isName(before, "async") || isName(before, "get") || isName(before, "set")) before = tokens[index - 2];
  if (!isPunct(before, "{") && !isPunct(before, ",")) return false;
  const close = closingParen(tokens, index + 1);
  return close !== -1 && isPunct(tokens[close + 1], "{");
}

// Every name that the code declares: const, let, var, functions and their parameters, methods, catch (name).
export function declaredNames(tokens) {
  const names = [];
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index];
    if (token.type !== "name" || !isKeyword(tokens, index)) continue;
    if (token.value === "const" || token.value === "let" || token.value === "var") {
      let at = readPattern(tokens, index + 1, names);
      for (; isPunct(tokens[at], "=") || isPunct(tokens[at], ","); ) {
        if (isPunct(tokens[at], "=")) at = endOfExpression(tokens, at + 1);
        if (isPunct(tokens[at], ",")) at = readPattern(tokens, at + 1, names);
      }
    } else if (token.value === "function") {
      let at = index + 1;
      if (isPunct(tokens[at], "*")) at++;
      if (tokens[at] !== undefined && tokens[at].type === "name") {
        names.push(tokens[at]);
        at++;
      }
      if (isPunct(tokens[at], "(")) readParameters(tokens, at, names);
    } else if (token.value === "catch" && isPunct(tokens[index + 1], "(")) {
      readParameters(tokens, index + 1, names);
    }
  }
  for (let index = 0; index < tokens.length; index++) {
    if (isMethodHead(tokens, index)) readParameters(tokens, index + 1, names);
  }
  return names;
}

// F6: a declared name of one or two letters that is not in SHORT_NAMES. `add` puts a violation in the list.
export function checkNames(tokens, add) {
  for (const token of declaredNames(tokens)) {
    if (token.value.length < 3 && !SHORT_NAMES.has(token.value)) add("F6", token);
  }
}
