// Tests of the syntax check (tools/check-syntax.mjs and tools/syntax/): every code is provoked by a small text,
// the links are tested with a fake file system, the command is run on testdata/syntax/, and the list of codes in
// docs/dev/rules/checks.md is the list of the code.

import { readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, checksDone } from "./testhelp.mjs";
import { askable, scanCss } from "./syntax/css.mjs";
import { openEngine } from "./syntax/engine.mjs";
import { checkGeneral, checkJson } from "./syntax/general.mjs";
import { checkHtml } from "./syntax/html.mjs";
import { linkProblem } from "./syntax/links.mjs";
import { checkMarkdown } from "./syntax/markdown.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const provoked = new Set();

// The codes of the findings, in the order of the text; every code is noted as provoked.
function codesOf(found) {
  const sorted = [...found].sort(byOffset);
  const codes = [];
  for (const item of sorted) {
    codes.push(item.code);
    provoked.add(item.code);
  }
  return codes;
}

// What `describe` says of each item, in a list.
function collect(items, describe) {
  const list = [];
  for (const item of items) list.push(describe(item));
  return list;
}

function byOffset(first, second) {
  return first.offset - second.offset;
}

// ---------- HTML ----------

const PAGE = '<!doctype html><html><head><meta charset="utf-8"><title>t</title></head><body>BODY</body></html>';

function page(body) {
  return PAGE.replace("BODY", body);
}

const htmlCases = [
  ["a good page", page("<h1 id=top>a</h1><p>text"), {}, []],
  ["a comment is not closed (SH1)", "<p>a</p><!-- x", { fragment: true }, ["SH1"]],
  ["a declaration is not closed (SH2)", "<!doctype html", { fragment: true }, ["SH2"]],
  ["a quote is not closed (SH3)", '<a href="x>text</a>', { fragment: true }, ["SH3"]],
  ["a value without quotes has a quote (SH4)", '<a href=x"y">a</a>', { fragment: true }, ["SH4"]],
  ["a tag is not closed (SH5)", '<div class="a"', { fragment: true }, ["SH5"]],
  ["a script is not closed (SH6)", "<script>var a = 1;", { fragment: true }, ["SH6"]],
  ["a style is not closed (SH6)", "<style>a { }", { fragment: true }, ["SH6"]],
  ["an attribute twice (SH7)", '<img src="a" src="b">', { fragment: true }, ["SH7"]],
  ["an attribute in different case is the same (SH7)", '<img alt="a" ALT="b">', { fragment: true }, ["SH7"]],
  ["an empty id (SH8)", '<div id=""></div>', { fragment: true }, ["SH8"]],
  ["an id with a space (SH8)", '<div id="a b"></div>', { fragment: true }, ["SH8"]],
  ["an id twice (SH9)", '<div id="a"></div><p id="a"></p>', { fragment: true }, ["SH9"]],
  ["an end tag of a void tag (SH10)", "<p>a</br></p>", {}, ["SH10"]],
  ["an end tag without a start tag (SH11)", "<div></div></div>", {}, ["SH11"]],
  ["a tag is not closed before an end tag (SH12)", "<div><span></div>", {}, ["SH12"]],
  ["a tag is not closed at the end (SH12)", "<div><b>", {}, ["SH12", "SH12"]],
  ["no doctype, title and charset (SH13 SH14 SH15)", "<html><body></body></html>", {}, ["SH13", "SH14", "SH15"]],
  ["a text without <html> is no page", "<p>a</p>", {}, []],
  ["a page is asked for", "<p>a</p>", { page: true }, ["SH13", "SH14", "SH15"]],
  ["an svg file without xmlns (SH16)", '<svg viewBox="0 0 1 1"><g/></svg>', { xml: true }, ["SH16"]],
  ["a good svg file", '<svg xmlns="http://www.w3.org/2000/svg"><g><path d="M0 0"/></g></svg>', { xml: true }, []],
  ["an svg tag that is not closed (SH12)", '<svg xmlns="x"><g><path d="M0 0"></g></svg>', { xml: true }, ["SH12"]],
  ["a slash on a tag in HTML (SH17)", "<div/>", {}, ["SH17"]],
  ["a slash on a tag inside an svg is fine", '<svg><path d="M0 0"/></svg>', {}, []],
  ["a slash on a void tag is fine", '<br/><img src="a"/>', {}, []],
  ["a tag that is void in HTML is not void in XML (SH12)", '<svg xmlns="x"><br></svg>', { xml: true }, ["SH12"]],
  ["a tag with an optional end in XML is not closed (SH12)", '<svg xmlns="x"><p></svg>', { xml: true }, ["SH12"]],
  ["a tag with an optional end in XML is not closed at the end (SH12)", '<svg xmlns="x"><p>', { xml: true }, ["SH12", "SH12"]],
  ["a tag with a slash is no raw text in XML", '<svg xmlns="x"><style/><g/></svg>', { xml: true }, []],
  ["a page is turned off", "<html><body></body></html>", { page: false }, []],
  ["a doctype that is not html (SH13)", '<!doctype svg><html><head><meta charset="x"><title>t</title></head></html>', {}, ["SH13"]],
  ["a block ends a paragraph, so the end tag is stray (SH11)", "<p>a<div>b</div></p>", {}, ["SH11"]],
  ["end tags may be left out: li", "<ul><li>a<li>b</ul>", {}, []],
  ["end tags may be left out: p", "<p>a<p>b<div>c</div>", {}, []],
  ["end tags may be left out: dt dd", "<dl><dt>a<dd>b<dt>c<dd>d</dl>", {}, []],
  ["end tags may be left out: table", "<table><tr><td>a<td>b<tr><td>c<th>d</table>", {}, []],
  ["a < in a script and a tag in a comment are no tags", '<script>if (1 < 2 && "</b>") {}</script><!-- <div> -->', {}, []],
  ["a lone < in a text", "<p>1 < 2</p>", {}, []],
  ["a fragment may leave tags for other pieces", "</details><summary>a</summary>", { fragment: true }, []],
  ["an attribute without a value", "<input disabled><p hidden>a</p>", {}, []],
];

