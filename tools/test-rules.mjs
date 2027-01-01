// Tests of the checker of the rules:  node tools/test-rules.mjs
// The lexer, the rules, the baseline, the command, and the code in tools/testdata/rules that is wrong on purpose (TS5).
// The tests are tables (TS3): a name, an input and what is wanted. A failure says the name, what was got and what was wanted.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compare, countByFile, formatBaseline, nextBaseline } from "./rules/baseline.mjs";
import { lineStartsOf, positionOf, tokenize } from "./rules/lexer.mjs";
import { checkSource, MESSAGES } from "./rules/rules.mjs";

const tools = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(tools, "..");
const testdata = path.join(tools, "testdata", "rules");
let checks = 0;

function check(name, got, want) {
  const gotText = JSON.stringify(got);
  const wantText = JSON.stringify(want);
  assert.deepEqual(got, want, `${name}: got ${gotText}, want ${wantText}`);
  checks++;
}

function rulesOf(source) {
  const rules = [];
  for (const found of checkSource(source)) rules.push(found.rule);
  return rules;
}

// ---------- The rules, one piece of code each ----------

const ruleCases = [
  // F1: every function has a name
  { name: "arrow", source: "const f = x => x;", want: ["F1"] },
  { name: "arrow with brackets", source: "const f = (a, b) => { return a; };", want: ["F1"] },
  { name: "async arrow", source: "const f = async () => 1;", want: ["F1"] },
  { name: "function without a name", source: 'button.addEventListener("click", function () {});', want: ["F1"] },
  { name: "async function without a name", source: "const f = async function () {};", want: ["F1"] },
  { name: "generator without a name", source: "const f = function* () {};", want: ["F1"] },
  { name: "function with a name", source: "function go() {}", want: [] },
  { name: "async function with a name", source: "async function load() { await x(); }", want: [] },
  { name: "function expression with a name", source: "sort(function byName(a, b) { return 0; });", want: [] },
  { name: "generator with a name", source: "function* walk() {}", want: [] },
  { name: "method in an object", source: "const o = { run() {} };", want: [] },
  { name: "function as a key", source: "const o = { function: 1 };", want: [] },
  { name: "function as a property", source: "o.function(1);", want: [] },

  // F5: no class, this, super
  { name: "class", source: "class A {}", want: ["F5"] },
  { name: "class, super and this", source: "class A extends B { constructor() { super(); this.x = 1; } }", want: ["F5", "F5", "F5"] },
  { name: "this alone", source: "this.x = 1;", want: ["F5"] },
  { name: "class as a key", source: "const o = { class: 1 };", want: [] },
  { name: "class as a property", source: "el.class = 1;", want: [] },
  { name: "className", source: "el.className = 1;", want: [] },
  { name: "this in a text", source: 'const s = "class this super";', want: [] },
  { name: "this in a comment", source: "// this is a class\n/* this */", want: [] },

  // L2: only for
  { name: "while", source: "while (x) {}", want: ["L2"] },
  { name: "do while counts once", source: "do { x(); } while (y);", want: ["L2"] },
  { name: "do while with an inner block", source: "do { if (a) { b(); } } while (c);", want: ["L2"] },
  { name: "while after a block that is not a do", source: "if (a) { b(); }\nwhile (c) {}", want: ["L2"] },
  { name: "for in", source: "for (const k in o) {}", want: ["L2"] },
  { name: "forEach", source: "list.forEach(show);", want: ["L2"] },
  { name: "map", source: "list.map(nameOf);", want: ["L2"] },
  { name: "filter", source: "list.filter(isDir);", want: ["L2"] },
  { name: "find", source: "list.find(isDir);", want: ["L2"] },
  { name: "findIndex", source: "list.findIndex(isDir);", want: ["L2"] },
  { name: "some", source: "list.some(isDir);", want: ["L2"] },
  { name: "every", source: "list.every(isDir);", want: ["L2"] },
  { name: "reduce", source: "list.reduce(add, 0);", want: ["L2"] },
  { name: "for of", source: "for (const x of list) {}", want: [] },
  { name: "for with a counter", source: "for (let i = 0; i < n; i++) {}", want: [] },
  { name: "for without an end", source: "for (;;) { break; }", want: [] },
  { name: "for with a condition", source: "for (; ok; ) {}", want: [] },
  { name: "for of with keys", source: "for (const k of Object.keys(o)) {}", want: [] },
  { name: "for of with in inside brackets", source: "for (const x of (a in b ? c : d)) {}", want: [] },
  { name: "map without a call", source: "const m = obj.map;", want: [] },
  { name: "Map of JavaScript", source: "const m = new Map(); m.get(1);", want: [] },
  { name: "while in a text", source: 'const s = "while (x) {}";', want: [] },
  { name: "while in a comment", source: "// while (x) {}\n/* do */", want: [] },

  // E3: no chains
  { name: "then", source: "p.then(f);", want: ["E3"] },
  { name: "catch", source: "p.catch(f);", want: ["E3"] },
  { name: "finally", source: "p.finally(f);", want: ["E3"] },
  { name: "await", source: "async function f() { await p; }", want: [] },
  { name: "then as a key", source: "const o = { then: 1 };", want: [] },
  { name: "name that starts with then", source: "thenable.go(1);", want: [] },
  { name: "try and catch", source: "try { a(); } catch (error) { b(error); }", want: [] },

  // T1: text with templates
  { name: "text plus name", source: 'const a = "v " + v;', want: ["T1"] },
  { name: "name plus text", source: 'const a = v + " ok";', want: ["T1"] },
  { name: "template plus name", source: "const a = `v ` + v;", want: ["T1"] },
  { name: "plus equals text", source: 'a += "more";', want: ["T1"] },
  { name: "plus equals template", source: "a += ` ${b}`;", want: ["T1"] },
  { name: "numbers", source: "const a = 1 + 2;", want: [] },
  { name: "length of a text", source: 'const a = b + "text".length;', want: [] },
  { name: "index of a text", source: 'const a = b + "text"[0];', want: [] },
  { name: "plus equals length of a text", source: 'a += "text".length;', want: [] },
  { name: "names", source: "const a = b + c;", want: [] },
  { name: "template alone", source: "const a = `v ${v}`;", want: [] },

  // T2: only names and simple accesses in ${}
  { name: "name", source: "`${a}`;", want: [] },
  { name: "access", source: "`${a.b}`;", want: [] },
  { name: "optional access", source: "`${a?.b}`;", want: [] },
  { name: "index with a name", source: "`${a[i]}`;", want: [] },
  { name: "index with a number", source: "`${a[0]}`;", want: [] },
  { name: "two parts", source: "`${a}${b}`;", want: [] },
  { name: "calculation", source: "`${a + b}`;", want: ["T2"] },
  { name: "calculation with a length", source: "`${a.length - 1}`;", want: ["T2"] },
  { name: "call", source: "`${f(x)}`;", want: ["T2"] },
  { name: "call of a method", source: "`${a.b()}`;", want: ["T2"] },
  { name: "condition", source: "`${a ? b : c}`;", want: ["T2"] },
  { name: "typeof", source: "`${typeof a}`;", want: ["T2"] },
  { name: "template in a template", source: "`${`${a}`}`;", want: ["T2"] },
  { name: "empty", source: "`${}`;", want: ["T2"] },
  { name: "rules work inside the brackets", source: "`${items.map(x => x)}`;", want: ["T2", "L2", "F1"] },

  // T4, T5
  { name: "==", source: "a == b;", want: ["T4"] },
  { name: "!=", source: "a != b;", want: ["T4"] },
  { name: "== null", source: "a == null;", want: ["T4"] },
  { name: "===", source: "a === b; a !== b;", want: [] },
  { name: "var", source: "var a = 1;", want: ["T5"] },
  { name: "const and let", source: "const a = 1; let b = 2;", want: [] },
  { name: "var as a key", source: "const o = { var: 1 };", want: [] },
  { name: "var as a property", source: "o.var = 1;", want: [] },

  // What the lexer must not mix up
  { name: "slashes in a text", source: 'const u = "http://x";\nwhile (a) {}', want: ["L2"] },
  { name: "quote in a regular expression", source: 'const q = /"/;\nwhile (x) {}', want: ["L2"] },
  { name: "slash in a class of a regular expression", source: "const q = /[/]x/;\nwhile (x) {}", want: ["L2"] },
  { name: "backtick after a slash in a class of a regular expression", source: "const q = /[/`]/;\nwhile (x) {}", want: ["L2"] },
  { name: "text that is not closed ends at the line", source: "const a = 'open;\nwhile (x) {}", want: ["L2"] },
  { name: "backtick in a regular expression", source: "const q = /[`]/;\nwhile (x) {}", want: ["L2"] },
  { name: "division after a bracket", source: "const h = (a + b) / 2;\nwhile (x) {}", want: ["L2"] },
  { name: "division of names", source: "const h = a / b / c;\nwhile (x) {}", want: ["L2"] },
  { name: "quote in a comment", source: "// it's\nwhile (x) {}", want: ["L2"] },
  { name: "comment with a star", source: "/* a ' b */\nwhile (x) {}", want: ["L2"] },
  { name: "quote in a template", source: 'const t = `${a}"`;\nwhile (x) {}', want: ["L2"] },
  { name: "braces in a template", source: "const t = `${a} { }`;\nwhile (x) {}", want: ["L2"] },
  { name: "slashes in a template", source: "const t = `a//b`;\nwhile (x) {}", want: ["L2"] },
  { name: "decimal fraction in a condition", source: "const x = a?.5:1;\nwhile (x) {}", want: ["L2"] },
  { name: "empty", source: "", want: [] },
];

