// build-monaco.mjs: puts Monaco together into frontend/vendor/monaco/.
//
//   npm install
//   npm run build-monaco
//
// The result is part of the repository, so building the program needs no npm.
// This is only needed to update Monaco or to change what is in it.
import { build } from "esbuild";
import { copyFile, mkdir, readdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "frontend", "vendor", "monaco");
const common = { absWorkingDir: root, bundle: true, minify: true, logLevel: "info", legalComments: "none" };

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

// What of Monaco goes into monaco.js: the editor with all its features and the
// colouring of every language Monaco knows (Monarch, 84 of them). Left out on
// purpose are the language services of CSS, HTML, JSON and TypeScript (errors,
// completion): they need their own workers. languages/register.all of Monaco
// would include them, so the list of languages is made here instead.
const definitions = path.join(root, "node_modules", "monaco-editor", "esm", "vs", "languages", "definitions");
const languages = (await readdir(definitions, { withFileTypes: true }))
  .filter(entry => entry.isDirectory())
  .map(entry => entry.name)
  .sort();
const entry = [
  'import * as monaco from "monaco-editor/editor";',
  'import "monaco-editor/features/register.all";',
  ...languages.map(name => `import "monaco-editor/languages/definitions/${name}/register.js";`),
  "export default monaco;",
].join("\n");
console.log(`${languages.length} languages`);

// The editor: a module with its style sheet and the icon font.
await build({
  ...common,
  stdin: { contents: entry, resolveDir: root, sourcefile: "monaco-entry.js" },
  outfile: path.join(out, "monaco.js"),
  format: "esm",
  loader: { ".ttf": "file" },
  assetNames: "[name]",
});
// The worker: a normal script (Monaco starts it with new Worker).
await build({
  ...common,
  entryPoints: ["tools/monaco/worker.js"],
  outfile: path.join(out, "editor.worker.js"),
  format: "iife",
});
// The licence of Monaco belongs next to it.
await copyFile(path.join(root, "node_modules", "monaco-editor", "LICENSE"), path.join(out, "LICENSE.txt"));
await copyFile(path.join(root, "node_modules", "monaco-editor", "ThirdPartyNotices.txt"), path.join(out, "ThirdPartyNotices.txt"));