for (const [name, text, options, want] of htmlCases) {
  check(`html: ${name}`, codesOf(checkHtml(text, options).found), want);
}

const linked = checkHtml('<a href="a.html#x">1</a><img src=b.png><a name="old" id="new"></a><link href="c.css">', { fragment: true });
check("html: links", collect(linked.links, linkText), ["a href a.html#x", "img src b.png", "link href c.css"]);
check("html: ids and anchors", [...linked.ids.keys()], ["old", "new"]);
check("html: the offset of a problem", checkHtml("<p>a</p>\n<img src=a src=b>", { fragment: true }).found[0].offset, 20);

function linkText(link) {
  return `${link.kind} ${link.value}`;
}

// ---------- CSS ----------

const cssCases = [
  ["a good style sheet", "a { color: red; margin: 0 }\n@media (min-width: 1px) { b { color: blue } }\n@import url(x.css);", []],
  ["a comment is not closed (SC1)", "a { color: red } /* open", ["SC1"]],
  ["a string is not closed (SC2)", 'a { content: "open; }', ["SC2"]],
  ["text outside of a rule (SC3)", "color: red;", ["SC3"]],
  ["text at the end (SC3)", "a { color: red }\nb", ["SC3"]],
  ["a declaration in @media (SC4)", "@media print { color: red; }", ["SC4"]],
  ["not a declaration (SC5)", "a { just text }", ["SC5"]],
  ["no value (SC6)", "a { color: ; }", ["SC6"]],
  ["a parenthesis is not opened (SC7)", "a { color: red) }", ["SC7"]],
  ["a parenthesis is not closed (SC7, and so the block: SC10)", "a { color: rgb(1, 2 }", ["SC10", "SC7"]],
  ["a rule without a selector (SC8)", "{ color: red }", ["SC8"]],
  ["a } too much (SC9)", "a { color: red } }", ["SC9"]],
  ["a block is not closed (SC10)", "a { color: red", ["SC10"]],
  ["a ; and } in a string and in url() are no ends", 'a::before { content: "};{"; background: url(data:image/png;base64,AAA=) }', []],
  ["a comment between the parts", "a /* x */ { /* y */ color: /* z */ red; }", []],
  ["a string that runs over the end of the line (SC2)", 'a { content: "x;\n}\nb { content: y" }', ["SC2"]],
  ["nested rules", ".a { color: red; & .b { color: blue; } }", []],
  ["keyframes", "@keyframes k { from { opacity: 0 } 50% { opacity: 1 } to { opacity: 0 } }", []],
  ["a last declaration without ;", ".a { color: red !important }", []],
];

