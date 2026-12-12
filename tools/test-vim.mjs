// Tests of the Vim coloring (frontend/vendor/vim): node tools/test-vim.mjs
// The engine and its data are those of vim-semantic; this checks that the bundle works in
// MonacoFrame (without Node's fs) and that the colors of a scheme reach every group it gives.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const vendor = path.join(root, "frontend", "vendor", "vim");
const vim = await import(pathToFileURL(path.join(vendor, "vim.js")));
const { schemes } = await import(pathToFileURL(path.join(root, "frontend", "js", "schemes.js")));
let checks = 0;
const ok = (value, message) => { assert.ok(value, message); checks++; };
const eq = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++; };

const engine = type => {
  const data = JSON.parse(readFileSync(path.join(vendor, "syntax", `${type}.json`), "utf8"));
  try { data.schemata = JSON.parse(readFileSync(path.join(vendor, "schemata", `${type}.json`), "utf8")); } catch { /* none */ }
  return vim.highlighter(data);
};
const colorize = (type, text, scheme = "desert", background = "dark") => engine(type).highlight(text, { scheme, background });
// The groups of one line as { text: group }.
const groups = (type, text, scheme, background) => {
  const lines = text.split("\n");
  return Object.fromEntries(colorize(type, text, scheme, background).map(t => [lines[t.line].slice(t.start, t.start + t.length), t.type]));
};

// The detection of the file type, as in Vim.
eq(vim.typeFor("/home/u/a.py", "x = 1\n"), "python");
eq(vim.typeFor("C:\\work\\main.c", "int x;\n"), "c");
eq(vim.typeFor("/home/u/Makefile", "all:\n"), "make");
eq(vim.typeFor("/home/u/run", "#!/bin/bash\necho 1\n"), "sh");
eq(vim.typeFor("/home/u/notes.unknownending", "hello\n"), null);

// Some groups, as Vim gives them.
let g = groups("python", "# hi\nimport os\nx = 'a' + 1\n");
eq(g["# hi"], "vim_Comment");
eq(g.import, "vim_PreProc");
eq(g["'a'"], "vim_Constant");
g = groups("c", '#include <stdio.h>\nint main(void) { return 0; }\n');
eq(g["#include "], "vim_PreProc");
eq(g.int, "vim_Type");
eq(g.return, "vim_Statement");
g = groups("sh", "if [ -f x ]; then\n  echo $HOME\nfi\n");
eq(g.then, "vim_Statement");
eq(g.fi, "vim_Statement");
eq(g.$HOME, "vim_PreProc");

// Tokens never overlap, they are in order, and none leaves its line.
const sample = "def f(a):\n    return \"x\" + str(1)  # c\n\nclass A:\n    pass\n";
const lines = sample.split("\n");
let before = [-1, -1];
for (const token of colorize("python", sample)) {
  ok(token.line > before[0] || token.start >= before[1], "tokens are in order");
  ok(token.start + token.length <= lines[token.line].length, "a token stays in its line");
  before = [token.line, token.start + token.length];
}

// The legend has every group that a scheme colors, and the engine only gives groups with a name that starts with vim_.
ok(vim.types.length > 100 && vim.types.includes("vim_Normal") && vim.types.includes("vim_Comment"), "the groups of Vim");
for (const scheme of schemes) {
  for (const group of Object.keys(scheme.editor.semantic)) ok(vim.types.includes("vim_" + group) || group === "Normal", `${scheme.id}: ${group} is a group of Vim`);
  ok("Comment" in scheme.editor.semantic && "Statement" in scheme.editor.semantic && "Constant" in scheme.editor.semantic, `${scheme.id}: the main groups have colors`);
  ok(/^[0-9a-f]{6}( [biu]+)?$/.test(scheme.editor.semantic.Normal), `${scheme.id}: Normal`);
}

// Every scheme works with the engine (the schemes of dark and light have their own tables).
for (const scheme of schemes) {
  const tokens = colorize("python", "# c\nx = 'a'\n", scheme.name, scheme.type);
  ok(tokens.length >= 2 && tokens.every(token => token.type.startsWith("vim_")), `${scheme.id}: the engine works`);
}

console.log(`vim: ok (${checks} checks)`);