for (const item of ruleCases) check(`rules: ${item.name}`, rulesOf(item.source), item.want);

// Every rule has a message, and the rules of the cases above are the rules that exist.
const seen = new Set();
for (const item of ruleCases) {
  for (const rule of item.want) seen.add(rule);
}
check("every rule has a case here", [...seen].sort(), Object.keys(MESSAGES).sort());
for (const rule of Object.keys(MESSAGES)) check(`message of ${rule}`, MESSAGES[rule].length > 10, true);

// The place of a violation: the offset is where the token stands.
const offsetCases = [
  { name: "arrow", source: "const f = x => x;", rule: "F1", want: 12 },
  { name: "second line", source: "a;\nwhile (x) {}", rule: "L2", want: 3 },
];
for (const item of offsetCases) {
  const found = checkSource(item.source);
  check(`offset: ${item.name}`, [found[0].rule, found[0].offset], [item.rule, item.want]);
}

// ---------- The lexer ----------

function kindsOf(source) {
  const kinds = [];
  for (const token of tokenize(source)) kinds.push(`${token.type}:${token.value}`);
  return kinds;
}

const lexCases = [
  { name: "name and access", source: "a.b", want: ["name:a", "punct:.", "name:b"] },
  { name: "optional access", source: "a?.b", want: ["name:a", "punct:?.", "name:b"] },
  { name: "condition with a fraction", source: "a?.5:1", want: ["name:a", "punct:?", "number:.5", "punct::", "number:1"] },
  { name: "arrow", source: "x => 1", want: ["name:x", "punct:=>", "number:1"] },
  { name: "operators", source: "a === b !== c", want: ["name:a", "punct:===", "name:b", "punct:!==", "name:c"] },
  { name: "numbers", source: "1 0x1F 2.5e3 1_000 10n", want: ["number:1", "number:0x1F", "number:2.5e3", "number:1_000", "number:10n"] },
  { name: "strings", source: "\"a'b\" 'c\"d'", want: ["string:\"a'b\"", "string:'c\"d'"] },
  { name: "escaped quote", source: '"a\\"b" c', want: ['string:"a\\"b"', "name:c"] },
  { name: "division", source: "a / b / c", want: ["name:a", "punct:/", "name:b", "punct:/", "name:c"] },
  { name: "regular expression after =", source: "x = /a\\/b/g", want: ["name:x", "punct:=", "regex:/a\\/b/g"] },
  { name: "regular expression after return", source: "return /a/", want: ["name:return", "regex:/a/"] },
  { name: "division after a bracket", source: "(a) / 2", want: ["punct:(", "name:a", "punct:)", "punct:/", "number:2"] },
  { name: "comments are left out", source: "a // b\n/* c */ d", want: ["name:a", "name:d"] },
  { name: "template", source: "`a${b}c`", want: ["template:`a${b}c`"] },
  { name: "private name", source: "#hidden", want: ["name:#hidden"] },
];
for (const item of lexCases) check(`lexer: ${item.name}`, kindsOf(item.source), item.want);

