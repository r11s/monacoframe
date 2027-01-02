// Tests of the checker of the rules:  node tools/test-rules.mjs
// The lexer, the rules, the baseline, the command, and the code in tools/testdata/rules that is wrong on purpose (TS5).
// The tests are tables (TS3): a name, an input and what is wanted. A failure says the name, what was got and what was wanted.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compare, countByFile, formatBaseline, nextBaseline } from "./rules/baseline.mjs";
import { lineStartsOf, positionOf, tokenize } from "./rules/lexer.mjs";
import { declaredNames } from "./rules/names.mjs";
import { ADVICE, checkSource, MESSAGES } from "./rules/rules.mjs";
import { check, checksDone } from "./testhelp.mjs";

const tools = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(tools, "..");
const testdata = path.join(tools, "testdata", "rules");

// Every rule that a piece of code breaks, in the order of the places.
function allRulesOf(source) {
  const rules = [];
  for (const found of checkSource(source)) rules.push(found.rule);
  return rules;
}

// The same without F6 (the short names of the small pieces below are not the point there).
function rulesOf(source) {
  const rules = [];
  for (const rule of allRulesOf(source)) {
    if (rule !== "F6") rules.push(rule);
  }
  return rules;
}

// The names that the code declares.
function declaredOf(source) {
  const names = [];
  for (const token of declaredNames(tokenize(source))) names.push(token.value);
  return names;
}

// The names that F6 finds too short.
function shortOf(source) {
  const names = [];
  for (const found of checkSource(source)) {
    if (found.rule === "F6") names.push(/^[\w$]+/.exec(source.slice(found.offset))[0]);
  }
  return names;
}

// ---------- The rules, one piece of code each ----------

// The code of a constant that holds the text in backticks.
function inTemplate(text) {
  return ["const s = `", text, "`;"].join("");
}

// A function of `lines` lines in all, with a line above it (the comment, or nothing) and a head like "export async ".
function longFunction(lines, above, head = "") {
  const body = Array(lines - 2).fill("  work();").join("\n");
  return [above, `${head}function job() {`, body, "}"].join("\n");
}

// A template of `lines` lines, each the same text.
function markup(text, lines) {
  return inTemplate(Array(lines).fill(text).join("\n"));
}