for (const [name, text, want] of cssCases) {
  check(`css: ${name}`, codesOf(scanCss(text).found), want);
}

const scanned = scanCss("@font-face { src: url(a.woff) }\n.a, b > c:hover { color: red; margin: 0 }\n@media (min-width: 1px) { d { top: 0 } }");
check("css: the rules", collect(scanned.rules, ruleText), ["@font-face", ".a, b > c:hover", "@media (min-width: 1px)", "d"]);
check("css: the declarations", collect(scanned.decls, declText), ["src:font-face", "color:", "margin:", "top:"]);

check("css: a name of @font-face is not asked", askable({ prop: "src", inside: "font-face" }), false);
check("css: a name with a vendor prefix is not asked", askable({ prop: "-moz-appearance", inside: "" }), false);
check("css: a custom property is asked", askable({ prop: "--main", inside: "" }), true);
check("css: a name is asked", askable({ prop: "color", inside: "media" }), true);

function ruleText(rule) {
  return rule.text;
}

function declText(decl) {
  return `${decl.prop}:${decl.inside}`;
}

// ---------- Markdown ----------

const mdCases = [
  ["a good text", "# A\n\ntext [a](#a) [b](x.md)\n\n```js\ncode\n```\n", []],
  ["a fence that is not closed (SM1)", "text\n\n```js\ncode\n", ["SM1"]],
  ["a fence of tildes that is closed", "~~~\ncode\n~~~\n", []],
  ["a longer fence closes a shorter one", "```\ncode\n````\n", []],
  ["a shorter fence does not close a longer one (SM1)", "````\ncode\n```\n", ["SM1"]],
  ["a reference link without a definition (SM2)", "text [a][nowhere] more", ["SM2"]],
  ["a reference link with its definition", "text [a][here]\n\n[here]: x.md\n", []],
  ["a reference link in a list is reported once (SM2)", "- see [a][nowhere]\n", ["SM2"]],
  ["a reference in code is no link", "text `[a][b]` more\n", []],
  ["a row with too many cells (SM3)", "| a | b |\n|---|---|\n| 1 | 2 | 3 |\n", ["SM3"]],
  ["a row with too few cells (SM3)", "| a | b |\n|---|---|\n| 1 |\n", ["SM3"]],
  ["a pipe in code that splits a cell (SM3)", "| a | b |\n|---|---|\n| `x || y` | 2 |\n", ["SM3"]],
  ["an escaped pipe in code", "| a | b |\n|---|---|\n| `x \\|\\| y` | 2 |\n", []],
  ["HTML with a quote that is not closed (SH3)", '<p align="center>text</p>\n', ["SH3"]],
  ["HTML that is opened and closed in two pieces", "<details>\n<summary>a</summary>\n\ntext\n\n</details>\n", []],
];

for (const [name, text, want] of mdCases) {
  check(`markdown: ${name}`, codesOf(checkMarkdown(text).found), want);
}

const markdown = checkMarkdown("# One\n\n## Two words\n\n## Two words\n\n[a](#one) ![b](p.png) <a href=\"q.html\">c</a>\n");
check("markdown: heading ids", [...markdown.ids], ["one", "two-words", "two-words-1"]);
check("markdown: links", collect(markdown.links, linkText), ["link #one", "image p.png", "a href q.html"]);
check("markdown: the offset of a link", markdown.links[0].offset, 35);
check("markdown: the offsets of the same link twice", collect(checkMarkdown("[a](x.md)\n\n[a](x.md)\n").links, offsetText), [0, 11]);

function offsetText(link) {
  return link.offset;
}

// ---------- Links (a fake file system) ----------

const fakeFiles = new Map();
fakeFiles.set(path.resolve("/site/a.md"), new Set(["top"]));
fakeFiles.set(path.resolve("/site/b.png"), null);
const context = {
  file: path.resolve("/site/index.md"),
  ownIds: new Set(["here"]),
  exists: existsFake,
  idsOf: idsOfFake,
};

function existsFake(full) {
  return fakeFiles.has(full);
}

function idsOfFake(full) {
  return fakeFiles.get(full);
}