// A template keeps the tokens of what stands in ${}.
const templateToken = tokenize("`a${b.c}${d}e${ {x: 1}.x }`")[0];
const inside = [];
for (const expr of templateToken.exprs) {
  const parts = [];
  for (const token of expr) parts.push(token.value);
  inside.push(parts.join(" "));
}
check("lexer: what stands in ${}", inside, ["b . c", "d", "{ x : 1 } . x"]);

const positionCases = [
  { name: "start", offset: 0, want: { line: 1, column: 1 } },
  { name: "in the first line", offset: 1, want: { line: 1, column: 2 } },
  { name: "start of the second line", offset: 3, want: { line: 2, column: 1 } },
  { name: "in the second line", offset: 4, want: { line: 2, column: 2 } },
  { name: "after the last newline", offset: 6, want: { line: 3, column: 1 } },
];
const starts = lineStartsOf("ab\ncd\n");
for (const item of positionCases) check(`position: ${item.name}`, positionOf(starts, item.offset), item.want);

// ---------- The baseline ----------

const found = [
  { file: "a.js", rule: "F1" },
  { file: "a.js", rule: "F1" },
  { file: "a.js", rule: "L2" },
  { file: "b.js", rule: "T1" },
];
const counts = countByFile(found);
check("baseline: counts", counts, { "a.js": { F1: 2, L2: 1 }, "b.js": { T1: 1 } });

