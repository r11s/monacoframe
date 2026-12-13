// build-markdown.mjs: makes the Markdown renderer of the preview in frontend/vendor/markdown/:
// `marked` (the same version that Monaco brings along), bundled into one file.
//
//   node tools/build-markdown.mjs
//
// The result is part of the repository, so the program needs neither this nor npm.
import { build } from "esbuild";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "..", "frontend", "vendor", "markdown");
await mkdir(out, { recursive: true });

const entry = 'export { marked, Lexer, Parser, Renderer } from "marked";\n';
await build({
  stdin: { contents: entry, resolveDir: path.join(here, "..") },
  bundle: true,
  format: "esm",
  minify: true,
  target: "es2022",
  legalComments: "none",
  banner: { js: "/* marked (MIT, https://github.com/markedjs/marked), bundled by tools/build-markdown.mjs; license: licenses/marked-MIT.txt */" },
  outfile: path.join(out, "marked.js"),
});
await writeFile(path.join(out, "README.txt"), "marked, bundled by tools/build-markdown.mjs. MIT license: licenses/marked-MIT.txt\n");
console.log("markdown: frontend/vendor/markdown/marked.js");
