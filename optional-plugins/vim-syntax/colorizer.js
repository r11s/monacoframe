// colorizer.js: the module of the plugin "Syntax colors like Vim". It colors the text with the syntax rules of Vim
// (an experiment). MonacoFrame loads it when the plugin is on (frontend/js/editor/vimcolor.js), calls start() and
// uses what that gives back.
//
// The engine (tools/vim/) and the rules (the folders syntax/ and schemata/ of this plugin) come from vim-semantic,
// see tools/build-vim.mjs. It gives for every piece of text the group that Vim would give it (Comment, Constant,
// Statement ...). Here these groups become the "semantic tokens" of Monaco, and the color scheme (its "semantic"
// part) gives them their colors. Monaco's own coloring (Monarch) stays under it: where Vim has no color, a token
// "Normal" covers it, so that nothing of Monarch shows through.
//
// Without a scheme of Vim (the standard colors) or for a file with no rules in Vim, nothing is done and Monaco
// colors as usual.
//
// Large files: Vim's rules go through the text from the top, and what a line is depends on the lines before it (a
// comment or a string over several lines). So the text is colored from the top as far as the screen needs it,
// and a bit more (the part before a line never depends on the lines after it). Scrolling down colors a longer
// part, always twice as long as before, so that the work stays small. The engine runs in a Web Worker
// (worker.js), so that typing is never held up; where there is none, the page does it itself.
//
// The form of a plugin with a colorizer (api 1):
//   start(monaco, host)  -> { setScheme(scheme | null), changed(), groupsOf(model), dispose() }
//   host.pathOf(model)   the path of a model after it got another name ("" is no file), undefined if it has not

import * as vim from "./vim.js";

const base = new URL("./", import.meta.url); // the folder of the plugin: syntax/, schemata/, worker.js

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

// Longer texts keep Monaco's colors.
const MAX_LINES = 100000;
// Besides the screen, PAGES pages above and below are given to Monaco (a page is as long as the
// screen), so that scrolling a bit needs no new work.
const PAGES = 3;
// A part is colored a bit longer than that: the end of a colored part may be wrong where a rule
// looks ahead. The first part is at least FIRST lines long, then it doubles.
const MARGIN = 50;
const FIRST = 1000;

let current = null;            // { scheme, background, colored: [names of groups] } or null

const legend = vim.legend;

// The path of a model after it got another name (Monaco cannot change the address of a model) is known to
// MonacoFrame: host.pathOf(model), "" is no file, undefined: the address of the model is the path.
let host = { pathOf: () => undefined };
const changed = new Set(); // what Monaco listens with: it asks for the tokens again

// Which rules for this text? Vim's detection for a saved file, the language otherwise.
function typeOf(model, text) {
  const named = host.pathOf(model);
  const file = named !== undefined ? named : model.uri.scheme === "file" ? model.uri.fsPath : "";
  const found = file ? vim.typeFor(file, text) : null;
  return found || (file ? null : languages[model.getLanguageId()] || null);
}

// Where the engine runs: a Web Worker; if there is none or it fails, the page itself.
const local = vim.makeColorer(base);
let worker = null;
let failed = typeof Worker === "undefined";
let counter = 0;
const waiting = new Map();     // id -> { resolve, reject } of the jobs in the worker

function workerFor() {
  if (worker || failed) return worker;
  try {
    worker = new Worker(new URL("worker.js", base));
    worker.onmessage = ({ data }) => {
      const job = waiting.get(data.id);
      if (!job) return;
      waiting.delete(data.id);
      if (data.error) job.reject(new Error(data.error)); else job.resolve(data.list);
    };
    worker.onerror = () => giveUp(); // could not start or crashed
  } catch {
    giveUp();
  }
  return worker;
}

// The worker does not work: the jobs it had are done again by the page, the next ones too.
function giveUp() {
  failed = true;
  if (worker) worker.terminate();
  worker = null;
  for (const job of waiting.values()) job.reject(new Error("worker"));
  waiting.clear();
}

// The list of tokens (see vim-colorer.js) of a text.
async function colorize(text, type, scheme, doc) {
  const args = [text, type, scheme.scheme, scheme.background, scheme.colored, doc];
  const w = workerFor();
  if (w) {
    try {
      return await new Promise((resolve, reject) => {
        const id = ++counter;
        waiting.set(id, { resolve, reject });
        w.postMessage({ id, text, type, scheme: args[2], background: args[3], colored: args[4], doc });
      });
    } catch { /* the page does it */ }
  }
  return local.list(...args);
}

// The state that the engine keeps for a text (so that a change colors only what it reaches) is
// let go when the model is closed.
const watched = new WeakSet();
function watch(model) {
  if (watched.has(model)) return;
  watched.add(model);
  model.onWillDispose(() => {
    local.drop(model.id);
    if (worker) worker.postMessage({ drop: model.id });
  });
}

