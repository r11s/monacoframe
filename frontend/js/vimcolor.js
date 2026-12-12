// vimcolor.js: colors the text with the syntax rules of Vim (an experiment).
//
// The engine and the rules come from vim-semantic (vendor/vim/, see tools/build-vim.mjs).
// It gives for every piece of text the group that Vim would give it (Comment, Constant,
// Statement ...). Here these groups become the "semantic tokens" of Monaco, and the color
// scheme (schemes.js, semantic) gives them their colors. Monaco's own coloring (Monarch)
// stays under it: where Vim has no color, a token "Normal" covers it, so that nothing of
// Monarch shows through.
//
// Without a scheme of Vim (the standard colors) or for a file with no rules in Vim, nothing
// is done and Monaco colors as usual.

import * as vim from "../vendor/vim/vim.js";

const base = new URL("../vendor/vim/", import.meta.url);

// The Monaco languages (and a few more) -> the rules of Vim. For a file that is not
// saved yet; a saved file is decided by Vim's own detection (name and content).
const languages = {
  abap: "abap", ada: "ada", awk: "awk", basic: "basic", bat: "dosbatch", c: "c", clojure: "clojure",
  cobol: "cobol", cpp: "cpp", csharp: "cs", css: "css", d: "d", dart: "dart", elm: "elm",
  erlang: "erlang", forth: "forth", glsl: "glsl", go: "go", groovy: "groovy", haskell: "haskell",
  html: "html", java: "java", javascript: "javascript", json: "json", julia: "julia",
  kotlin: "kotlin", less: "less", lisp: "lisp", lua: "lua", markdown: "markdown", matlab: "matlab",
  nix: "nix", "objective-c": "objc", ocaml: "ocaml", pascal: "pascal", perl: "perl", php: "php",
  powershell: "ps1", prolog: "prolog", python: "python", r: "r", racket: "racket", ruby: "ruby",
  rust: "rust", scala: "scala", scheme: "scheme", scss: "scss", shell: "sh", sml: "sml",
  solidity: "solidity", sql: "sql", st: "st", swift: "swift", systemverilog: "systemverilog",
  tcl: "tcl", typescript: "typescript", vb: "vb", verilog: "verilog", vhdl: "vhdl", xml: "xml",
  yaml: "yaml", zig: "zig", ini: "dosini", dockerfile: "dockerfile", makefile: "make", diff: "diff",
  latex: "tex", tex: "plaintex", bibtex: "bib", toml: "toml",
};

// Longer texts keep Monaco's colors: the whole text is colored again after a change (about 0.4 s for
// 15000 lines of C).
const MAX_LINES = 50000;

let monaco = null;
let requests = 0;             // how often Monaco asked (for tests)
let current = null;            // { scheme, background, colored: Set of group names } or null
const engines = new Map();     // file type -> Promise of the engine (null: none)

const legend = [...vim.types];
if (!legend.includes("vim_Normal")) legend.push("vim_Normal");
const index = new Map(legend.map((type, i) => [type, i]));
const NORMAL = index.get("vim_Normal");

// The engine for a file type: loads its rules the first time.
function engineFor(type) {
  if (!engines.has(type)) {
    engines.set(type, (async () => {
      const get = async dir => {
        const response = await fetch(new URL(`${dir}/${type}.json`, base));
        return response.ok ? response.json() : null;
      };
      const data = await get("syntax");
      if (!data) return null;
      const schemata = await get("schemata");
      if (schemata) data.schemata = schemata;
      return vim.highlighter(data);
    })().catch(() => null));
  }
  return engines.get(type);
}

// Which rules for this text? Vim's detection for a saved file, the language otherwise.
function typeOf(model, text) {
  const file = model.uri.scheme === "file" ? model.uri.fsPath : "";
  const found = file ? vim.typeFor(file, text) : null;
  return found || (file ? null : languages[model.getLanguageId()] || null);
}

