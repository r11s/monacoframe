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

class Problem extends Error {
  constructor(message, at) {
    super(message);
    this.at = at;
  }
}

export function formatJson(text, indent = "  ") {
  let at = 0;
  const skip = () => {
    WHITE.lastIndex = at;
    WHITE.exec(text);
    at = WHITE.lastIndex;
  };
  const describe = () => (at >= text.length ? "the text ends" : `unexpected "${text[at] === "\\" ? "\\" : text[at]}"`);
  const take = regex => {
    regex.lastIndex = at;
    const found = regex.exec(text);
    if (!found) return null;
    at = regex.lastIndex;
    return found[0];
  };
  const string = () => {
    const found = take(STRING);
    if (found === null) throw new Problem(text[at] === '"' ? "wrong string" : `${describe()}, a string is needed`, at);
    return found;
  };

  const value = depth => {
    if (depth > MAX_DEPTH) throw new Problem("nested too deeply", at);
    skip();
    const c = text[at];
    const pad = indent.repeat(depth + 1);
    const close = indent.repeat(depth);
    if (c === "{") {
      at++;
      skip();
      if (text[at] === "}") { at++; return "{}"; }
      const parts = [];
      for (;;) {
        skip();
        const key = string();
        skip();
        if (text[at] !== ":") throw new Problem(`${describe()}, ":" is needed`, at);
        at++;
        const field = `${pad}${key}`;
        const member = value(depth + 1);
        parts.push(`${field}: ${member}`);
        skip();
        if (text[at] === ",") { at++; continue; }
        if (text[at] === "}") { at++; break; }
        throw new Problem(`${describe()}, "," or "}" is needed`, at);
      }
      const inner = parts.join(",\n");
      return `{\n${inner}\n${close}}`;
    }
    if (c === "[") {
      at++;
      skip();
      if (text[at] === "]") { at++; return "[]"; }
      const parts = [];
      for (;;) {
        parts.push(pad + value(depth + 1));
        skip();
        if (text[at] === ",") { at++; continue; }
        if (text[at] === "]") { at++; break; }
        throw new Problem(`${describe()}, "," or "]" is needed`, at);
      }
      const items = parts.join(",\n");
      return `[\n${items}\n${close}]`;
    }
    if (c === '"') return string();
    for (const word of ["true", "false", "null"]) {
      if (text.startsWith(word, at)) {
        at += word.length;
        return word;
      }
    }
    const number = take(NUMBER);
    if (number !== null) return number;
    throw new Problem(`${describe()}, a value is needed`, at);
  };

  try {
    const body = value(0);
    skip();
    if (at < text.length) throw new Problem(`${describe()} after the value`, at);
    const ending = /\n\s*$/.test(text) ? "\n" : "";
    return { text: body + ending };
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    const before = text.slice(0, error.at);
    const lines = before.split("\n");
    return { error: error.message, line: lines.length, column: lines[lines.length - 1].length + 1 };
  }
}