// The tokens of the lines first to last (counted from 0) as Monaco wants them: numbers, five for
// each token, the line and the start relative to the token before (the first: to the start of
// the text). The list has four numbers for each token: line, start, length, type.
function encode(list, first, last) {
  const data = [];
  let previousLine = 0;
  let previousStart = 0;
  for (let i = 0; i < list.length; i += 4) {
    const line = list[i];
    if (line < first) continue;
    if (line > last) break;
    const start = list[i + 1];
    data.push(line - previousLine, line === previousLine ? start - previousStart : start, list[i + 2], list[i + 3], 0);
    previousLine = line;
    previousStart = start;
  }
  return new Uint32Array(data);
}

// What is colored of a text: { version, scheme, type, list, covered (the first lines, counted), colors }.
// One job at a time; a job that is not needed any more when its turn comes is not done.
const cache = new WeakMap(); // model -> the above
let queue = Promise.resolve();

// Make sure the lines up to `last` (counted from 0) and `extra` more are colored; gives the above, or null.
function tokensOf(model, last, extra, token) {
  const job = queue.then(() => work(model, last, extra, token)).catch(() => null);
  queue = job;
  return job;
}

async function work(model, last, extra, token) {
  const scheme = current;
  if (!scheme) return null;
  const count = model.getLineCount();
  if (count > MAX_LINES) return null;
  const version = model.getVersionId();
  const need = Math.min(count, last + 1 + extra + MARGIN);
  let seen = cache.get(model);
  if (seen && seen.version === version && seen.scheme === scheme && seen.covered >= need) return seen;
  if (token.isCancellationRequested) return null;
  // The type of file is decided once for a version of the text (it can depend on its content).
  const known = seen && seen.version === version && seen.scheme === scheme;
  const type = known ? seen.type : typeOf(model, model.getValue(1 /* LF */));
  if (!type) return null;
  // How much: twice the part before, at least what is needed.
  let want = FIRST;
  while (want < need) want *= 2;
  want = Math.min(count, want);
  const part = model.getValueInRange({ startLineNumber: 1, startColumn: 1, endLineNumber: want, endColumn: model.getLineMaxColumn(want) }, 1 /* LF */);
  watch(model);
  const list = await colorize(part, type, scheme, model.id);
  if (!list || scheme !== current || version !== model.getVersionId()) return null;
  seen = { version, scheme, type, list, covered: want };
  cache.set(model, seen);
  return seen;
}

// Monaco asks for the part that is on the screen (Monaco has no "whole document" asking here, see init).
const provider = {
  onDidChange: listener => {
    changed.add(listener);
    return { dispose: () => changed.delete(listener) };
  },
  getLegend: () => ({ tokenTypes: legend, tokenModifiers: [] }),
  async provideDocumentRangeSemanticTokens(model, range, token) {
    const first = range.startLineNumber - 1;
    const last = range.endLineNumber - 1;
    const extra = PAGES * (last - first + 1);
    const seen = await tokensOf(model, last, extra, token);
    if (!seen || token.isCancellationRequested) return null;
    return { data: encode(seen.list, Math.max(0, first - extra), last + extra) };
  },
};

// groupsOf(model): the colored pieces of the whole text, for printing: { list, names } with the list of
// vim-colorer.js (four numbers for each piece: line, start, length, type) and names[type] the group of
// Vim; null if nothing is colored (no scheme of Vim, no rules for the file, too long a text).
async function groupsOf(model) {
  const seen = await tokensOf(model, model.getLineCount() - 1, 0, { isCancellationRequested: false });
  return seen ? { list: seen.list, names: legend } : null;
}

// start: once for the window, with the Monaco of view.js. What it gives back is used by MonacoFrame.
export function start(monaco, hostOf) {
  host = hostOf;
  // The range provider, because the build of Monaco has the viewport feature and not the one
  // for the whole document (features/register.all).
  const registration = monaco.languages.registerDocumentRangeSemanticTokensProvider("*", provider);
  return {
    // The scheme of MonacoFrame to color for, or null for none. Monaco asks again when the theme is set.
    setScheme(scheme) {
      // vimScheme: the scheme of Vim whose links count (a scheme of the user may be based on another name).
      const next = scheme ? { scheme: scheme.vimScheme || scheme.name, background: scheme.type, colored: Object.keys(scheme.editor.semantic) } : null;
      // The same scheme again (any other setting changed): keep it, so that what is made stays valid. The
      // colors themselves are not part of it: Monaco's theme gives them.
      if (next && current && next.scheme === current.scheme && next.background === current.background
        && next.colored.join() === current.colored.join()) return;
      current = next;
    },
    // The path of a model changed (Save As, rename, move): its type of file is decided again.
    changed(model) {
      cache.delete(model);
      for (const listener of changed) listener();
    },
    groupsOf,
    dispose() {
      current = null;
      registration.dispose();
      if (worker) worker.terminate();
      worker = null;
      for (const job of waiting.values()) job.reject(new Error("worker"));
      waiting.clear();
      for (const listener of changed) listener();
    },
  };
}
