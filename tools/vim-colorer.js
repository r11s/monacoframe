// vim-colorer.js: the work of the Vim coloring that needs the engine: the rules of a file type
// and the list of the tokens of a text. It runs in a worker (vim-worker.js), and in the page
// itself when the worker is not available (colorizer.js of the plugin). tools/build-vim.mjs bundles it with
// the engine (tools/vim/, from vim-semantic) into optional-plugins/vim-syntax/.
//
// "vim-faerben", "vim-scheme" and "vim-kolorierer" are faerben.js, scheme.json and kolorierer.js
// in tools/vim/ (aliases of the build).
import { highlighter } from "vim-faerben";
import scheme from "vim-scheme";
import { makeKolorierer } from "vim-kolorierer";

// The groups of Vim as numbers, for the tokens of Monaco: this is the legend.
export const legend = [...scheme.types];
if (!legend.includes("vim_Normal")) legend.push("vim_Normal");
const index = new Map(legend.map((type, i) => [type, i]));
const NORMAL = index.get("vim_Normal");

// makeColorer: base is the folder of the rules (the URL of the folder of the plugin). Where the rules come
// from can be changed (fetchFile, for tests); it gives the parsed JSON, or null if there is none.
export function makeColorer(base, fetchFile = async url => {
  const response = await fetch(url);
  return response.ok ? response.json() : null;
}) {
  const engines = new Map(); // file type -> Promise of the engine (null: none)
  // One state for each text (doc: any key, for example the id of the model of Monaco): the
  // colors of the last text, so that after a change only what changed is colored again.
  const docs = new Map(); // doc -> { key, kolorierer }; the last used are at the end
  const MAX_DOCS = 6;

  // The engine for a file type: loads its rules the first time.
  const engineFor = type => {
    if (!engines.has(type)) {
      engines.set(type, (async () => {
        const data = await fetchFile(new URL(`syntax/${type}.json`, base));
        if (!data) return null;
        const schemata = await fetchFile(new URL(`schemata/${type}.json`, base));
        if (schemata) data.schemata = schemata;
        return highlighter(data);
      })().catch(() => null));
    }
    return engines.get(type);
  };

  return {
    // The tokens of a text as numbers, four for each token: line, start, length, type (a
    // number of the legend), or null if there are no rules for the file type. Only groups
    // that the scheme colors are given (colored: their names); the other groups and the
    // text between the tokens are "Normal", so that nothing of Monaco's own coloring shows
    // through. Blanks have no token.
    //
    // With a doc, the colors of the text are kept for that doc, and the next call with a changed
    // text colors only the lines that the change reaches (kolorierer.js). The result is the same.
    async list(text, type, schemeName, background, colored, doc) {
      const engine = await engineFor(type);
      if (!engine) return null;
      if (doc !== undefined) return listOf(engine, text, type, schemeName, background, colored, doc);
      const tokens = engine.highlight(text, { scheme: schemeName, background });
      const has = new Set(colored);
      const lines = text.split("\n");
      const list = [];
      const add = (line, start, length, kind) => list.push(line, start, length, kind);
      let at = 0;
      for (let line = 0; line < lines.length; line++) {
        let pos = 0;
        const length = lines[line].length;
        for (; at < tokens.length && tokens[at].line === line; at++) {
          const token = tokens[at];
          if (token.start < pos) continue; // never happens; a safety
          if (token.start > pos && /\S/.test(lines[line].slice(pos, token.start))) add(line, pos, token.start - pos, NORMAL);
          const kind = has.has(token.type.slice(4)) && index.has(token.type) ? index.get(token.type) : NORMAL;
          add(line, token.start, token.length, kind);
          pos = token.start + token.length;
        }
        if (pos < length && /\S/.test(lines[line].slice(pos))) add(line, pos, length - pos, NORMAL);
      }
      return Uint32Array.from(list);
    },
    // The text of a doc is gone (or not needed any more).
    drop(doc) { docs.delete(doc); },
  };

  // The tokens of one line as numbers, three for each token: start, length, type (as in list)
  function lineConverter(colored) {
    const has = new Set(colored);
    return (tokens, line) => {
      const out = [];
      let pos = 0;
      for (const token of tokens) {
        if (token.start < pos) continue; // never happens; a safety
        if (token.start > pos && /\S/.test(line.slice(pos, token.start))) out.push(pos, token.start - pos, NORMAL);
        const kind = has.has(token.type.slice(4)) && index.has(token.type) ? index.get(token.type) : NORMAL;
        out.push(token.start, token.length, kind);
        pos = token.start + token.length;
      }
      if (pos < line.length && /\S/.test(line.slice(pos))) out.push(pos, line.length - pos, NORMAL);
      return out;
    };
  }

  function listOf(engine, text, type, schemeName, background, colored, doc) {
    const key = [type, schemeName, background, colored.join(",")].join("|");
    let entry = docs.get(doc);
    if (!entry || entry.key !== key) {
      entry = { key, kolorierer: makeKolorierer(engine, { scheme: schemeName, background, convert: lineConverter(colored) }) };
    }
    docs.delete(doc);
    docs.set(doc, entry);
    while (docs.size > MAX_DOCS) docs.delete(docs.keys().next().value);
    entry.kolorierer.update(text);
    const lines = entry.kolorierer.lines;
    let count = 0;
    for (const line of lines) count += line.length;
    const list = new Uint32Array(count / 3 * 4);
    let at = 0;
    for (let n = 0; n < lines.length; n++) {
      const line = lines[n];
      for (let i = 0; i < line.length; i += 3) {
        list[at++] = n;
        list[at++] = line[i];
        list[at++] = line[i + 1];
        list[at++] = line[i + 2];
      }
    }
    return list;
  }
}
