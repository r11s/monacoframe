// lexer.mjs: cuts the text of a JavaScript file into tokens. It is not a parser; it knows enough for the rules of
// docs/dev/rules/ (where are the names, the strings, the templates, the regular expressions).
//
// A token is { type, value, offset }. type is one of
//   "name"      a name or a keyword (value: the text)
//   "number"    a number
//   "string"    a string in quotes
//   "template"  a text in backticks; exprs is a list with the tokens of every ${...} in it
//   "regex"     a regular expression
//   "punct"     an operator or a bracket (value: the text, "=>" and "?." are one token)

const PUNCTUATORS = [
  ">>>=", "...", "===", "!==", "**=", "<<=", ">>=", ">>>", "&&=", "||=", "??=", "=>", "==", "!=", "<=", ">=",
  "&&", "||", "??", "?.", "++", "--", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<", ">>", "**",
];

// After one of these names a "/" starts a regular expression, not a division.
const NAMES_BEFORE_REGEX = new Set([
  "return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do", "else", "yield", "await",
]);

const NUMBER = /(0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(\d[\d_]*\.?[\d_]*|\.\d[\d_]*)([eE][+-]?\d+)?)n?/y;
const NAME = /[A-Za-z_$#\u0080-\uffff][\w$\u0080-\uffff]*/y;

function byLengthDescending(first, second) {
  return second.length - first.length;
}
PUNCTUATORS.sort(byLengthDescending);

// The position of every line start, to turn an offset into a line and a column.
export function lineStartsOf(source) {
  const starts = [0];
  for (let at = 0; at < source.length; at++) {
    if (source[at] === "\n") starts.push(at + 1);
  }
  return starts;
}

// The line and column (both from 1) of an offset, found by halving the list of the line starts.
export function positionOf(starts, offset) {
  let low = 0;
  let high = starts.length - 1;
  for (; low < high; ) {
    const middle = Math.ceil((low + high) / 2);
    if (starts[middle] <= offset) low = middle;
    else high = middle - 1;
  }
  return { line: low + 1, column: offset - starts[low] + 1 };
}

// Moves `state.at` over blanks and comments, so that the next token starts at a token.
function skipSpaceAndComments(state) {
  const source = state.source;
  for (; state.at < source.length; ) {
    const char = source[state.at];
    if (char === " " || char === "\t" || char === "\n" || char === "\r" || char === "\u00a0" || char === "\ufeff") {
      state.at++;
    } else if (char === "/" && source[state.at + 1] === "/") {
      const end = source.indexOf("\n", state.at);
      state.at = end === -1 ? source.length : end;
    } else if (char === "/" && source[state.at + 1] === "*") {
      const end = source.indexOf("*/", state.at + 2);
      state.at = end === -1 ? source.length : end + 2;
    } else {
      return;
    }
  }
}

// Reads a string in quotes; a backslash takes the next character with it.
function readString(state) {
  const source = state.source;
  const quote = source[state.at];
  const start = state.at;
  state.at++;
  for (; state.at < source.length; ) {
    const char = source[state.at];
    if (char === "\\") state.at += 2;
    else if (char === quote) {
      state.at++;
      break;
    } else if (char === "\n") break;
    else state.at++;
  }
  return { type: "string", value: source.slice(start, state.at), offset: start };
}

// Reads a template (a text in backticks): its tokens are kept for every ${...} in it, and the text between stays one token.
function readTemplate(state) {
  const source = state.source;
  const start = state.at;
  const exprs = [];
  state.at++;
  for (; state.at < source.length; ) {
    const char = source[state.at];
    if (char === "\\") {
      state.at += 2;
    } else if (char === "`") {
      state.at++;
      break;
    } else if (char === "$" && source[state.at + 1] === "{") {
      state.at += 2;
      exprs.push(readTokens(state, true));
    } else {
      state.at++;
    }
  }
  return { type: "template", value: source.slice(start, state.at), offset: start, exprs };
}

// A "/" at `at` is the start of a regular expression: the end of it, or -1 if the line ends first.
function regexEnd(source, at) {
  let inClass = false;
  for (let pos = at + 1; pos < source.length; pos++) {
    const char = source[pos];
    if (char === "\n") return -1;
    if (char === "\\") pos++;
    else if (char === "[") inClass = true;
    else if (char === "]") inClass = false;
    else if (char === "/" && !inClass) {
      let end = pos + 1;
      for (; end < source.length && /[a-z]/.test(source[end]); ) end++;
      return end;
    }
  }
  return -1;
}

function regexAllowed(previous) {
  if (!previous) return true;
  if (previous.type === "name") return NAMES_BEFORE_REGEX.has(previous.value);
  if (previous.type === "punct") return previous.value !== ")" && previous.value !== "]" && previous.value !== "}";
  return false;
}

// Reads an operator or a bracket: the longest one that fits.
function readPunct(state) {
  const source = state.source;
  for (const text of PUNCTUATORS) {
    if (!source.startsWith(text, state.at)) continue;
    if (text === "?." && /\d/.test(source[state.at + 2] || "")) continue; // "a?.5:1" is a condition
    const token = { type: "punct", value: text, offset: state.at };
    state.at += text.length;
    return token;
  }
  const token = { type: "punct", value: source[state.at], offset: state.at };
  state.at++;
  return token;
}

// Reads the next token at `state.at`: a string, a template, a number, a regular expression, a name or an operator.
function readToken(state, previous) {
  const source = state.source;
  const char = source[state.at];
  if (char === '"' || char === "'") return readString(state);
  if (char === "`") return readTemplate(state);
  if (/\d/.test(char) || (char === "." && /\d/.test(source[state.at + 1] || ""))) {
    NUMBER.lastIndex = state.at;
    const found = NUMBER.exec(source);
    const token = { type: "number", value: found[0], offset: state.at };
    state.at += found[0].length;
    return token;
  }
  NAME.lastIndex = state.at;
  const name = NAME.exec(source);
  if (name) {
    const token = { type: "name", value: name[0], offset: state.at };
    state.at += name[0].length;
    return token;
  }
  if (char === "/" && regexAllowed(previous)) {
    const end = regexEnd(source, state.at);
    if (end !== -1) {
      const token = { type: "regex", value: source.slice(state.at, end), offset: state.at };
      state.at = end;
      return token;
    }
  }
  return readPunct(state);
}

// The tokens up to the end of the text, or (insideTemplate) up to the "}" that closes a ${.
function readTokens(state, insideTemplate) {
  const tokens = [];
  let depth = 0;
  for (;;) {
    skipSpaceAndComments(state);
    if (state.at >= state.source.length) return tokens;
    const token = readToken(state, tokens[tokens.length - 1]);
    if (token.type === "punct" && token.value === "{") depth++;
    if (token.type === "punct" && token.value === "}") {
      if (insideTemplate && depth === 0) return tokens;
      depth--;
    }
    tokens.push(token);
  }
}

export function tokenize(source) {
  return readTokens({ source, at: 0 }, false);
}