const compareCases = [
  { name: "the same", counts, baseline: { "a.js": { F1: 2, L2: 1 }, "b.js": { T1: 1 } }, above: [], below: [] },
  {
    name: "one more",
    counts,
    baseline: { "a.js": { F1: 1, L2: 1 }, "b.js": { T1: 1 } },
    above: [{ file: "a.js", rule: "F1", count: 2, allowed: 1 }],
    below: [],
  },
  {
    name: "a file that is not in the baseline",
    counts,
    baseline: { "a.js": { F1: 2, L2: 1 } },
    above: [{ file: "b.js", rule: "T1", count: 1, allowed: 0 }],
    below: [],
  },
  {
    name: "one less",
    counts,
    baseline: { "a.js": { F1: 3, L2: 1 }, "b.js": { T1: 1 } },
    above: [],
    below: [{ file: "a.js", rule: "F1", count: 2, allowed: 3 }],
  },
  {
    name: "a file that is clean now",
    counts: { "a.js": { F1: 2, L2: 1 } },
    baseline: { "a.js": { F1: 2, L2: 1 }, "b.js": { T1: 1 } },
    above: [],
    below: [{ file: "b.js", rule: "T1", count: 0, allowed: 1 }],
  },
  { name: "no baseline at all", counts: { "a.js": { F1: 1 } }, baseline: {}, above: [{ file: "a.js", rule: "F1", count: 1, allowed: 1 - 1 }], below: [] },
];
for (const item of compareCases) check(`baseline: ${item.name}`, compare(item.counts, item.baseline), { above: item.above, below: item.below });

