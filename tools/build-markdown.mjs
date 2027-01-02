// build-markdown.mjs: makes the Markdown renderer in frontend/vendor/markdown/: `marked` and
// DOMPurify (the versions of package.json; Monaco keeps its own copy of DOMPurify in its bundle), bundled into one file. And the files of the web
// server for the Markdown page: internal/web/assets/md.js (this renderer and the script web-md.js in one file)
// and internal/web/assets/md.css.
//
//   node tools/build-markdown.mjs
//
// The result is part of the repository, so the program needs neither this nor npm.
import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { markdownCss, printCss } from "../frontend/js/preview/previewlib.js";
import { loadTemplates } from "../frontend/js/preview/template.js";

const here = path.dirname(fileURLToPath(import.meta.url));
// The style sheets are files in frontend/templates/.
function readFrontendFile(address) {
  return readFile(path.join(here, "..", "frontend", address), "utf8");
}
await loadTemplates(readFrontendFile);
const out = path.join(here, "..", "frontend", "vendor", "markdown");
await mkdir(out, { recursive: true });

const entry = 'export { marked, Lexer, Parser, Renderer } from "marked";\nexport { default as DOMPurify } from "dompurify";\n';
await build({
  stdin: { contents: entry, resolveDir: path.join(here, "..") },
  bundle: true,
  format: "esm",
  minify: true,
  target: "es2022",
  legalComments: "none",
  banner: { js: "/* marked (MIT, https://github.com/markedjs/marked) and DOMPurify (Apache-2.0 or MPL-2.0, https://github.com/cure53/DOMPurify), bundled by tools/build-markdown.mjs; licenses: licenses/ */" },
  outfile: path.join(out, "marked.js"),
});
await writeFile(path.join(out, "README.txt"), "marked (MIT: licenses/marked-MIT.txt) and DOMPurify (Apache-2.0: licenses/dompurify-MPL-2.0-or-Apache-2.0.txt), bundled by tools/build-markdown.mjs.\n");
console.log("markdown: frontend/vendor/markdown/marked.js");

// The page of the web server (internal/web/assets/): needs the file above.
const assets = path.join(here, "..", "internal", "web", "assets");
await mkdir(assets, { recursive: true });
await build({
  entryPoints: [path.join(here, "web-md.js")],
  bundle: true,
  format: "iife",
  minify: true,
  target: "es2022",
  legalComments: "none",
  banner: { js: "/* marked (MIT) and DOMPurify (Apache-2.0), bundled by tools/build-markdown.mjs; licenses: licenses/ */" },
  outfile: path.join(assets, "md.js"),
});
// Light, dark as the system is, and black on white for the printer.
const light = { bg: "#ffffff", fg: "#1f2328", bar: "#f6f8fa", line: "#d0d7de", link: "#0969da" };
const dark = { bg: "#0d1117", fg: "#e6edf3", bar: "#161b22", line: "#30363d", link: "#58a6ff" };
const page = "main { max-width: 52em; margin: 0 auto; }\n";
await writeFile(path.join(assets, "md.css"),
  "/* md.css: the look of a Markdown page, made by tools/build-markdown.mjs */\n" +
  markdownCss(light, 16) + page +
  "@media (prefers-color-scheme: dark) {\n" + markdownCss(dark, 16) + "}\n" + printCss());
console.log("markdown: internal/web/assets/md.js, internal/web/assets/md.css");