// A long template inside the ${...} of another one.
const innerLong = ["`", Array(9).fill("<p>x</p>").join("\n"), "`"].join("");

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

  // E4: a catch that does nothing says why
  { name: "empty catch", source: "try { f(); } catch {}", want: ["E4"] },
  { name: "empty catch with a name", source: "try { f(); } catch (error) {}", want: ["E4"] },
  { name: "empty catch with blanks", source: "try { f(); } catch (error) {\n  \n}", want: ["E4"] },
  { name: "catch with a comment", source: "try { f(); } catch { /* the file may be gone */ }", want: [] },
  { name: "catch with a line comment", source: "try { f(); } catch (error) {\n  // nothing to do\n}", want: [] },
  { name: "catch with code", source: "try { f(); } catch (error) { report(error); }", want: [] },
  { name: "catch with a name and a comment", source: "try { f(); } catch (error) { /* why */ }", want: [] },
  { name: "empty catch in a template", source: "const t = `${(() => { try { f(); } catch {} })()}`;", want: ["T2", "F1", "E4"] },
  { name: "catch with a comment in a template", source: "const t = `${(() => { try { f(); } catch { /* why */ } })()}`;", want: ["T2", "F1"] },
  { name: "catch as a property", source: "o.catch();", want: ["E3"] },
  { name: "catch as a key", source: "const o = { catch: 1 };", want: [] },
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

  // T8: text to number with Number
  { name: "parseInt", source: "const n = parseInt(text, 10);", want: ["T8"] },
  { name: "parseFloat", source: "const n = parseFloat(text);", want: ["T8"] },
  { name: "Number.parseInt", source: "const n = Number.parseInt(text, 16);", want: ["T8"] },
  { name: "unary plus after =", source: "const n = +text;", want: ["T8"] },
  { name: "unary plus in a call", source: "use(+text, +other);", want: ["T8", "T8"] },
  { name: "unary plus after return", source: "function go() { return +text; }", want: ["T8"] },
  { name: "unary plus after a sum", source: "const n = a + +b;", want: ["T8"] },
  { name: "unary plus after typeof", source: "const n = typeof +text;", want: ["T8"] },
  { name: "unary plus before a text", source: 'const n = +"5";', want: ["T8"] },
  { name: "text and unary plus", source: 'const n = "a" + +b;', want: ["T1", "T8"] },
  { name: "Number", source: "const n = Number(text); const m = Number(`0x${pair}`);", want: [] },
  { name: "a sum is no sign", source: "const n = a + b; const m = (a) + b; const k = list[0] + 1; const j = 1 + 2; const i = f(a) + g(b);", want: [] },
  { name: "a sum after a bracket that closes", source: "const n = {} + 1; const m = [] + 1;", want: [] },
  { name: "unary plus after case and throw", source: "switch (a) { case +b: break; } throw +c;", want: ["T8", "T8"] },
  { name: "minus and the others are fine", source: "const n = -text; const m = !text; a += 1; i++; ++i; a--;", want: [] },
  { name: "a name that is no call", source: "const o = { parseInt: 1 }; use(o.parseInt, parseFloat);", want: [] },

  // F7: a function of 10 lines or more has a comment directly above it
  { name: "ten lines without a comment", source: longFunction(10, ""), want: ["F7"] },
  { name: "nine lines need no comment", source: longFunction(9, ""), want: [] },
  { name: "ten lines with a comment", source: longFunction(10, "// Does the job."), want: [] },
  { name: "a comment of three lines", source: longFunction(12, "// Does the job,\n// and this is\n// the reason."), want: [] },
  { name: "a blank line between comment and function", source: longFunction(10, "// Does the job.\n"), want: ["F7"] },
  { name: "biome-ignore is no comment of the function", source: longFunction(10, "// biome-ignore lint/x: y"), want: ["F7"] },
  { name: "a code line above is no comment", source: longFunction(10, "const a = 1;"), want: ["F7"] },
  { name: "a block comment above", source: longFunction(10, "/* Does the job. */"), want: [] },
  { name: "export without a comment", source: longFunction(10, "", "export "), want: ["F7"] },
  { name: "the comment stands above export", source: longFunction(10, "// Does the job.", "export "), want: [] },
  { name: "export async without a comment", source: longFunction(10, "", "export async "), want: ["F7"] },
  { name: "export async with a comment", source: longFunction(10, "// Does the job.", "export async "), want: [] },
  { name: "export default without a comment", source: longFunction(10, "", "export default "), want: ["F7"] },
  { name: "an indented comment counts", source: longFunction(10, "  // Does the job.", "  ").replace(/\n/g, "\n  ").replace(/^  /, ""), want: [] },
  { name: "a long function inside a function", source: ["// Outer.", "function outer() {", longFunction(10, "", "  "), "}"].join("\n"), want: ["F7"] },
  { name: "a commented long function inside a function", source: ["// Outer.", "function outer() {", longFunction(10, "  // Inner.", "  "), "}"].join("\n"), want: [] },
  { name: "braces in the head and in texts do not end it early", source: ["function job(first = {}) {", '  const a = "}";', "  const b = `${first}}`;", "  work();", "  work();", "  work();", "  work();", "  work();", "  work();", "}"].join("\n"), want: ["F7"] },
  { name: "two functions, one with a comment", source: [longFunction(10, "// One."), longFunction(10, "")].join("\n"), want: ["F7"] },
  { name: "a method called function is no function", source: "item.function(1);", want: [] },

  // T9: HTML or CSS of more than 8 lines is a file
  { name: "CSS of nine lines", source: markup("a { b: c; }", 9), want: ["T9"] },
  { name: "CSS of eight lines", source: markup("a { b: c; }", 8), want: [] },
  { name: "HTML of nine lines", source: markup("<div>x</div>", 9), want: ["T9"] },
  { name: "HTML of eight lines", source: markup("<div>x</div>", 8), want: [] },
  { name: "a closing tag is markup", source: markup("</p>", 9), want: ["T9"] },
  { name: "a comment of HTML is markup", source: markup("<!-- x -->", 9), want: ["T9"] },
  { name: "a list of words is no markup", source: markup("id class style transform viewBox xml:space", 20), want: [] },
  { name: "a long text is no markup", source: markup("one sentence, a < b and a > b; that is all", 20), want: [] },
  { name: "a long text with a brace is no markup", source: markup("the {name} of the file", 20), want: [] },
  { name: "markup in a string of one line", source: 'const s = "<div>x</div> a { b: c; }";', want: [] },
  { name: "markup with places", source: markup("<p>${a}</p>", 9), want: ["T9"] },
  { name: "a long text in a place is its own text", source: inTemplate(`\${${innerLong}}`), want: ["T9", "T2", "T9"] },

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

