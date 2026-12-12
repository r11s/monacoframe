// build-vim.mjs: puts the Vim coloring of vim-semantic (https://github.com/r11s/vim-semantic)
// into frontend/vendor/vim/.
//
//   node tools/build-vim.mjs <folder of vim-semantic>
//
// It makes
//   vim.js        the engine (faerben.js) and the file type detection (erkennen.js,
//                 dateitypen.json), and the list of the groups of Vim (scheme.json)
//   syntax/       the rules of Vim's syntax files, one file per file type (syntaxdaten/)
//   schemata/     where a color scheme gives a group another color (schemata/)
// The result is part of the repository, so the program needs neither this nor vim-semantic.
import { build } from "esbuild";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const from = process.argv[2];
if (!from) {
  console.error("usage: node tools/build-vim.mjs <folder of vim-semantic>");
  process.exit(1);
}
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "..", "frontend", "vendor", "vim");
await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, "syntax"), { recursive: true });
await mkdir(path.join(out, "schemata"), { recursive: true });

const q = file => JSON.stringify(path.join(from, file));
await build({
  stdin: {
    contents: `export { highlighter, tokenType } from ${q("faerben.js")};
export { typeFor } from ${q("erkennen.js")};
import scheme from ${q("scheme.json")};
export const types = scheme.types;`,
    resolveDir: from,
  },
  outfile: path.join(out, "vim.js"),
  bundle: true,
  minify: true,
  format: "esm",
  platform: "browser",
  legalComments: "none",
  alias: { fs: path.join(here, "vim-stub.cjs"), path: path.join(here, "vim-stub.cjs") },
  inject: [path.join(here, "vim-process.js")],
  logLevel: "info",
});

// The data, without the blanks.
let bytes = 0;
for (const [dir, target] of [["syntaxdaten", "syntax"], ["schemata", "schemata"]]) {
  for (const name of (await readdir(path.join(from, dir))).filter(file => file.endsWith(".json"))) {
    const text = JSON.stringify(JSON.parse(await readFile(path.join(from, dir, name), "utf8")));
    await writeFile(path.join(out, target, name), text);
    bytes += text.length;
  }
}
console.log(`data: ${(bytes / 1e6).toFixed(1)} MB -> ${path.relative(process.cwd(), out)}`);