// The tokens of the engine as a list [line, start, length, type]. Groups with no color of
// their own and the text between the tokens are "Normal", so that nothing of Monarch shows
// through.
function listOf(text, tokens) {
  const lines = text.split("\n");
  const list = [];
  let at = 0;
  for (let line = 0; line < lines.length; line++) {
    let pos = 0;
    const length = lines[line].length;
    for (; at < tokens.length && tokens[at].line === line; at++) {
      const token = tokens[at];
      if (token.start < pos) continue; // never happens; a safety
      if (token.start > pos && /\S/.test(lines[line].slice(pos, token.start))) list.push([line, pos, token.start - pos, NORMAL]);
      const colored = current.colored.has(token.type.slice(4)) && index.has(token.type);
      list.push([line, token.start, token.length, colored ? index.get(token.type) : NORMAL]);
      pos = token.start + token.length;
    }
    if (pos < length && /\S/.test(lines[line].slice(pos))) list.push([line, pos, length - pos, NORMAL]);
  }
  return list;
}

// The tokens of the lines first to last (counted from 0) as Monaco wants them: numbers, five for
// each token, the line and the start relative to the token before (the first: to the start of
// the text).
function encode(list, first, last) {
  const data = [];
  let previousLine = 0;
  let previousStart = 0;
  for (const [line, start, length, type] of list) {
    if (line < first) continue;
    if (line > last) break;
    data.push(line - previousLine, line === previousLine ? start - previousStart : start, length, type, 0);
    previousLine = line;
    previousStart = start;
  }
  return new Uint32Array(data);
}

// The tokens of a text are made once for each version of it, whatever part of it Monaco asks for.
const cache = new WeakMap(); // model -> { version, scheme, list }

async function tokensOf(model, token) {
  const scheme = current;
  if (!scheme) return null;
  const seen = cache.get(model);
  if (seen && seen.version === model.getVersionId() && seen.scheme === scheme) return seen.list;
  if (model.getLineCount() > MAX_LINES) return null;
  const text = model.getValue(1 /* LF */);
  const type = typeOf(model, text);
  if (!type) return null;
  const engine = await engineFor(type);
  if (!engine || token.isCancellationRequested || scheme !== current) return null;
  const version = model.getVersionId();
  const list = listOf(text, engine.highlight(text, { scheme: scheme.scheme, background: scheme.background }));
  cache.set(model, { version, scheme, list });
  return list;
}

// Monaco asks for the part that is on the screen (Monaco has no "whole document" asking here, see init).
const provider = {
  getLegend: () => ({ tokenTypes: legend, tokenModifiers: [] }),
  async provideDocumentRangeSemanticTokens(model, range, token) {
    requests++;
    const list = await tokensOf(model, token);
    if (!list) return null;
    return { data: encode(list, range.startLineNumber - 1, range.endLineNumber - 1) };
  },
};

// For tests: the data for the whole text of a model.
export const compute = async model => {
  const list = await tokensOf(model, { isCancellationRequested: false });
  return list && { data: encode(list, 0, model.getLineCount()) };
};

// init: once, with the Monaco of view.js.
export function init(instance) {
  monaco = instance;
  // The range provider, because the build of Monaco has the viewport feature and not the one
  // for the whole document (features/register.all).
  monaco.languages.registerDocumentRangeSemanticTokensProvider("*", provider);
}

// setScheme: the scheme of schemes.js to color for, or null for none. Monaco asks again when
// the theme is set (view.js).
export function setScheme(scheme) {
  const next = scheme ? { scheme: scheme.name, background: scheme.type, colored: new Set(Object.keys(scheme.editor.semantic)) } : null;
  // The same scheme again (any other setting changed): keep it, so that what is made stays valid.
  if (next && current && next.scheme === current.scheme && next.background === current.background) return;
  current = next;
}

export const available = () => monaco !== null;

export const asked = () => requests;