const linkCases = [
  ["an anchor in the file", "#here", null],
  ["an anchor that is missing (SL2)", "#there", "SL2"],
  ["a file", "a.md", null],
  ["a file that is missing (SL3)", "c.md", "SL3"],
  ["an anchor in another file", "a.md#top", null],
  ["an anchor missing in another file (SL4)", "a.md#bottom", "SL4"],
  ["a file without anchors accepts one", "b.png#x", null],
  ["an empty address (SL1)", "  ", "SL1"],
  ["https is not looked at", "https://example.org/x", null],
  ["mailto is not looked at", "mailto:a@b.c", null],
  ["a place of a template is not looked at", "{{link}}", null],
  ["an address from the root is not looked at", "/docs/x.html", null],
  ["a query is left out", "a.md?x=1#top", null],
  ["an address with %20", "a%2Emd", null],
  ["an address with a bad %", "a%.md", "SL3"],
];

for (const [name, value, want] of linkCases) {
  const problem = linkProblem({ value, kind: "link" }, context);
  const code = problem ? problem.code : null;
  if (code) provoked.add(code);
  check(`links: ${name}`, code, want);
}

// ---------- JSON and what holds for every file ----------

check("json: good", codesOf(checkJson('{ "a": [1, 2] }')), []);
check("json: a comma too much (SJ1)", codesOf(checkJson('{ "a": 1, }')), ["SJ1"]);
check("json: a byte order mark is only SG1", codesOf(checkJson('\ufeff{ "a": 1 }')), []);
check("json: the position", checkJson('{ "a": 1, }')[0].offset, 10);
check("general: good", codesOf(checkGeneral("a\nb\n")), []);
check("general: a byte order mark (SG1)", codesOf(checkGeneral("\ufeffa")), ["SG1"]);
check("general: CR (SG2)", codesOf(checkGeneral("a\r\nb\r\n")), ["SG2"]);

// ---------- The command, run on testdata/syntax/ ----------

function runCheck(args) {
  const run = spawnSync(process.execPath, [path.join(root, "tools", "check-syntax.mjs"), ...args], { cwd: root, encoding: "utf8" });
  const lines = [];
  for (const line of run.stdout.split("\n")) {
    if (line !== "") lines.push(line);
  }
  return { status: run.status, lines };
}

// "file:line:column  CODE" of a line of the output.
function shortLine(line) {
  return line.split("  ").slice(0, 2).join(" ");
}

const good = runCheck(["tools/testdata/syntax/ok"]);
check("command: good files, the exit code", good.status, 0);
check("command: good files, the output", good.lines.slice(-1), ["check-syntax: 0 problems in 7 files"]);

const bad = runCheck(["--no-engine", "tools/testdata/syntax/bad"]);
const wantBad = [
  "tools/testdata/syntax/bad/data.json:1:9 SJ1",
  "tools/testdata/syntax/bad/notes.md:3:19 SL2",
  "tools/testdata/syntax/bad/notes.md:3:36 SL3",
  "tools/testdata/syntax/bad/notes.md:3:53 SM2",
  "tools/testdata/syntax/bad/notes.md:3:76 SL4",
  "tools/testdata/syntax/bad/notes.md:7:1 SM3",
  "tools/testdata/syntax/bad/notes.md:8:1 SM3",
  "tools/testdata/syntax/bad/notes.md:10:24 SL3",
  "tools/testdata/syntax/bad/notes.md:10:50 SH7",
  "tools/testdata/syntax/bad/notes.md:12:1 SM1",
  "tools/testdata/syntax/bad/page.html:1:1 SH13",
  "tools/testdata/syntax/bad/page.html:1:1 SH14",
  "tools/testdata/syntax/bad/page.html:1:1 SH15",
  "tools/testdata/syntax/bad/page.html:3:19 SH12",
  "tools/testdata/syntax/bad/page.html:4:6 SH9",
  "tools/testdata/syntax/bad/page.html:5:6 SH8",
  "tools/testdata/syntax/bad/page.html:6:4 SL2",
  "tools/testdata/syntax/bad/page.html:6:26 SL3",
  "tools/testdata/syntax/bad/page.html:6:55 SL4",
  "tools/testdata/syntax/bad/page.html:6:90 SL1",
  "tools/testdata/syntax/bad/page.html:7:6 SL3",
  "tools/testdata/syntax/bad/page.html:7:18 SH7",
  "tools/testdata/syntax/bad/page.html:7:18 SL3",
  "tools/testdata/syntax/bad/page.html:8:4 SH4",
  "tools/testdata/syntax/bad/page.html:8:4 SL3",
  "tools/testdata/syntax/bad/page.html:9:1 SH17",
  "tools/testdata/syntax/bad/page.html:10:1 SH10",
  "tools/testdata/syntax/bad/page.html:11:1 SH11",
  "tools/testdata/syntax/bad/page.html:12:1 SH1",
  "tools/testdata/syntax/bad/shape.svg:1:1 SH16",
  "tools/testdata/syntax/bad/shape.svg:2:6 SH12",
  "tools/testdata/syntax/bad/style.css:4:27 SC4",
  "tools/testdata/syntax/bad/style.css:6:6 SC6",
  "tools/testdata/syntax/bad/style.css:7:6 SC5",
  "tools/testdata/syntax/bad/style.css:8:1 SC8",
  "tools/testdata/syntax/bad/style.css:9:17 SC2",
];
const badShort = [];
for (const line of bad.lines.slice(0, -1)) badShort.push(shortLine(line));
check("command: bad files, the exit code", bad.status, 1);
check("command: bad files, the findings", badShort, wantBad);
check("command: bad files, the last line", bad.lines.slice(-1), [`check-syntax: ${wantBad.length} problems in 5 files`]);
check("command: a wrong option", runCheck(["--nope"]).status, 2);

