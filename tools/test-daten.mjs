// Tests of the tables of a project (daten/FORMAT.md, frontend/js/daten/):  node tools/test-daten.mjs
// The files, their codes and the sorting; the page of the list; the example projects (daten-cases.mjs).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { makeCases } from "./daten-cases.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const js = path.join(root, "frontend", "js");
const load = file => import(pathToFileURL(path.join(js, file)));
const model = await load("daten/model.js");
const { canon } = await load("daten/write.js");
const view = await load("daten/listview.js");
const { kindOf } = await load("previewlib.js");
const { texts, t, setLanguage } = await load("i18n.js");

let checks = 0;
const ok = (value, message) => { assert.ok(value, message); checks++; };
const eq = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++; };

// ---------- The example projects ----------

const { files, expect } = makeCases();
const stripBom = text => (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
const tables = new Map(); // "project/name" -> result of loadTableFile
for (const file of files) {
  const m = /^\.monacoframe\/tabellen\/(.+)\.tabelle\.json$/.exec(file.rel);
  if (m) tables.set(`${file.project}/${m[1]}`, model.loadTableFile(m[1], file.text));
}
const seen = new Set();
for (const file of files) {
  const m = /^\.monacoframe\/(tabellen|daten)\/(.+)\.(tabelle|daten)\.json$/.exec(file.rel);
  if (!m) continue;
  const kind = m[3];
  const name = m[2];
  const key = `${kind}/${name}`;
  const want = { errors: [], warnings: [], readonly: false, canonical: true, ...expect[file.project][key] };
  const got = kind === "tabelle" ? tables.get(`${file.project}/${name}`) : model.loadDataFile(name, file.text, tables.get(`${file.project}/${name}`));
  const where = `${file.project} ${key}`;
  for (const code of got.errors || []) seen.add(code);
  eq(got.ok ? [] : [...got.errors].sort(), [...want.errors].sort(), `${where}: errors`);
  eq(!!got.readonly, want.readonly, `${where}: readonly`);
  const warnings = (got.warnings || []).map(w => [w.code, w.id, w.field].filter(x => x !== undefined).join(",")).sort();
  eq(warnings, want.warnings.map(w => w.join(",")).sort(), `${where}: warnings`);
  if (got.ok) {
    const columns = kind === "tabelle" ? null : tables.get(`${file.project}/${name}`).columns;
    const again = canon(kind, JSON.parse(stripBom(file.text)), columns);
    eq(again === file.text, want.canonical, `${where}: in the writing style`);
  }
  for (const w of want.warnings) seen.add(w[0]);
}
// Every code of the files is made by at least one example (zu-gross is made below, the codes of queries come in M3).
const later = ["feld-unbekannt", "operator-ungueltig", "wert-ungueltig"];
const spec = readFileSync(path.join(root, "daten", "FORMAT.md"), "utf8");
const codeList = spec.slice(spec.indexOf("## 12. Fehlercodes"), spec.indexOf("Die Beispielprojekte"));
const codes = [...codeList.matchAll(/`([a-z]+(?:-[a-z]+)+)`/g)].map(m => m[1]);
ok(codes.length > 25, "found the codes in FORMAT.md");
for (const code of codes) {
  if (later.includes(code) || code === "zu-gross") continue;
  ok(seen.has(code), `no example for the code ${code}`);
}
for (const code of seen) ok(codes.includes(code), `the code ${code} is not in FORMAT.md`);

// A file over 20 MB is refused, whatever it holds.
eq(model.loadTable("x".repeat(21 * 1024 * 1024)).errors, ["zu-gross"], "a table over 20 MB");
eq(model.loadData(" ".repeat(21 * 1024 * 1024), []).errors, ["zu-gross"], "data over 20 MB");
ok(model.loadTable('{"api": 1, "columns": [{"key": "a", "type": "text"}]}').ok, "a small table");
eq(model.loadData("{\"api\": 1, \"nextId\": 1, \"rows\": []}", [{ key: "a", type: "text" }]).rows, [], "no rows");

// ---------- Names and places ----------

const names = { kunden: 1, "a-b": 1, "a--b": 0, "-a": 0, "a-": 0, Kunden: 0, a_b: 0, con: 0, nul: 0, com1: 0, lpt9: 0, "con-x": 1, 9: 1, "": 0, "a b": 0, "ä": 0 };
for (const [name, good] of Object.entries(names)) eq(model.validName(name), !!good, `name "${name}"`);
ok(model.validName("x".repeat(50)) && !model.validName("x".repeat(51)), "the longest name");

const win = "C:\\Users\\a\\proj\\.monacoframe\\daten\\kunden.daten.json";
const posix = "/home/a/proj/.monacoframe/daten/kunden.daten.json";
eq(model.dataPlace(win), { dir: "C:\\Users\\a\\proj\\.monacoframe", name: "kunden", sep: "\\" }, "place on Windows");
eq(model.dataPlace(posix), { dir: "/home/a/proj/.monacoframe", name: "kunden", sep: "/" }, "place on Linux and macOS");
eq(model.tablePathOf(win), "C:\\Users\\a\\proj\\.monacoframe\\tabellen\\kunden.tabelle.json", "table path on Windows");
eq(model.tablePathOf(posix), "/home/a/proj/.monacoframe/tabellen/kunden.tabelle.json", "table path on Linux and macOS");
for (const bad of ["", "/home/a/proj/daten/kunden.daten.json", "/home/a/.monacoframe/tabellen/kunden.daten.json", "/home/a/.monacoframe/daten/kunden.tabelle.json",
  "/home/a/.monacoframe/daten/sub/kunden.daten.json", "kunden.daten.json", "/home/a/x.monacoframe/daten/kunden.daten.json"]) {
  eq(model.dataPlace(bad), null, `no place: ${bad}`);
}
eq(model.tablePathOf("/home/a/.monacoframe/daten/Gross.daten.json"), "", "no table path for a name that is not allowed");
eq(kindOf("kunden.daten.json", posix), "table", "a data file is a table");
eq(kindOf("kunden.daten.json", "/home/a/proj/kunden.daten.json"), "", "the same name elsewhere is not");
eq(kindOf("kunden.daten.json"), "", "without a path it is not");
eq(kindOf("kunden.tabelle.json", "/home/a/.monacoframe/tabellen/kunden.tabelle.json"), "", "the file of a table has no view yet");
eq([kindOf("a.md", "/x/a.md"), kindOf("a.SVG"), kindOf("a.txt", "/x/a.txt")], ["markdown", "svg", ""], "Markdown and SVG stay as they were");

// ---------- Sorting ----------

const de = new Intl.Collator("de");
const col = (key, type, more = {}) => ({ key, type, ...more });
const ids = (rows, columns, sort) => model.sortRows(rows, columns, sort, de).map(r => r.id);
{
  const rows = [{ id: 1, n: "b" }, { id: 2, n: "ä" }, { id: 3 }, { id: 4, n: "a" }, { id: 5, n: "A" }, { id: 6, n: "" }];
  const text = [col("n", "text")];
  eq(ids(rows, text, { key: "n", dir: "asc" }), [4, 5, 2, 1, 3, 6], "text up: a A ä b, empty values last, equal ones keep their order");
  eq(ids(rows, text, { key: "n", dir: "desc" }), [1, 2, 5, 4, 3, 6], "text down: empty values are still last");
  eq(ids(rows, text, null), [1, 2, 3, 4, 5, 6], "no sort: the order of the file");
  ok(model.sortRows(rows, text, null) !== rows, "a copy, not the same list");
  eq(ids(rows, text, { key: "nope", dir: "asc" }), [1, 2, 3, 4, 5, 6], "an unknown column: as it is");
  const same = [{ id: 1, n: "x" }, { id: 2, n: "x" }, { id: 3, n: "x" }];
  eq(ids(same, text, { key: "n", dir: "desc" }), [1, 2, 3], "equal values keep their order, also down");
}
{
  const numbers = [col("z", "number")];
  const rows = [{ id: 1, z: 10 }, { id: 2, z: 9 }, { id: 3, z: "5" }, { id: 4 }, { id: 5, z: -1 }, { id: 6, z: 2.5 }];
  eq(ids(rows, numbers, { key: "z", dir: "asc" }), [5, 6, 2, 1, 3, 4], "numbers by value (9 before 10), a wrong kind after them, empty last");
  eq(ids(rows, numbers, { key: "z", dir: "desc" }), [1, 2, 6, 5, 3, 4], "numbers down: the wrong kind stays after");
  const dates = [col("d", "date")];
  const dr = [{ id: 1, d: "2026-12-01" }, { id: 2, d: "2025-01-31" }, { id: 3, d: "morgen" }, { id: 4, d: "2026-02-30" }, { id: 5 }];
  eq(ids(dr, dates, { key: "d", dir: "asc" }), [2, 1, 4, 3, 5], "dates; what is no date comes after, as text (digits before letters)");
  const bools = [col("b", "bool")];
  eq(ids([{ id: 1, b: true }, { id: 2 }, { id: 3, b: false }], bools, { key: "b", dir: "asc" }), [2, 3, 1], "no tick before ticked (missing counts as no)");
  const lists = [col("l", "list")];
  eq(ids([{ id: 1, l: ["b"] }, { id: 2, l: ["a", "z"] }, { id: 3, l: [] }], lists, { key: "l", dir: "asc" }), [2, 1, 3], "a list by its items");
  eq(ids([{ id: 3 }, { id: 1 }, { id: 2 }], [], { key: "id", dir: "desc" }), [3, 2, 1], "by the number of the record");
}

// ---------- The page ----------

setLanguage("de");
const colors = { bg: "#ffffff", fg: "#000000", bar: "#eeeeee", line: "#cccccc", link: "#0000ee" };
const css = view.tableCss(colors, 14);
const columns = [col("name", "text", { label: "Na<me>" }), col("tags", "list"), col("vip", "bool"), col("n", "number"), col("note", "longtext", { hint: "Notiz" })];
const page = (rows, extra = {}) => view.listPage({ title: "T<i>tle", columns, rows, warnings: [], sort: null, css, text: t, ...extra });
{
  const evil = "<script>alert(1)</script>";
  const html = page([{ id: 1, name: evil, tags: [evil, "b"], vip: true, n: 5, note: `${evil}\nzweite Zeile` }, { id: 2, name: '"quoted" & more' }]);
  ok(!/<script/i.test(html), "no script tag from the data");
  ok(!html.includes("<i>") && !html.includes("<me>"), "the title and the labels are escaped");
  ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;") && html.includes("&quot;quoted&quot; &amp; more"), "values are escaped");
  ok(html.includes("Content-Security-Policy") && html.includes("default-src 'none'"), "the page allows nothing");
  ok(html.includes('data-key="id"') && html.includes('data-key="name"') && html.includes('data-key="note"'), "headers with the keys to sort by");
  ok(html.includes('<span class="tag">') && html.includes("✓"), "tags and ticks");
  ok(html.includes(" …</td>") && !/>[^<]*zweite Zeile[^<]*<\/td>/.test(html), "a long text shows its first line in the cell");
  ok(/title="[^"]*zweite Zeile/.test(html), "and all of it as the tip");
  ok(html.includes("2 Datensätze"), "the count");
}
{
  const html = page([{ id: 1, name: "a" }, { id: 2, name: "b" }], { warnings: [{ code: "pflicht-fehlt", id: 2, field: "name" }, { code: "wert-typ", id: 2, field: "n" }, { code: "nextid-zu-klein" }] });
  eq([...html.matchAll(/<td class="[^"]*\bwarn\b/g)].length, 2, "two cells are marked");
  ok(html.includes("2 Warnungen") && html.includes(t("tblWarn_pflicht_fehlt")) && html.includes(t("tblWarn_nextid_zu_klein")), "warnings: count, tooltip and the note of the file");
  ok(page([{ id: 1 }], { sort: { key: "name", dir: "desc" } }).includes("▼"), "the arrow of the sort");
  ok(page([{ id: 1 }], { sort: { key: "name", dir: "asc" } }).includes("▲"), "the arrow upwards");
  ok(page([]).includes(t("tblEmpty")) && !page([]).includes("<table>"), "an empty table says so");
  const many = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, name: "n" + i }));
  const cut = page(many, { limit: 5 });
  eq([...cut.matchAll(/<tr><td class="id">/g)].length, 5, "only the first rows are written");
  ok(cut.includes(t("tblCut", 5, 12)), "and it says so");
  eq([...page(many, { sort: { key: "name", dir: "desc" }, limit: 3 }).matchAll(/<td class="id">(\d+)</g)].map(m => m[1]), ["10", "9", "8"], "the sort comes before the cut (n9 n8 n7 as text, their ids are 10 9 8)");
  ok(page([{ id: 1 }]).includes("1 Datensatz") && !page([{ id: 1 }]).includes("1 Datensätze"), "one record");
}
{
  const error = view.errorPage({ title: "x", errors: [{ code: "json-ungueltig" }, { code: "tabelle-fehlerhaft", arg: "kunden" }], detail: "Unexpected <token>", readonly: false, css, text: t });
  ok(error.includes(t("tblErrTitle")) && error.includes("Unexpected &lt;token&gt;") && error.includes("„kunden“"), "the error page: title, detail (escaped), name");
  ok(view.errorPage({ title: "x", errors: [{ code: "api-neuer" }], detail: "", readonly: true, css, text: t }).includes(t("tblReadonlyTitle")), "a newer format has its own title");
  ok(view.errorPage({ title: "x", errors: [{ code: "gibt-es-nicht" }], detail: "", readonly: false, css, text: t }).includes("gibt-es-nicht"), "an unknown code is shown as it is");
}
eq(view.nextSort(null, "a"), { key: "a", dir: "asc" }, "first click: up");
eq(view.nextSort({ key: "a", dir: "asc" }, "a"), { key: "a", dir: "desc" }, "second click: down");
eq(view.nextSort({ key: "a", dir: "desc" }, "a"), null, "third click: the order of the file");
eq(view.nextSort({ key: "a", dir: "desc" }, "b"), { key: "b", dir: "asc" }, "another column: up");

// ---------- Texts ----------

const fileCodes = codes.filter(code => !later.includes(code) && !["api-neuer", "nextid-zu-klein"].includes(code) && !code.startsWith("wert-") && code !== "pflicht-fehlt");
for (const language of ["de", "en"]) {
  const list = texts[language];
  for (const code of codes.filter(code => !later.includes(code))) {
    const warning = ["wert-typ", "wert-auswahl", "wert-bereich", "wert-datum", "wert-lang", "pflicht-fehlt", "nextid-zu-klein"].includes(code);
    ok(`${warning ? "tblWarn_" : "tblErr_"}${code.replace(/-/g, "_")}` in list, `${language}: text for the code ${code}`);
  }
}
ok(fileCodes.length > 10, "file codes were found");
const listview = readFileSync(path.join(js, "daten", "listview.js"), "utf8");
for (const m of listview.matchAll(/text\("([A-Za-z0-9_]+)"/g)) ok(m[1] in texts.de && m[1] in texts.en, `text ${m[1]} is used by listview.js`);
const previewSource = readFileSync(path.join(js, "preview.js"), "utf8");
ok(!/dangerouslySetInnerHTML|eval\(/.test(listview + previewSource), "no eval");

console.log(`daten: ${checks} checks passed`);