// F6: the names that the code declares, and which of them are too short (three letters at least; i j k n x y id at ui are fine).
const nameCases = [
  { name: "const", source: "const a = 1;", declared: ["a"], short: ["a"] },
  { name: "let and var", source: "let a = 1; var bb = 2;", declared: ["a", "bb"], short: ["a", "bb"] },
  { name: "three letters", source: "const abc = 1;", declared: ["abc"], short: [] },
  { name: "two names in one line", source: "const first = f(1, 2), b = { x: 1, y: [1, 2] }, third = 3;", declared: ["first", "b", "third"], short: ["b"] },
  { name: "without a value", source: "let a, bcd;", declared: ["a", "bcd"], short: ["a"] },
  { name: "the allowed names", source: "const i = 1, j = 1, k = 1, n = 1, x = 1, y = 1, id = 1, at = 1, ui = 1, t = 1, $ = 1;", declared: ["i", "j", "k", "n", "x", "y", "id", "at", "ui", "t", "$"], short: [] },
  { name: "dollar and upper case", source: "const ID = 1; const Ok = 2; const T = 3; const _ = 4;", declared: ["ID", "Ok", "T", "_"], short: ["ID", "Ok", "T", "_"] },
  { name: "object pattern", source: "const { a, b: c, ...rest } = o;", declared: ["a", "c", "rest"], short: ["a", "c"] },
  { name: "object pattern with a default", source: "const { a = f(1, 2), name } = o;", declared: ["a", "name"], short: ["a"] },
  { name: "computed key in a pattern", source: "const { [key]: v } = o;", declared: ["v"], short: ["v"] },
  { name: "nested pattern", source: "const { a: { b }, list: [c, , dd] } = o;", declared: ["b", "c", "dd"], short: ["b", "c", "dd"] },
  { name: "array pattern", source: "const [a, , bcd = g(1, 2), ...more] = o;", declared: ["a", "bcd", "more"], short: ["a"] },
  { name: "function", source: "function go(a, bcd = 1, ...more) {}", declared: ["go", "a", "bcd", "more"], short: ["go", "a"] },
  { name: "function with patterns", source: "function go({ a, b }, [c]) {}", declared: ["go", "a", "b", "c"], short: ["go", "a", "b", "c"] },
  { name: "async function and generator", source: "async function load(a) {} function* walk(bb) {}", declared: ["load", "a", "walk", "bb"], short: ["a", "bb"] },
  { name: "function expression with a name", source: "const run = function named(a) {};", declared: ["run", "named", "a"], short: ["a"] },
  { name: "method in an object", source: "const menu = { run(ev) {}, async load(e) {}, get size() {} };", declared: ["menu", "ev", "e"], short: ["ev", "e"] },
  { name: "catch", source: "try { f(); } catch (e) { g(); }", declared: ["e"], short: ["e"] },
  { name: "catch without a name", source: "try { f(); } catch { g(); }", declared: [], short: [] },
  { name: "loop", source: "for (const p of list) {} for (let i = 0, n = 3; i < n; i++) {}", declared: ["p", "i", "n"], short: ["p"] },
  { name: "a call is not a method", source: "if (a) { go(b) }\nwhile (c) { stop(d) }", declared: [], short: [] },
  { name: "property and key are not declared", source: "o.a = 1; o.b(c); const other = { d: 1 }; o.const = 1;", declared: ["other"], short: [] },
  { name: "a name in a template", source: "const text = `${a}`; const more = `${f((bb) => 1)}`;", declared: ["text", "more"], short: [] },
  { name: "in operator in a value", source: "const found = key in map, other = 2, bc = 3;", declared: ["found", "other", "bc"], short: ["bc"] },
  { name: "if is not a method", source: "function go() { if (a) { run(); } while (b) { run(); } }", declared: ["go"], short: ["go"] },
  { name: "catch and function as property", source: "p.catch(e); o.function(a, b);", declared: [], short: [] },
  { name: "default of a parameter with a call", source: "function go(a = f(x, yy), bcd) {}", declared: ["go", "a", "bcd"], short: ["go", "a"] },
  { name: "array pattern and what follows", source: "const [a, b] = o; const cde = 1;", declared: ["a", "b", "cde"], short: ["a", "b"] },
  { name: "const as a property", source: "o.let = 1; o.var = 2;", declared: [], short: [] },
];
for (const item of nameCases) {
  check(`names: ${item.name}: declared`, declaredOf(item.source), item.declared);
  check(`names: ${item.name}: too short`, shortOf(item.source), item.short);
}