// ---------- The browser as the judge of the names in CSS ----------

const engine = await openEngine();
if (engine) {
  const answer = await engine.ask(
    [
      { prop: "color", value: "red" },
      { prop: "colr", value: "blue" },
      { prop: "color", value: "#zz" },
      { prop: "margin", value: "var(--x)" },
      { prop: "color", value: "red !important" },
    ],
    [{ text: "a:hover" }, { text: "b:nope(1)" }, { text: "@media (min-width: 1px)" }, { text: ".a::before" }, { text: "@keyframes k" }, { text: "@media (" }],
  );
  await engine.close();
  check("engine: the declarations that are wrong", answer.badDecls, [1, 2]);
  check("engine: the rules that are wrong", answer.badRules, [1, 5]);
  const withEngine = runCheck(["tools/testdata/syntax/bad/style.css"]);
  const extra = [];
  for (const line of withEngine.lines.slice(0, -1)) extra.push(shortLine(line));
  check("command: the browser finds the names", onlyEngineCodes(extra), [
    "tools/testdata/syntax/bad/style.css:1:17 SC11",
    "tools/testdata/syntax/bad/style.css:5:1 SC12",
    "tools/testdata/syntax/bad/style.css:5:13 SC11",
  ]);
  provoked.add("SC11");
  provoked.add("SC12");
} else {
  console.log("test-syntax: the browser is not there, the checks of CSS names are skipped (npm install, playwright install chromium)");
}

function onlyEngineCodes(lines) {
  const kept = [];
  for (const line of lines) {
    if (line.endsWith("SC11") || line.endsWith("SC12")) kept.push(line);
  }
  return kept;
}

// ---------- The codes: the code, the tests and the document say the same ----------

// The codes (SH1 ...) that the tools of the syntax check name.
function codesInSource() {
  const codes = new Set();
  const files = [path.join(root, "tools", "check-syntax.mjs")];
  const folder = path.join(root, "tools", "syntax");
  for (const name of readdirSync(folder)) files.push(path.join(folder, name));
  for (const file of files) {
    for (const match of readFileSync(file, "utf8").matchAll(/"(S[A-Z]\d+)"/g)) codes.add(match[1]);
  }
  return codes;
}

function codesInDocument() {
  const text = readFileSync(path.join(root, "docs", "dev", "rules", "checks.md"), "utf8");
  const codes = new Set();
  for (const match of text.matchAll(/^\| (S[A-Z]\d+) \|/gm)) codes.add(match[1]);
  return codes;
}

function sortedList(set) {
  return [...set].sort();
}

const inSource = codesInSource();
check("codes: the code and checks.md have the same codes", sortedList(codesInDocument()), sortedList(inSource));
if (engine) check("codes: every code is provoked by a test", sortedList(provoked), sortedList(inSource));

const total = checksDone();
console.log(`test-syntax: ${total} checks ok`);
