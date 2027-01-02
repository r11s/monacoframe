// tokenutil.mjs: small questions about the tokens of lexer.mjs, used by the rules (rules.mjs) and by the names (names.mjs).

export function isPunct(token, value) {
  return token !== undefined && token.type === "punct" && token.value === value;
}

export function isName(token, value) {
  return token !== undefined && token.type === "name" && token.value === value;
}

export function isText(token) {
  return token !== undefined && (token.type === "string" || token.type === "template");
}

export function isAccess(token) {
  return isPunct(token, ".") || isPunct(token, "?.");
}

// The name is a key of an object ({ class: 1 }), not the keyword.
export function isKey(tokens, index) {
  const before = tokens[index - 1];
  return isPunct(tokens[index + 1], ":") && (isPunct(before, "{") || isPunct(before, ","));
}

// The keyword at `index` is used as a keyword (not as the name of a property or a key).
export function isKeyword(tokens, index) {
  return !isAccess(tokens[index - 1]) && !isKey(tokens, index);
}

// Index of the ")" that closes the "(" at `open`, or -1.
export function closingParen(tokens, open) {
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