// Every rule has a message, and the rules of the cases above are the rules that exist.
const seen = new Set(["F6"]);
for (const item of ruleCases) {
  for (const rule of item.want) seen.add(rule);
}
check("advice is a rule that exists", [...ADVICE].sort(), ["F6", "F7", "T2"]);
check("every rule has a case here", [...seen].sort(), Object.keys(MESSAGES).sort());
for (const rule of Object.keys(MESSAGES)) check(`message of ${rule}`, MESSAGES[rule].length > 10, true);

// The place of a violation: the offset is where the token stands.
const offsetCases = [
  { name: "arrow", source: "const f = x => x;", rule: "F1", want: 12 },
  { name: "second line", source: "a;\nwhile (x) {}", rule: "L2", want: 3 },
];
for (const item of offsetCases) {
  const found = [];
  for (const one of checkSource(item.source)) {
    if (one.rule !== "F6") found.push(one);
  }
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
  check(`testdata: ${file.name}`, allRulesOf(file.source), want);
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
  { name: "advice does not stop", args: [path.join(testdata, "bad", "names.js")], code: 0, has: "0 above the baseline" },
  { name: "advice is shown", args: [path.join(testdata, "bad", "names.js")], code: 0, has: "5 advice (they do not stop the check)" },
  { name: "advice is named in the output", args: [path.join(testdata, "bad", "names.js")], code: 0, has: "names.js:2:7  F6  (advice) " },
  { name: "advice is marked in the list", args: ["--list", path.join(testdata, "bad", "names.js")], code: 0, has: "F6  (advice) " },
  { name: "advice does not hide a rule that must hold", args: [path.join(testdata, "bad", "text.js")], code: 1, has: "5 advice" },
  { name: "T8 is listed", args: ["--list", path.join(testdata, "bad", "numbers.js")], code: 1, has: "numbers.js:2:15  T8" },
  { name: "an unknown option", args: ["--nothing"], code: 2, has: "unknown option --nothing" },
];
for (const item of commandCases) {
  const result = run(item.args);
  check(`command: ${item.name}: exit code`, result.code, item.code);
  check(`command: ${item.name}: output`, result.out.includes(item.has), true);
}

// ---------- Our own tools follow the rules ----------

const ownFiles = ["tools/check-rules.mjs", "tools/test-rules.mjs", "tools/testhelp.mjs", "tools/rules/lexer.mjs", "tools/rules/rules.mjs", "tools/rules/names.mjs", "tools/rules/tokenutil.mjs", "tools/rules/baseline.mjs", "tools/rules/comments.mjs", "tools/check-syntax.mjs", "tools/check-gofmt.mjs", "tools/test-gofmt.mjs", "tools/test-syntax.mjs", "tools/syntax/css.mjs", "tools/syntax/engine.mjs", "tools/syntax/general.mjs", "tools/syntax/html.mjs", "tools/syntax/links.mjs", "tools/syntax/markdown.mjs"];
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

const total = checksDone();
console.log(`test-rules: ${total} checks ok`);
