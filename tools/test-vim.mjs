// Tests of the Vim coloring (optional-plugins/vim-syntax): node tools/test-vim.mjs
// The engine (tools/vim/) and its data are those of vim-semantic; this checks that the bundle works in
// MonacoFrame (without Node's fs) and that the colors of a scheme reach every group it gives.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const vendor = path.join(root, "optional-plugins", "vim-syntax");
const vim = await import(pathToFileURL(path.join(vendor, "vim.js")));
const { vimColors } = await import(pathToFileURL(path.join(root, "tools", "load-plugin-schemes.mjs")));
const { schemes } = await import(pathToFileURL(path.join(root, "frontend", "js", "settings", "schemes.js")));
vimColors(); // the schemes are a plugin: loaded like the program does it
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
ok(vim.legend.length > 100 && vim.legend.includes("vim_Normal") && vim.legend.includes("vim_Comment"), "the groups of Vim");
for (const scheme of schemes) {
  for (const group of Object.keys(scheme.editor.semantic)) ok(vim.legend.includes("vim_" + group) || group === "Normal", `${scheme.id}: ${group} is a group of Vim`);
  ok("Comment" in scheme.editor.semantic && "Statement" in scheme.editor.semantic && "Constant" in scheme.editor.semantic, `${scheme.id}: the main groups have colors`);
  ok(/^[0-9a-f]{6}( [biu]+)?$/.test(scheme.editor.semantic.Normal), `${scheme.id}: Normal`);
}

// Every scheme works with the engine (the schemes of dark and light have their own tables).
for (const scheme of schemes) {
  const tokens = colorize("python", "# c\nx = 'a'\n", scheme.name, scheme.type);
  ok(tokens.length >= 2 && tokens.every(token => token.type.startsWith("vim_")), `${scheme.id}: the engine works`);
}

// The colorer (what the worker does): the list of numbers, four for each token, from the rules by file.
const colorer = vim.makeColorer(pathToFileURL(vendor + path.sep), async url => {
  try { return JSON.parse(readFileSync(new URL(url), "utf8")); } catch { return null; }
});
const colored = Object.keys(schemes.find(s => s.id === "desert").editor.semantic);
{
  const list = await colorer.list("# hi\nimport os\n\nx = 'a'\n", "python", "desert", "dark", colored);
  ok(list instanceof Uint32Array && list.length % 4 === 0 && list.length >= 12, "a list of four numbers for each token");
  eq([list[0], list[1], list[2]], [0, 0, 4], "the comment is the first token");
  eq(vim.legend[list[3]], "vim_Comment", "the type is a number of the legend");
  eq(await colorer.list("x", "no-such-type", "desert", "dark", colored), null, "no rules: null");
}

// A part of a text from the top is colored as the whole text is, except for its last lines.
// (This is why colorizer.js colors only as far as the screen needs.)
const parts = {
  python: ["def f(a):\n    \"\"\"A string\n    over lines.\"\"\"\n    return a  # c\n\n", 5],
  c: ["/* a comment\n   over lines */\nint f(int a) {\n  return a; // c\n}\n\n#define X 1\n", 7],
  sh: ["cat <<EOF\ntext $HOME\nEOF\nif [ -f x ]; then\n  echo \"a\n b\"\nfi\n", 7],
};
for (const [type, [unit, size]] of Object.entries(parts)) {
  const text = unit.repeat(200);
  const lines = text.split("\n");
  const whole = await colorer.list(text, type, "desert", "dark", colored);
  for (const cut of [37, 400, 801]) {
    const part = await colorer.list(lines.slice(0, cut).join("\n"), type, "desert", "dark", colored);
    const of = list => { const out = []; for (let i = 0; i < list.length; i += 4) if (list[i] < cut - 5) out.push(list.slice(i, i + 4).join(",")); return out; };
    eq(of(part), of(whole), `${type}: the first ${cut - 5} lines of a part are those of the whole text`);
    ok(of(whole).length > 50, `${type}: there is something to compare`);
  }
}

// With a doc the colorer keeps the colors of the text and, after a change, colors only the lines the
// change reaches. The result must be the same as coloring the whole text again, after every change
// (typing, pasting, deleting, cutting off the end), also with two texts and a changed scheme.
{
  let seed = 12345;
  const random = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const marks = ['"', "'", '/*', '*/', '#', '{', '}', '(', ')', '\\', '`', '//', ' ', 'x', '"""', '\n'];
  const texts = {};
  for (const [type, [unit]] of Object.entries(parts)) texts[type] = unit.repeat(40).split("\n");
  const docs = Object.keys(texts);
  const equal = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  let edits = 0;
  for (let round = 0; round < 120; round++) {
    const type = docs[round % docs.length];
    const lines = texts[type];
    const at = random(lines.length);
    switch (random(5)) {
      case 0: { const l = lines[at]; const p = random(l.length + 1); lines[at] = l.slice(0, p) + marks[random(marks.length)] + l.slice(p); break; }
      case 1: lines.splice(at, 1 + random(3)); break;
      case 2: lines.splice(at, 0, ...lines.slice(random(lines.length), random(lines.length) + 2)); break;
      case 3: lines[at] = lines[random(lines.length)]; break;
      default: if (lines.length > 30) lines.length -= random(10); break;
    }
    const text = lines.join("\n");
    const same = await colorer.list(text, type, "desert", "dark", colored, "doc-" + type);
    const whole = await colorer.list(text, type, "desert", "dark", colored);
    ok(equal(same, whole), `${type}: change ${round}: only the changed lines colored again gives the same list`);
    edits++;
  }
  // Another scheme for the same doc: nothing of the old state is used
  const text = texts.c.join("\n");
  const other = await colorer.list(text, "c", "default", "light", colored, "doc-c");
  ok(equal(other, await colorer.list(text, "c", "default", "light", colored)), "c: another scheme for the same doc");
  colorer.drop("doc-c");
  ok(equal(await colorer.list(text, "c", "desert", "dark", colored, "doc-c"), await colorer.list(text, "c", "desert", "dark", colored)), "c: after drop");
  ok(edits === 120, "all changes were checked");
}

// Patterns that look back (\\@<=) also read the line before: right behind a change the colors must be
// calculated again, not taken over because the state looks the same. In R, "#' Title" is a title
// only after an empty line.
{
  const before = ["a <- 1", "", "#' Title", "#'", "#' @param x", "f <- function(x) x"];
  const equal = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  for (const insert of ["", "x = 1 /* c"]) {
    const after = [...before.slice(0, 2), insert, ...before.slice(2)];
    await colorer.list(before.join("\n"), "r", "desert", "dark", colored, "doc-r");
    const same = await colorer.list(after.join("\n"), "r", "desert", "dark", colored, "doc-r");
    ok(equal(same, await colorer.list(after.join("\n"), "r", "desert", "dark", colored)), `r: a line inserted before a line that looks back (${JSON.stringify(insert)})`);
  }
}

console.log(`vim: ok (${checks} checks)`);
