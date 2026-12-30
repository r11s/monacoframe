// build-vim.mjs: makes the engine and the data of the plugin "Syntax colors like Vim" in optional-plugins/vim-syntax/: the engine of
// vim-semantic (https://github.com/r11s/vim-semantic) and the rules of Vim's syntax files.
//
//   node tools/build-vim.mjs                        bundles the engine in tools/vim/
//   node tools/build-vim.mjs <folder of vim-semantic>   takes the engine and the data from there first
//
// tools/vim/ has the engine, as it is bundled: faerben.js (runs the rules of Vim), kolorierer.js
// (colors again only what a change reaches), erkennen.js and dateitypen.json (the file type, as in
// Vim) and scheme.json (the groups of Vim). The first form needs nothing else. The second is for
// a newer vim-semantic: it copies those files into tools/vim/ and writes the data again.
// It makes in optional-plugins/vim-syntax/
//   vim.js        the engine and the coloring itself (vim-colorer.js)
//   worker.js     the same coloring as a Web Worker (vim-worker.js), so that typing is
//                 never held up
//   syntax/       the rules of Vim's syntax files, one file per file type (second form only)
//   schemata/     where a color scheme gives a group another color (second form only)
// The result is part of the repository (it is a plugin, not part of the program: Help > Plugins installs it), so the
// plugin needs neither this nor vim-semantic. The rest of the plugin (plugin.json, colorizer.js, licenses) is written by hand.
import { build } from "esbuild";
import { access, copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const from = process.argv[2];
const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, "vim");
const out = path.join(here, "..", "optional-plugins", "vim-syntax");

if (from) {
  // An update: the engine and the data of a newer vim-semantic (one with kolorierer.js).
  const files = ["faerben.js", "kolorierer.js", "erkennen.js", "dateitypen.json", "scheme.json"];
  for (const file of [...files, "syntaxdaten", "schemata"]) {
    try { await access(path.join(from, file)); } catch {
      console.error(`${file} is not in ${from}: is this a folder of vim-semantic with kolorierer.js?`);
      process.exit(1);
    }
  }
  for (const file of files) await copyFile(path.join(from, file), path.join(src, file));
  let bytes = 0;
  for (const [dir, target] of [["syntaxdaten", "syntax"], ["schemata", "schemata"]]) {
    await rm(path.join(out, target), { recursive: true, force: true });
    await mkdir(path.join(out, target), { recursive: true });
    // The data, without the blanks.
    for (const name of (await readdir(path.join(from, dir))).filter(file => file.endsWith(".json"))) {
      const text = JSON.stringify(JSON.parse(await readFile(path.join(from, dir, name), "utf8")));
      await writeFile(path.join(out, target, name), text);
      bytes += text.length;
    }
  }
  console.log(`data: ${(bytes / 1e6).toFixed(1)} MB -> ${path.relative(process.cwd(), out)}`);
}
await mkdir(out, { recursive: true });

const q = file => JSON.stringify(path.join(src, file));
const common = {
  bundle: true,
  minify: true,
  platform: "browser",
  legalComments: "none",
  alias: {
    fs: path.join(here, "vim-stub.cjs"),
    path: path.join(here, "vim-stub.cjs"),
    "vim-faerben": path.join(src, "faerben.js"),
    "vim-scheme": path.join(src, "scheme.json"),
    "vim-kolorierer": path.join(src, "kolorierer.js"),
  },
  inject: [path.join(here, "vim-process.js")],
  logLevel: "info",
};
await build({
  ...common,
  stdin: {
    contents: `export { highlighter, tokenType } from ${q("faerben.js")};
export { typeFor } from ${q("erkennen.js")};
export { legend, makeColorer } from ${JSON.stringify(path.join(here, "vim-colorer.js"))};`,
    resolveDir: src,
  },
  outfile: path.join(out, "vim.js"),
  format: "esm",
});
// The worker is a normal script (Monaco's own worker is one too).
await build({
  ...common,
  entryPoints: [path.join(here, "vim-worker.js")],
  outfile: path.join(out, "worker.js"),
  format: "iife",
});
