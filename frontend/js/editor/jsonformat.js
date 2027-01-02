// jsonformat.js: formats JSON text (Edit > Format Document). Pure function, no page, so it can be tested with node
// (tools/test-logic.mjs). Monaco's JSON language service is not part of the program, so this is MonacoFrame's own.
//
// Nothing of the content changes: keys keep their order (also duplicates), strings and numbers are copied
// letter for letter (no rounding of big numbers, no change of \u escapes). Only the white space between the
// parts is made: every value of an object or a list on its own line, indented, "key": value, [] and {} when empty.
// Text that is no JSON (also with comments, which JSON does not have) is not touched: the answer is an error with the place.
//
// formatJson(text, indent) -> { text } or { error, line, column }

const MAX_DEPTH = 200;
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what JSON does not allow inside a string
const STRING = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
const NUMBER = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y;
const WHITE = /[ \t\r\n]*/y;

// A text that is no JSON: an error with the place (at) where it went wrong. The errors of this file are
// remembered, so that any other error (a mistake in the program) is not taken for one.
const problems = new WeakSet();

function problem(message, at) {
  const error = new Error(message);
  error.at = at;
  problems.add(error);
  return error;
}

// Formats the text: gives { text }, or { error, line, column } where the text is no JSON (the top of the file says how).
export function formatJson(text, indent = "  ") {
  let at = 0;
  function skip() {
    WHITE.lastIndex = at;
    WHITE.exec(text);
    at = WHITE.lastIndex;
  }

  function describe() {
    if (at >= text.length) return "the text ends";
    const letter = text[at];
    return `unexpected "${letter}"`;
  }

  function take(regex) {
    regex.lastIndex = at;
    const found = regex.exec(text);
    if (!found) return null;
    at = regex.lastIndex;
    return found[0];
  }

  function string() {
    const found = take(STRING);
    if (found !== null) return found;
    if (text[at] === '"') throw problem("wrong string", at);
    const what = describe();
    throw problem(`${what}, a string is needed`, at);
  }

  // Reads one value and gives it back formatted; depth is how deep it lies, for the indent and for the limit.
  function value(depth) {
    if (depth > MAX_DEPTH) throw problem("nested too deeply", at);
    skip();
    const char = text[at];
    const pad = indent.repeat(depth + 1);
    const close = indent.repeat(depth);
    if (char === "{") {
      at++;
      skip();
      if (text[at] === "}") { at++; return "{}"; }
      const parts = [];
      for (;;) {
        skip();
        const key = string();
        skip();
        if (text[at] !== ":") {
          const what = describe();
          throw problem(`${what}, ":" is needed`, at);
        }
        at++;
        const field = `${pad}${key}`;
        const member = value(depth + 1);
        parts.push(`${field}: ${member}`);
        skip();
        if (text[at] === ",") { at++; continue; }
        if (text[at] === "}") { at++; break; }
        const what = describe();
        throw problem(`${what}, "," or "}" is needed`, at);
      }
      const inner = parts.join(",\n");
      return `{\n${inner}\n${close}}`;
    }
    if (char === "[") {
      at++;
      skip();
      if (text[at] === "]") { at++; return "[]"; }
      const parts = [];
      for (;;) {
        parts.push(pad + value(depth + 1));
        skip();
        if (text[at] === ",") { at++; continue; }
        if (text[at] === "]") { at++; break; }
        const what = describe();
        throw problem(`${what}, "," or "]" is needed`, at);
      }
      const items = parts.join(",\n");
      return `[\n${items}\n${close}]`;
    }
    if (char === '"') return string();
    for (const word of ["true", "false", "null"]) {
      if (text.startsWith(word, at)) {
        at += word.length;
        return word;
      }
    }
    const number = take(NUMBER);
    if (number !== null) return number;
    const what = describe();
    throw problem(`${what}, a value is needed`, at);
  }

  try {
    const body = value(0);
    skip();
    if (at < text.length) {
      const what = describe();
      throw problem(`${what} after the value`, at);
    }
    const ending = /\n\s*$/.test(text) ? "\n" : "";
    return { text: body + ending };
  } catch (error) {
    if (!problems.has(error)) throw error;
    const before = text.slice(0, error.at);
    const lines = before.split("\n");
    return { error: error.message, line: lines.length, column: lines[lines.length - 1].length + 1 };
  }
}