check("baseline: the first one is written", nextBaseline(counts, null), { baseline: counts });
check("baseline: lower is written", nextBaseline({ "a.js": { F1: 1 } }, { "a.js": { F1: 2 } }), { baseline: { "a.js": { F1: 1 } } });
check("baseline: higher is refused", nextBaseline(counts, { "a.js": { F1: 1, L2: 1 }, "b.js": { T1: 1 } }), {
  refused: [{ file: "a.js", rule: "F1", count: 2, allowed: 1 }],
});
check("baseline: the text is in a fixed order", formatBaseline({ "b.js": { T1: 1, F1: 2 }, "a.js": { L2: 1 } }),
  '{\n  "a.js": {\n    "L2": 1\n  },\n  "b.js": {\n    "F1": 2,\n    "T1": 1\n  }\n}\n');
check("baseline: nothing is an empty object", formatBaseline({}), "{}\n");

// ---------- The code that is wrong on purpose (TS5) ----------

// The first line of a file says what the checker must find: "// want: F1 L2".
function wantedIn(source) {
  const first = source.split("\n")[0];
  const marker = "want:";
  const text = first.slice(first.indexOf(marker) + marker.length).trim();
  return text === "" ? [] : text.split(/\s+/);
}

function filesIn(folder) {
  const names = readdirSync(path.join(testdata, folder)).sort();
  const files = [];
  for (const name of names) {
    if (name.endsWith(".js")) files.push({ name: `${folder}/${name}`, source: readFileSync(path.join(testdata, folder, name), "utf8") });
  }
  return files;
}

const bad = filesIn("bad");
const good = filesIn("ok");
check("testdata: there are files", [bad.length > 0, good.length > 0], [true, true]);
const rulesInBad = new Set();
for (const file of [...bad, ...good]) {
  const want = wantedIn(file.source);
  check(`testdata: ${file.name}`, rulesOf(file.source), want);
  for (const rule of want) rulesInBad.add(rule);
}
check("testdata: every rule has code that is wrong", [...rulesInBad].sort(), Object.keys(MESSAGES).sort());
for (const file of bad) check(`testdata: ${file.name} wants something`, wantedIn(file.source).length > 0, true);
for (const file of good) check(`testdata: ${file.name} wants nothing`, wantedIn(file.source), []);

// ---------- The command ----------

function run(args) {
  const result = spawnSync(process.execPath, [path.join(tools, "check-rules.mjs"), ...args], { cwd: root, encoding: "utf8" });
  return { code: result.status, out: `${result.stdout}${result.stderr}` };
}

const commandCases = [
  { name: "bad code stops", args: [path.join(testdata, "bad")], code: 1, has: "above the baseline" },
  { name: "bad code is listed", args: ["--list", path.join(testdata, "bad", "types.js")], code: 1, has: "types.js:2:7  T4" },
  { name: "good code passes", args: [path.join(testdata, "ok")], code: 0, has: "0 violations in 1 files" },
  { name: "good code is listed as clean", args: ["--list", path.join(testdata, "ok")], code: 0, has: "0 violations" },
  { name: "an unknown option", args: ["--nothing"], code: 2, has: "unknown option --nothing" },
];
for (const item of commandCases) {
  const result = run(item.args);
  check(`command: ${item.name}: exit code`, result.code, item.code);
  check(`command: ${item.name}: output`, result.out.includes(item.has), true);
}

// ---------- Our own tools follow the rules ----------

const ownFiles = ["tools/check-rules.mjs", "tools/test-rules.mjs", "tools/rules/lexer.mjs", "tools/rules/rules.mjs", "tools/rules/baseline.mjs"];
for (const file of ownFiles) {
  const source = readFileSync(path.join(root, file), "utf8");
  const lineStarts = lineStartsOf(source);
  const lines = [];
  for (const item of checkSource(source)) {
    const { line } = positionOf(lineStarts, item.offset);
    lines.push(`${item.rule}@${line}`);
  }
  check(`own tools: ${file}`, lines, []);
}

console.log(`test-rules: ${checks} checks ok`);
