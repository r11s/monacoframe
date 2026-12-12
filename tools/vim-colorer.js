// vim-colorer.js: the work of the Vim coloring that needs the engine: the rules of a file type
// and the list of the tokens of a text. It runs in a worker (vim-worker.js), and in the page
// itself when the worker is not available (vimcolor.js). tools/build-vim.mjs bundles it with
// the engine of vim-semantic into frontend/vendor/vim/.
//
// "vim-faerben" and "vim-scheme" are faerben.js and scheme.json of vim-semantic (aliases of
// the build).
import { highlighter } from "vim-faerben";
import scheme from "vim-scheme";

// The groups of Vim as numbers, for the tokens of Monaco: this is the legend.
export const legend = [...scheme.types];
if (!legend.includes("vim_Normal")) legend.push("vim_Normal");
const index = new Map(legend.map((type, i) => [type, i]));
const NORMAL = index.get("vim_Normal");

// makeColorer: base is the folder of the rules (the URL of vendor/vim/). Where the rules come
// from can be changed (fetchFile, for tests); it gives the parsed JSON, or null if there is none.
export function makeColorer(base, fetchFile = async url => {
  const response = await fetch(url);
  return response.ok ? response.json() : null;
}) {
  const engines = new Map(); // file type -> Promise of the engine (null: none)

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
    async list(text, type, schemeName, background, colored) {
      const engine = await engineFor(type);
      if (!engine) return null;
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
  };
}
