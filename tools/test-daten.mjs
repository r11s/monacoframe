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
const form = await load("daten/form.js");
const query = await load("daten/query.js");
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
// The queries of the example projects: the file, the table of the query, then the query itself.
for (const file of files) {
  const m = /^\.monacoframe\/abfragen\/(.+)\.abfrage\.json$/.exec(file.rel);
  if (!m) continue;
  const key = `abfrage/${m[1]}`;
  const want = { errors: [], warnings: [], readonly: false, canonical: true, ...expect[file.project][key] };
  const where = `${file.project} ${key}`;
  let got = query.parseQuery(m[1], file.text);
  if (got.ok) {
    const table = tables.get(`${file.project}/${got.query.table}`);
    const checked = query.checkQuery(got.query, table);
    got = checked.ok ? got : checked;
    if (got.ok) eq(canon("abfrage", got.query) === file.text, want.canonical, `${where}: in the writing style`);
  }
  for (const code of got.errors || []) seen.add(code);
  eq(got.ok ? [] : [...got.errors].sort(), [...want.errors].sort(), `${where}: errors`);
  eq(!!got.readonly, want.readonly, `${where}: readonly`);
}
// Every code of the files is made by at least one example (zu-gross is made below).
const later = [];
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
eq(kindOf("kunden.tabelle.json", "/home/a/.monacoframe/tabellen/kunden.tabelle.json"), "tabelle", "the file of a table: the columns");
eq(kindOf("kunden.tabelle.json", "/home/a/kunden.tabelle.json"), "", "the same name elsewhere is not");
eq(kindOf("kunden.tabelle.json", "C:\\p\\.monacoframe\\tabellen\\kunden.tabelle.json"), "tabelle", "a Windows path");
eq(kindOf("kunden.tabelle.json", "/home/a/.monacoframe/daten/kunden.tabelle.json"), "", "the folder and the ending belong together");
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
  eq([...cut.matchAll(/<tr data-id="\d+"><td class="id">/g)].length, 5, "only the first rows are written");
  ok(cut.includes(t("tblCut", 5, 12)), "and it says so");
  eq([...page(many, { sort: { key: "name", dir: "desc" }, limit: 3 }).matchAll(/<td class="id">(\d+)</g)].map(m => m[1]), ["10", "9", "8"], "the sort comes before the cut (n9 n8 n7 as text, their ids are 10 9 8)");
  ok(page([{ id: 1 }]).includes("1 Datensatz") && !page([{ id: 1 }]).includes("1 Datensätze"), "one record");
  ok(!page([{ id: 1 }]).includes("data-new"), "no button for a new record where the page is not for editing (print)");
  const editable = view.listPage({ title: "T", columns: [{ key: "name", label: "Name", type: "text" }], rows: [{ id: 7, name: "<b>" }], warnings: [], sort: null, css, text: t, editable: true });
  ok(editable.includes("<button class=\"add\" type=\"button\" data-new>" + t("frmAdd") + "</button>") && editable.includes('<tr data-id="7">'), "the button for a new record and the id of each row");
  ok(page([]).length > 0 && view.listPage({ title: "T", columns: [], rows: [], warnings: [], sort: null, css, text: t, editable: true }).includes("data-new"), "an empty table has the button too");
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


// ---------- The form of one record (form.js) ----------

{
  const cols = [
    { key: "name", label: "Name", type: "text", required: true },
    { key: "note", type: "longtext" },
    { key: "age", type: "number", min: 0, max: 150, integer: true },
    { key: "price", type: "number" },
    { key: "since", type: "date", default: "{heute}" },
    { key: "vip", type: "bool" },
    { key: "state", type: "choice", choices: ["neu", "aktiv"], default: "neu" },
    { key: "tags", type: "list" },
  ];
  const fileText = (rows, nextId = 10, extra = {}) => canon("daten", { api: 1, nextId, rows, ...extra }, cols);
  const base = [
    { id: 1, name: "Anna", age: 30, vip: true, state: "aktiv", tags: ["a", "b"], extra: { x: 1 } },
    { id: 2, name: "Bruno", vip: false, note: "Zeile1\r\nZeile2" },
  ];
  const text = fileText(base, 3);

  // fields of a record and of a new one
  eq(form.toFields(cols, base[0]), { name: "Anna", note: "", age: "30", price: "", since: "", vip: true, state: "aktiv", tags: "a\nb" }, "toFields");
  eq(form.toFields(cols, base[1]).note, "Zeile1\nZeile2", "toFields: line breaks are \\n");
  eq(form.toFields(cols, { id: 5, age: "viel", tags: "x", name: 7, vip: "ja" }), { name: "7", note: "", age: "viel", price: "", since: "", vip: false, state: "", tags: "x" }, "toFields: a wrong value is shown as it is");
  eq(form.newFields(cols, new Date(2026, 11, 27)), { name: "", note: "", age: "", price: "", since: "2026-12-27", vip: false, state: "neu", tags: "" }, "newFields: default, {heute}");
  eq(form.today(new Date(2026, 0, 5)), "2026-01-05", "today: two digits");

  // numbers
  for (const [text_, value] of [["3", 3], [" 2,5 ", 2.5], ["2.5", 2.5], ["-0.5", -0.5], ["1e3", 1000], [".5", 0.5], ["+4", 4]]) eq(form.parseNumber(text_), value, `number ${text_}`);
  for (const text_ of ["", "abc", "1,000.5", "1.2.3", "--1", "1e", "Infinity", "0x10", "1 000"]) eq(form.parseNumber(text_), null, `no number: ${text_}`);

  // reading new fields
  const read = (fields, baseFields = null, row = null) => form.readFields(cols, { ...form.newFields(cols, new Date(2026, 11, 27)), ...fields }, baseFields, row);
  {
    const { values, errors } = read({ name: "  Neu ", age: "42", price: "2,50", since: "5.1.2026", vip: true, tags: " a \n\n b \n", note: "\r\nx\r\n" });
    eq(errors, {}, "a good new record: no errors");
    eq(values, { name: "Neu", note: "x", age: 42, price: 2.5, since: "2026-01-05", vip: true, state: "neu", tags: ["a", "b"] }, "values: trimmed, typed, German date, list");
  }
  {
    const { values, errors } = read({ name: "", vip: false, state: "", since: "", age: "" });
    eq(errors, { name: "pflicht-fehlt" }, "empty required field");
    eq(values.vip, undefined, "an unchecked box is no key");
    eq(values.state, undefined, "an empty choice is no key");
  }
  eq(read({ name: "x", age: "abc" }).errors, { age: "wert-zahl" }, "no number");
  eq(read({ name: "x", age: "2,5" }).errors, { age: "wert-bereich" }, "integer");
  eq(read({ name: "x", age: "200" }).errors, { age: "wert-bereich" }, "max");
  eq(read({ name: "x", since: "2026-02-30" }).errors, { since: "wert-datum" }, "date does not exist");
  eq(read({ name: "x", since: "31.2.2026" }).errors, { since: "wert-datum" }, "German date that does not exist");
  eq(read({ name: "x", state: "weg" }).errors, { state: "wert-auswahl" }, "not in the choices");
  eq(read({ name: "a".repeat(1001) }).errors, { name: "wert-lang" }, "text too long");
  eq(read({ name: "x", tags: "a".repeat(201) }).errors, { tags: "wert-lang" }, "list entry too long");
  eq(read({ name: "x", tags: Array.from({ length: 101 }, (_, i) => "t" + i).join("\n") }).errors, { tags: "wert-lang" }, "too many entries");

  // an untouched field keeps its value in the file
  {
    const row = { id: 9, name: "Alt", age: "viel", vip: false, state: "weg", note: null, tags: [] };
    const first = form.toFields(cols, row);
    const { values, errors } = form.readFields(cols, { ...first, name: "Neu" }, first, row);
    eq(values.vip, false, "false stays false (the box was not touched)");
    eq(values.note, null, "null stays null");
    eq(values.tags, [], "[] stays []");
    eq(errors, { age: "wert-typ", state: "wert-auswahl" }, "a wrong value that was not touched is still not accepted");
    const fixed = form.readFields(cols, { ...first, name: "Neu", age: "5", state: "neu" }, first, row);
    eq(fixed.errors, {}, "fixed");
    eq(fixed.values.vip, false, "still false");
    // somebody changed the record in the source meanwhile: what the form did not touch comes from the file
    const now = { ...row, name: "Aus der Quelle", note: "neu" };
    const merged = form.readFields(cols, { ...first, age: "5", state: "neu" }, first, now);
    eq([merged.values.name, merged.values.note], ["Aus der Quelle", "neu"], "untouched fields come from the file as it is now");
  }

  // the new text of the file
  {
    const same = form.replaceRow(text, cols, 1, form.readFields(cols, form.toFields(cols, base[0]), form.toFields(cols, base[0]), base[0]).values);
    ok(same.ok && same.text === text, "saving a record without a change does not change the file");
    const sameDelete = form.replaceRow(text, cols, 2, form.readFields(cols, form.toFields(cols, base[1]), form.toFields(cols, base[1]), base[1]).values);
    ok(sameDelete.ok && JSON.parse(sameDelete.text).rows[1].note === "Zeile1\r\nZeile2", "an untouched text keeps its line ends");

    const added = form.insertRow(text, cols, read({ name: "Carla", age: "7" }).values);
    ok(added.ok && added.id === 3, "insert: the next id");
    const object = JSON.parse(added.text);
    eq([object.nextId, object.rows.length, object.rows[2]], [4, 3, { id: 3, name: "Carla", age: 7, since: "2026-12-27", state: "neu" }], "insert: nextId, the record, the keys in the order of the table");
    ok(added.text === canon("daten", object, cols), "insert: in the writing style");
    eq(model.loadData(added.text, cols).warnings, [], "insert: the file is good");

    const changed = form.replaceRow(text, cols, 1, { ...form.readFields(cols, { ...form.toFields(cols, base[0]), name: "Anna B.", vip: false }, form.toFields(cols, base[0]), base[0]).values });
    ok(changed.ok, "replace");
    const row1 = JSON.parse(changed.text).rows[0];
    eq(row1, { id: 1, name: "Anna B.", age: 30, state: "aktiv", tags: ["a", "b"], extra: { x: 1 } }, "replace: the box off removes the key, a key unknown to the program stays");
    eq(Object.keys(row1), ["id", "name", "age", "state", "tags", "extra"], "replace: order");

    const gone = form.deleteRow(text, cols, 1);
    ok(gone.ok && JSON.parse(gone.text).rows.length === 1 && JSON.parse(gone.text).nextId === 3, "delete: the id is not used again");
    eq(form.deleteRow(text, cols, 99), { ok: false, errors: ["zeile-fehlt"] }, "delete: no such record");
    eq(form.replaceRow(text, cols, 99, {}), { ok: false, errors: ["zeile-fehlt"] }, "replace: no such record");
    const afterDelete = form.insertRow(gone.text, cols, { name: "Neu" });
    eq(afterDelete.id, 3, "an id after a delete is the next id, not a reused one");
    const empty = form.deleteRow(form.deleteRow(text, cols, 1).text, cols, 2);
    ok(empty.text.includes('"rows": []'), "the last record deleted: rows is []");

    // repairs nextId, keeps unknown keys of the file, tolerates a BOM and CRLF
    const odd = "\ufeff" + JSON.stringify({ api: 1, rows: [{ id: 4, name: "x" }], zzz: [1, 2] }, null, 2).replace(/\n/g, "\r\n");
    const added2 = form.insertRow(odd, cols, { name: "y" });
    ok(added2.ok && added2.id === 5, "nextId missing: the largest id plus 1");
    const object2 = JSON.parse(added2.text);
    eq([object2.nextId, object2.zzz, added2.text.includes("\r"), added2.text.charCodeAt(0) === 0xfeff, added2.text.endsWith("}\n")], [6, [1, 2], false, false, true], "nextId repaired, unknown top key kept, LF, no BOM");
    eq(Object.keys(object2), ["api", "nextId", "rows", "zzz"], "top level order");

    // a file with an error is never written
    eq(form.insertRow("{ kaputt", cols, {}), { ok: false, errors: ["json-ungueltig"], readonly: false }, "broken file: refused");
    eq(form.insertRow('{"api": 2, "rows": []}', cols, {}).readonly, true, "a newer format: refused");
    eq(form.insertRow(JSON.stringify({ api: 1, rows: [{ id: 1 }, { id: 1 }] }), cols, {}).errors, ["id-doppelt"], "double ids: refused");
    const many = JSON.stringify({ api: 1, nextId: 20001, rows: Array.from({ length: 20000 }, (_, i) => ({ id: i + 1 })) });
    eq(form.insertRow(many, cols, {}).errors, ["zu-viele-zeilen"], "20 000 records: no more");
    ok(form.deleteRow(many, cols, 5).ok, "20 000 records: delete is fine");
    eq(form.findRow(text, cols, 2).name, "Bruno", "findRow");
    eq(form.findRow(text, cols, 7), null, "findRow: none");
  }
  // the text of a record with letters of all kinds survives a round trip
  {
    const rows = [{ id: 1, name: 'Ä "q" \\ <b>&amp;</b> 😀 \u2028', note: "a\tb\nc" }];
    const t1 = fileText(rows, 2);
    const r = form.replaceRow(t1, cols, 1, form.readFields(cols, form.toFields(cols, rows[0]), form.toFields(cols, rows[0]), rows[0]).values);
    ok(r.ok && r.text === t1 && !/\\u/.test(r.text.replace(/\\u2028/g, "")), "round trip with quotes, backslash, tags, emoji, tab");
    const edited = form.replaceRow(t1, cols, 1, form.readFields(cols, { ...form.toFields(cols, rows[0]), name: "Ü" }, form.toFields(cols, rows[0]), rows[0]).values);
    eq(JSON.parse(edited.text).rows[0], { id: 1, name: "Ü", note: "a\tb\nc" }, "the other field is unchanged");
  }
}

// The form works on the example project too: the first record of kunden-demo, saved without a change, gives the file.
{
  const kunden = files.filter(f => f.project === "kunden-demo");
  const table = model.loadTableFile("kunden", kunden.find(f => f.rel.endsWith("tabellen/kunden.tabelle.json")).text);
  const dataText = kunden.find(f => f.rel.endsWith("daten/kunden.daten.json")).text;
  const data = model.loadData(dataText, table.columns);
  for (const row of data.rows) {
    const fields = form.toFields(table.columns, row);
    const { values, errors } = form.readFields(table.columns, fields, fields, row);
    eq(errors, {}, `kunden record ${row.id}: no error`);
    ok(form.replaceRow(dataText, table.columns, row.id, values).text === dataText, `kunden record ${row.id}: unchanged`);
  }
}


// ---------- Queries (query.js) ----------

{
  const cols = [
    { key: "name", label: "Name", type: "text" },
    { key: "status", type: "choice", choices: ["aktiv", "neu", "gone"] },
    { key: "since", type: "date" },
    { key: "n", type: "number" },
    { key: "vip", type: "bool" },
    { key: "tags", type: "list" },
    { key: "note", type: "longtext" },
  ];
  const table = model.loadTableFile("t", JSON.stringify({ api: 1, columns: cols }));
  ok(table.ok, "the table of the queries");
  const rows = [
    { id: 1, name: "Anna", status: "aktiv", since: "2025-01-01", n: 5, vip: true, tags: ["a", "b"], note: "Hallo Welt" },
    { id: 2, name: "anna", status: "neu", since: "2024-12-31", n: 2 },
    { id: 3, name: "Ärger", status: "aktiv", n: 10, tags: ["B"], vip: false },
    { id: 4, name: "Zoë", since: "2025-06-15", n: 2, tags: [] },
    { id: 5, name: "Bert", status: "gone", since: "2025-02-30", n: "x", vip: "ja" },
  ];
  const run = (q, rs = rows) => {
    const parsed = query.parseQuery("q", JSON.stringify({ api: 1, table: "t", ...q }));
    ok(parsed.ok, "parse " + JSON.stringify(q));
    const checked = query.checkQuery(parsed.query, table);
    ok(checked.ok, "check " + JSON.stringify(q) + JSON.stringify(checked.problems));
    return query.runQuery(parsed.query, table.columns, rs);
  };
  const ids = (q, mode = "all") => run({ filter: { [mode]: Array.isArray(q) ? q : [q] }, sort: [{ field: "id", dir: "asc" }] }).rows.map(row => row.id);
  const c = (field, op, value) => ({ field, op, ...(value === undefined ? {} : { value }) });

  // the operators
  eq(ids(c("status", "=", "AKTIV")), [1, 3], "= ignores case");
  eq(ids(c("status", "!=", "aktiv")), [2, 4, 5], "!= takes the records without a value too");
  eq(ids(c("status", "in", ["neu", "GONE"])), [2, 5], "in");
  eq(ids(c("name", "contains", "NN")), [1, 2], "contains");
  eq(ids(c("name", "starts", "an")), [1, 2], "starts");
  eq(ids(c("name", "starts", "ä")), [3], "starts: a letter with an accent");
  eq(ids(c("name", "=", "ÄRGER")), [3], "= ignores case of letters with accents");
  eq(ids(c("n", ">=", 5)), [1, 3], ">= (a wrong value is no number: not in)");
  eq(ids(c("n", "=", 2)), [2, 4], "number =");
  eq(ids(c("n", "!=", 2)), [1, 3, 5], "number !=");
  eq(ids(c("n", "<", 5)), [2, 4], "<");
  eq(ids(c("n", "<=", 5)), [1, 2, 4], "<=");
  eq(ids(c("n", ">", 5)), [3], ">");
  eq(ids(c("since", ">=", "2025-01-01")), [1, 4], "date >= (a date that does not exist is no date)");
  eq(ids(c("since", "<", "2025-01-01")), [2], "date <");
  eq(ids(c("since", "=", "2025-01-01")), [1], "date =");
  eq(ids(c("since", "empty")), [3], "date empty");
  eq(ids(c("since", "notempty")), [1, 2, 4, 5], "date notempty");
  eq(ids(c("vip", "=", true)), [1], "bool = true");
  eq(ids(c("vip", "=", false)), [2, 3, 4, 5], "bool = false: no tick, false and a wrong value");
  eq(ids(c("vip", "!=", true)), [2, 3, 4, 5], "bool != true");
  eq(ids(c("vip", "empty")), [2, 3, 4, 5], "bool empty is no tick");
  eq(ids(c("vip", "notempty")), [1], "bool notempty is a tick");
  eq(ids(c("tags", "contains", "b")), [1, 3], "list contains: an entry is equal, ignoring case");
  eq(ids(c("tags", "contains", "a")), [1], "list contains is not a part of an entry");
  eq(ids(c("tags", "empty")), [2, 4, 5], "list empty: none, [] ");
  eq(ids(c("tags", "notempty")), [1, 3], "list notempty");
  eq(ids(c("note", "contains", "welt")), [1], "longtext contains");
  eq(ids(c("note", "empty")), [2, 3, 4, 5], "longtext empty");
  eq(ids(c("id", ">", 3)), [4, 5], "id >");
  eq(ids(c("id", "=", 2)), [2], "id =");
  eq(ids(c("id", "!=", 2)), [1, 3, 4, 5], "id !=");
  eq(ids(c("id", "<=", 2)), [1, 2], "id <=");
  eq(ids([c("status", "=", "aktiv"), c("n", ">", 5)]), [3], "all");
  eq(ids([c("status", "=", "neu"), c("n", ">", 5)], "any"), [2, 3], "any");
  eq(ids([], "all"), [1, 2, 3, 4, 5], "all of nothing: every record");
  eq(ids([], "any"), [], "any of nothing: no record (there is nothing that fits)");
  eq(run({}).rows.map(row => row.id), [1, 2, 3, 4, 5], "no filter: all, in the order of the file");
  eq(run({}).total, 5, "total");

  // sort, columns, limit
  const order = q => run(q).rows.map(row => row.id);
  eq(order({ sort: [{ field: "n", dir: "desc" }] }), [3, 1, 2, 4, 5], "sort desc: a wrong value after the numbers");
  eq(order({ sort: [{ field: "n", dir: "asc" }] }), [2, 4, 1, 3, 5], "sort asc");
  eq(order({ sort: [{ field: "status", dir: "asc" }, { field: "n", dir: "desc" }] }), [3, 1, 5, 2, 4], "two keys: the first is the main one, empty last");
  eq(order({ sort: [{ field: "since", dir: "desc" }] }), [4, 1, 2, 5, 3], "sort by date desc");
  eq(order({ sort: [{ field: "id", dir: "desc" }] }), [5, 4, 3, 2, 1], "sort by id");
  {
    const limited = run({ sort: [{ field: "n", dir: "desc" }], limit: 2 });
    eq([limited.rows.map(row => row.id), limited.total, limited.cut], [[3, 1], 5, true], "limit: the list is cut, total is not");
    const whole = run({ limit: 5 });
    eq([whole.rows.length, whole.cut], [5, false], "limit as large as the list: not cut");
    const part = run({ filter: { all: [c("status", "=", "aktiv")] }, limit: 1 });
    eq([part.rows.map(row => row.id), part.total], [[1], 2], "limit after the filter");
  }
  eq(run({ columns: ["n", "name", "n"] }).columns.map(column => column.key), ["n", "name"], "columns: in the order of the query, once");
  eq(run({}).columns.map(column => column.key), cols.map(column => column.key), "no columns: all");

  // groups
  {
    const result = run({ groupBy: "status" });
    eq([result.kind, result.total, result.groups], ["groups", 5, 4], "groups");
    eq(result.rows.map(row => [row.group, row.count]), [["aktiv", 2], ["gone", 1], ["neu", 1], [undefined, 1]], "groups: by value, empty last");
    eq(result.columns.map(column => column.key), ["group", "count"], "groups: columns");
    const byCount = run({ groupBy: "status", sort: [{ field: "count", dir: "desc" }] });
    eq(byCount.rows.map(row => row.count), [2, 1, 1, 1], "groups: sort by count");
    eq(byCount.rows.map(row => row.group), ["aktiv", "gone", "neu", undefined], "groups: equal counts stay in the order of the group");
    const byGroup = run({ groupBy: "status", sort: [{ field: "status", dir: "desc" }] });
    eq(byGroup.rows.map(row => row.group), ["neu", "gone", "aktiv", undefined], "groups: sort by the group, empty last");
    const filtered = run({ groupBy: "vip", filter: { all: [c("id", "<", 5)] } });
    eq(filtered.rows.map(row => [row.group, row.count]), [[false, 3], [true, 1]], "groups of a bool: no tick is false");
    const tags = run({ groupBy: "tags" });
    const map = Object.fromEntries(tags.rows.map(row => [String(row.group), row.count]));
    eq(map, { a: 1, b: 1, B: 1, undefined: 3 }, "groups of a list: each entry counts, none is one group");
    eq(tags.columns[0].type, "text", "groups of a list show entries as text");
    const limitedGroups = run({ groupBy: "status", sort: [{ field: "count", dir: "desc" }], limit: 2 });
    eq([limitedGroups.rows.length, limitedGroups.groups, limitedGroups.cut], [2, 4, true], "groups: limit");
    eq(run({ groupBy: "n", filter: { all: [c("n", "=", 2)] } }).rows.map(row => [row.group, row.count]), [[2, 2]], "groups of numbers");
    eq(run({ groupBy: "status", columns: ["name"] }).columns.map(column => column.key), ["group", "count"], "groups: columns is ignored");
  }
  // nothing fits
  eq(run({ filter: { all: [c("n", ">", 100)] } }).rows, [], "no record fits");
  eq(run({ filter: { all: [c("n", ">", 100)] }, groupBy: "status" }).rows, [], "no group");
  eq(run({}, []).rows, [], "an empty table");

  // the file of a query and its problems
  const problems = q => {
    const parsed = query.parseQuery("q", JSON.stringify({ api: 1, table: "t", ...q }));
    if (!parsed.ok) return parsed;
    return query.checkQuery(parsed.query, table);
  };
  const bad = (q, code, part, index) => {
    const result = problems(q);
    ok(!result.ok, "refused: " + JSON.stringify(q));
    eq(result.errors, [code], "code of " + JSON.stringify(q));
    ok(result.problems.some(p => p.code === code && p.part === part && p.index === index), `place of ${JSON.stringify(q)}: ${JSON.stringify(result.problems)}`);
  };
  bad({ columns: ["name", "nope"] }, "feld-unbekannt", "columns", 2);
  bad({ columns: ["id"] }, "feld-unbekannt", "columns", 1);
  bad({ columns: "name" }, "wert-ungueltig", "columns", undefined);
  bad({ columns: [3] }, "wert-ungueltig", "columns", 1);
  bad({ groupBy: "nope" }, "feld-unbekannt", "groupBy", undefined);
  bad({ groupBy: "id" }, "feld-unbekannt", "groupBy", undefined);
  bad({ groupBy: 3 }, "wert-ungueltig", "groupBy", undefined);
  for (const limit of [0, -1, 1.5, "10", null]) bad({ limit }, "wert-ungueltig", "limit", undefined);
  bad({ filter: [c("n", "=", 1)] }, "wert-ungueltig", "filter", undefined);
  bad({ filter: {} }, "wert-ungueltig", "filter", undefined);
  bad({ filter: { all: [], any: [] } }, "wert-ungueltig", "filter", undefined);
  bad({ filter: { some: [] } }, "wert-ungueltig", "filter", undefined);
  bad({ filter: { all: "x" } }, "wert-ungueltig", "filter", undefined);
  bad({ filter: { all: [{ any: [c("n", "=", 1)] }] } }, "wert-ungueltig", "filter", 1);
  bad({ filter: { all: [c("n", "=", 1), "x"] } }, "wert-ungueltig", "filter", 2);
  bad({ filter: { all: [c("nope", "=", 1)] } }, "feld-unbekannt", "filter", 1);
  bad({ filter: { all: [c("name", "<", "m")] } }, "operator-ungueltig", "filter", 1);
  bad({ filter: { all: [c("note", "=", "x")] } }, "operator-ungueltig", "filter", 1);
  bad({ filter: { all: [c("tags", "=", "x")] } }, "operator-ungueltig", "filter", 1);
  bad({ filter: { all: [c("vip", "<", true)] } }, "operator-ungueltig", "filter", 1);
  bad({ filter: { all: [c("id", "empty")] } }, "operator-ungueltig", "filter", 1);
  bad({ filter: { all: [c("n", "in", ["1"])] } }, "operator-ungueltig", "filter", 1);
  bad({ filter: { all: [{ field: "n", op: ["="], value: 1 }] } }, "operator-ungueltig", "filter", 1);
  bad({ filter: { all: [c("n", ">=", "abc")] } }, "wert-ungueltig", "filter", 1);
  bad({ filter: { all: [c("n", ">=")] } }, "wert-ungueltig", "filter", 1);
  bad({ filter: { all: [c("since", ">=", "2025-02-30")] } }, "wert-ungueltig", "filter", 1);
  bad({ filter: { all: [c("vip", "=", "true")] } }, "wert-ungueltig", "filter", 1);
  bad({ filter: { all: [c("name", "=", 5)] } }, "wert-ungueltig", "filter", 1);
  bad({ filter: { all: [c("status", "in", "neu")] } }, "wert-ungueltig", "filter", 1);
  bad({ filter: { all: [c("status", "in", [])] } }, "wert-ungueltig", "filter", 1);
  bad({ filter: { all: [c("status", "in", [1])] } }, "wert-ungueltig", "filter", 1);
  bad({ filter: { all: [{ op: "=", value: 1 }] } }, "wert-ungueltig", "filter", 1);
  bad({ sort: { field: "n", dir: "asc" } }, "wert-ungueltig", "sort", undefined);
  bad({ sort: [{ field: "nope", dir: "asc" }] }, "feld-unbekannt", "sort", 1);
  bad({ sort: [{ field: "n", dir: "up" }] }, "wert-ungueltig", "sort", 1);
  bad({ sort: [{ field: "n" }] }, "wert-ungueltig", "sort", 1);
  bad({ sort: [{ field: "count", dir: "asc" }] }, "feld-unbekannt", "sort", 1);
  bad({ groupBy: "status", sort: [{ field: "n", dir: "asc" }] }, "feld-unbekannt", "sort", 1);
  ok(problems({ groupBy: "status", sort: [{ field: "status", dir: "asc" }, { field: "count", dir: "desc" }] }).ok, "groups: sort by the group and by count");
  {
    const many = problems({ columns: ["x"], limit: 0, filter: { all: [c("n", "<", "a"), c("zz", "=", 1)] } });
    eq([...many.errors].sort(), ["feld-unbekannt", "wert-ungueltig"], "all kinds of errors, once each");
    eq(many.problems.length, 4, "every problem has its place");
  }
  // the file and the table
  eq(query.parseQuery("Q", "{}").errors, ["name-ungueltig"], "name of the query");
  eq(query.parseQuery("q", "{ nope").errors, ["json-ungueltig"], "no JSON");
  eq(query.parseQuery("q", "[]").errors, ["json-ungueltig"], "a list is no query");
  eq(query.parseQuery("q", '{"table": "t"}').errors, ["api-fehlt"], "no api");
  eq(query.parseQuery("q", '{"api": 0, "table": "t"}').errors, ["api-fehlt"], "api 0");
  eq([query.parseQuery("q", '{"api": 2, "table": "t"}').errors, query.parseQuery("q", '{"api": 2, "table": "t"}').readonly], [["api-neuer"], true], "a newer format");
  eq(query.parseQuery("q", '{"api": 1}').errors, ["wert-ungueltig"], "no table");
  eq(query.parseQuery("q", '{"api": 1, "table": 5}').errors, ["wert-ungueltig"], "table is no text");
  ok(query.parseQuery("q", "\ufeff" + '{"api": 1, "table": "t"}').ok, "a BOM is tolerated");
  eq(query.checkQuery({ table: "Nope" }, undefined).errors, ["tabelle-fehlt"], "no such table (also for a name that is no name)");
  eq(query.checkQuery({ table: "x" }, model.loadTableFile("x", "{")).errors, ["tabelle-fehlerhaft"], "a table with an error");
  eq(query.checkQuery({ table: "x" }, model.loadTableFile("x", "{")).tableErrors, ["json-ungueltig"], "and why");
  eq(query.parseQuery("q", "{" + " ".repeat(21 * 1024 * 1024) + "}").errors, ["zu-gross"], "a query over 20 MB");

  // does not change what it gets, and a big table is fast
  const before = JSON.stringify(rows);
  run({ sort: [{ field: "n", dir: "desc" }], filter: { any: [c("n", ">", 1)] } });
  eq(JSON.stringify(rows), before, "the records of the table are not changed");
  const big = Array.from({ length: 20000 }, (_, i) => ({ id: i + 1, name: "n" + (i % 977), status: ["aktiv", "neu", "gone"][i % 3], n: i % 101, since: `20${10 + (i % 15)}-0${1 + (i % 9)}-1${i % 9}`, tags: ["t" + (i % 7)] }));
  const t0 = Date.now();
  const bigResult = run({ filter: { all: [c("status", "in", ["aktiv", "neu"]), c("name", "contains", "9"), c("since", ">=", "2015-01-01")] }, sort: [{ field: "name", dir: "asc" }, { field: "n", dir: "desc" }], limit: 100 }, big);
  const grouped = run({ groupBy: "tags", sort: [{ field: "count", dir: "desc" }] }, big);
  ok(Date.now() - t0 < 3000, "20 000 records: a query takes " + (Date.now() - t0) + " ms");
  eq([bigResult.rows.length, grouped.rows.length], [100, 7], "20 000 records: the result");
}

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
for (const file of ["formctl.js", "formpanel.js"]) {
  const source = readFileSync(path.join(js, "daten", file), "utf8");
  for (const m of source.matchAll(/\btext\("([A-Za-z0-9_]+)"/g)) if (!m[1].endsWith("_")) ok(m[1] in texts.de && m[1] in texts.en, `text ${m[1]} is used by ${file}`);
}
const previewSource = readFileSync(path.join(js, "preview.js"), "utf8");
ok(!/dangerouslySetInnerHTML|eval\(/.test(listview + previewSource), "no eval");

// ---------- Pages of queries (queryview.js) ----------

const qview = await load("daten/queryview.js");
const winQ = "C:\\Users\\a\\proj\\.monacoframe\\abfragen\\aktive-kunden.abfrage.json";
const posixQ = "/home/a/proj/.monacoframe/abfragen/aktive-kunden.abfrage.json";
eq(model.queryPlace(winQ), { dir: "C:\\Users\\a\\proj\\.monacoframe", name: "aktive-kunden", sep: "\\" }, "query place on Windows");
eq(model.queryPlace(posixQ), { dir: "/home/a/proj/.monacoframe", name: "aktive-kunden", sep: "/" }, "query place on Linux and macOS");
ok(model.queryPlace("/home/a/proj/.monacoframe/daten/x.daten.json") === null, "a data file is no query");
ok(model.queryPlace("/home/a/proj/abfragen/x.abfrage.json") === null, "a query needs .monacoframe");
ok(model.queryPlace("/home/a/proj/.monacoframe/abfragen/x.json") === null, "a query needs its ending");
eq(kindOf("aktive-kunden.abfrage.json", posixQ), "query", "kind of a query");
eq(kindOf("aktive-kunden.abfrage.json", winQ), "query", "kind of a query on Windows");
eq(kindOf("aktive-kunden.abfrage.json"), "", "a query by its name only is a file like any other");
eq(kindOf("x.abfrage.json", "/home/a/proj/abfragen/x.abfrage.json"), "", "not in .monacoframe");
eq(kindOf("kunden.daten.json", posixQ.replace("abfragen", "daten").replace("aktive-kunden.abfrage", "kunden.daten").replace("kunden.daten.json", "kunden.daten.json")), "table", "a data file stays a table");
const place = model.queryPlace(posixQ);
eq(model.projectFile(place, "tabellen", "kunden", "tabelle"), "/home/a/proj/.monacoframe/tabellen/kunden.tabelle.json", "table file of a query");
eq(model.projectFile(place, "daten", "../x", "daten"), "", "no path in the name of a table");
eq(model.projectFile(place, "daten", "con", "daten"), "", "no device name");
eq(model.projectFile(model.queryPlace(winQ), "daten", "kunden", "daten"), "C:\\Users\\a\\proj\\.monacoframe\\daten\\kunden.daten.json", "data file of a query on Windows");

// The pages of the example queries, in both languages.
const sample = { columns: [
  { key: "name", type: "text", label: "Name" }, { key: "status", type: "choice", label: "Status", choices: ["neu", "aktiv"] },
  { key: "vip", type: "bool", label: "VIP" }, { key: "tags", type: "list", label: "Tags" }, { key: "since", type: "date", label: "Seit" },
  { key: "rating", type: "number", label: "Wert" }] };
const sampleRows = [
  { id: 1, name: "<b>Anna</b> & \"Co\"", status: "aktiv", vip: true, tags: ["a"], since: "2025-01-01", rating: 5 },
  { id: 2, name: "Bruno", status: "neu", vip: false, tags: [], since: "2026-02-02", rating: 3 },
  { id: 3, name: "Çiğdem", status: "aktiv", since: "2026-03-03" }];
const runSample = obj => {
  const q = { api: 1, table: "kunden", ...obj };
  const checked = query.checkQuery(q, { ok: true, columns: sample.columns, title: "Kunden" });
  ok(checked.ok, "sample query is fine: " + JSON.stringify(checked));
  return { q, result: query.runQuery(q, sample.columns, sampleRows) };
};
const render = (language, q, result, extra = {}) => {
  setLanguage(language);
  const page = qview.queryPage({ title: "x", query: q, result, tableColumns: sample.columns, tableTitle: "Kunden <T>", tableHref: "../daten/kunden.daten.json", css: "", text: t, ...extra });
  setLanguage("de");
  return page;
};
{
  const { q, result } = runSample({ filter: { all: [{ field: "status", op: "=", value: "aktiv" }] }, sort: [{ field: "since", dir: "desc" }] });
  for (const language of ["de", "en"]) {
    const page = render(language, q, result);
    ok(!/<b>Anna|<script/i.test(page), `${language}: the page escapes the values`);
    ok(page.includes("&lt;b&gt;Anna&lt;/b&gt; &amp; &quot;Co&quot;"), `${language}: the value is escaped`);
    ok(page.includes('data-href="../daten/kunden.daten.json"') && page.includes("Kunden &lt;T&gt;"), `${language}: link to the table`);
    ok(!page.includes("data-id") && !page.includes("data-new"), `${language}: no record form from a query`);
    ok(page.includes('<th data-key="id"') && page.includes('<th data-key="name"'), `${language}: headers can be clicked`);
    eq((page.match(/<tbody>[\s\S]*<\/tbody>/)[0].match(/<tr>/g) || []).length, 2, `${language}: 2 rows`);
  }
  ok(render("de", q, result).includes("Filter: Status ist „aktiv“"), "German rule line");
  ok(render("en", q, result).includes("Filter: Status is “aktiv”"), "English rule line");
  ok(render("de", q, result).includes("Sortierung: Seit ▼"), "German sort line");
}
{
  const { q, result } = runSample({ filter: { any: [{ field: "vip", op: "=", value: true }, { field: "tags", op: "contains", value: "a" }, { field: "rating", op: ">=", value: 4 }, { field: "since", op: "empty" }] } });
  const de = render("de", q, result);
  ok(de.includes("Filter (eine Bedingung genügt): VIP ist ja oder Tags enthält „a“ oder Wert ≥ 4 oder Seit ist leer"), "all kinds of conditions in words: " + de.match(/Filter[^<]*/));
  ok(de.includes("1 Datensatz"), "one record is said in the singular");
}
{
  const { q, result } = runSample({ groupBy: "vip" });
  const de = render("de", q, result);
  ok(de.includes("Gruppen: 2 · 3 Datensätze"), "groups and records (no tick is a group of its own with false): " + de.match(/Gruppen[^<]*/));
  ok(de.includes("Gruppiert nach: VIP") && de.includes(">ja<") && de.includes(">nein<"), "bool groups are said ja/nein");
  ok(!de.includes("data-id"), "a group has no record");
  const sortedPage = render("de", q, result, { sort: { key: "count", dir: "desc" } });
  ok(sortedPage.includes('<span class="dir">▼</span>'), "the arrow of a click on a header");
  const tagged = runSample({ groupBy: "tags" });
  ok(render("de", tagged.q, tagged.result).includes("(leer)"), "the empty group is said");
  ok(render("en", tagged.q, tagged.result).includes("(empty)"), "the empty group is said in English");
}
{
  const { q, result } = runSample({ limit: 2 });
  ok(render("de", q, result).includes("2 von 3 Datensätzen"), "cut by the limit: " + render("de", q, result).match(/\d von[^<]*/));
  ok(render("en", q, result).includes("2 of 3 records"), "cut by the limit, English");
  const none = runSample({ filter: { all: [{ field: "name", op: "=", value: "nobody" }] } });
  ok(render("de", none.q, none.result).includes("Kein Datensatz erfüllt die Bedingungen."), "nothing found");
  ok(!render("de", none.q, none.result).includes("<table>"), "no table without a record");
  const warn = render("de", q, result, { warnings: [{ id: 1, field: "name", code: "wert-typ" }, { id: 1, field: "gibtsnicht", code: "wert-typ" }, { id: 9, field: "name", code: "wert-typ" }] });
  ok(warn.includes("1 Warnung") && warn.includes('class="warn"'), "a warning of a shown field is marked once: " + warn.match(/Datens[^<]*/));
}
// The pages of errors: every example query that is wrong says where.
for (const language of ["de", "en"]) {
  setLanguage(language);
  for (const file of files) {
    const m = /^\.monacoframe\/abfragen\/(.+)\.abfrage\.json$/.exec(file.rel);
    if (!m) continue;
    const parsed = query.parseQuery(m[1], file.text);
    let failure = parsed.ok ? null : parsed;
    if (parsed.ok) {
      const table = tables.get(`${file.project}/${parsed.query.table}`);
      const checked = query.checkQuery(parsed.query, table);
      if (!checked.ok) failure = checked;
    }
    if (!failure) continue;
    const page = qview.queryErrorPage({ title: m[1], errors: failure.errors, problems: failure.problems || [], detail: failure.detail, readonly: failure.readonly, tableErrors: failure.tableErrors || [], css: "", text: t });
    const items = [...page.matchAll(/<li>([^<]*)<\/li>/g)].map(x => x[1]);
    ok(items.length >= 1, `${language}: ${m[1]} has a sentence`);
    ok(items.every(item => !/^(tblErr_|qry\w+_)/.test(item) && !/^[a-z]+(-[a-z]+)*$/.test(item)), `${language}: ${m[1]} no raw code: ${items}`);
    ok(!/\{\d\}/.test(page), `${language}: ${m[1]} has no open place`);
  }
  setLanguage("de");
}
{
  const failure = query.checkQuery({ api: 1, table: "kunden", filter: { all: [{ field: "zzz", op: "=", value: 1 }] }, sort: [{ field: "name", dir: "up" }] }, { ok: true, columns: sample.columns });
  const page = qview.queryErrorPage({ title: "x", errors: failure.errors, problems: failure.problems, css: "", text: t });
  ok(page.includes("Bedingung 1: Das Feld „zzz“ gibt es in der Tabelle nicht."), "place and field: " + page.match(/<li>[^<]*/g));
  ok(page.includes("Sortierung 1: „dir“ muss „asc“ oder „desc“ sein, nicht „up“."), "place and direction");
  const other = qview.queryErrorPage({ title: "x", errors: ["lesen-fehlgeschlagen"], detail: "<x>", headline: t("qryDataErrTitle", "kunden"), css: "", text: t });
  ok(other.includes("Die Daten der Tabelle „kunden“ lassen sich nicht lesen") && other.includes("&lt;x&gt;") && other.includes("Die Datei konnte nicht gelesen werden."), "data error page, escaped");
}
for (const file of ["queryview.js"]) {
  const source = readFileSync(path.join(js, "daten", file), "utf8");
  for (const m of source.matchAll(/\btext\("([A-Za-z0-9_]+)"/g)) ok(m[1] in texts.de && m[1] in texts.en, `text ${m[1]} is used by ${file}`);
}
for (const key of Object.keys(texts.de).filter(key => key.startsWith("qry"))) ok(key in texts.en, `qry text ${key} exists in English`);
for (const key of Object.keys(texts.en).filter(key => key.startsWith("qry"))) ok(key in texts.de, `qry text ${key} exists in German`);
for (const operator of Object.values(query.OPERATORS).flat()) ok(["=", "!=", "<", "<=", ">", ">=", "contains", "starts", "in", "empty", "notempty"].includes(operator), `operator ${operator} has a word`);
ok(!/dangerouslySetInnerHTML|eval\(/.test(readFileSync(path.join(js, "daten", "queryview.js"), "utf8")), "no eval in queryview.js");

// ---------- Care of the files of a project (manage.js) ----------

const manage = await load("daten/manage.js");
const write = await load("daten/write.js");

// A file system in memory that answers like backend.js (and Go): the same codes for the same cases.
function makeFs(initial = {}) {
  const files = new Map(Object.entries(initial).map(([path, text]) => [path, { text, bom: false }]));
  const dirs = new Set(["/p"]);
  for (const path of files.keys()) for (let d = path.slice(0, path.lastIndexOf("/")); d.length > 1; d = d.slice(0, d.lastIndexOf("/"))) dirs.add(d);
  const state = { files, dirs, calls: [], failing: null, noTrash: false, trashed: [] };
  const base = p => p.slice(p.lastIndexOf("/") + 1);
  const parent = p => p.slice(0, p.lastIndexOf("/"));
  const broken = (op, path) => state.failing && state.failing.op === op && state.failing.match(path);
  const boom = (op, path) => ({ err: "system", detail: "boom " + op, name: base(path) });
  const taken = path => files.has(path) || dirs.has(path);
  state.io = {
    async list(path) {
      if (!dirs.has(path)) return { entries: [], err: "system", detail: "no such folder" };
      const entries = [];
      for (const d of dirs) if (parent(d) === path) entries.push({ name: base(d), path: d, dir: true });
      for (const f of files.keys()) if (parent(f) === path) entries.push({ name: base(f), path: f, dir: false });
      return { entries };
    },
    async read(path) {
      state.calls.push(["read", path]);
      const file = files.get(path);
      if (!file) return { err: "missing", name: base(path) };
      return { path, name: base(path), text: file.text, bom: file.bom, stamp: "s:" + file.text };
    },
    async create(dir, name) {
      state.calls.push(["create", dir + "/" + name]);
      if (broken("create", dir + "/" + name)) return boom("create", name);
      if (!dirs.has(dir)) return { err: "system", detail: "no folder", name };
      if (taken(dir + "/" + name)) return { err: "exists", detail: name, name };
      files.set(dir + "/" + name, { text: "", bom: false });
      return { path: dir + "/" + name, name };
    },
    async folder(dir, name) {
      state.calls.push(["folder", dir + "/" + name]);
      if (!dirs.has(dir)) return { err: "system", detail: "no folder", name };
      if (taken(dir + "/" + name)) return { err: "exists", detail: name, name };
      dirs.add(dir + "/" + name);
      return { path: dir + "/" + name, name };
    },
    async save(path, text, bom, stamp) {
      state.calls.push(["save", path]);
      if (broken("save", path)) return boom("save", path);
      const old = files.get(path);
      if (stamp && old && "s:" + old.text !== stamp) return { err: "changed", name: base(path) };
      files.set(path, { text, bom });
      return { path, name: base(path), stamp: "s:" + text };
    },
    async rename(path, name) {
      state.calls.push(["rename", path, name]);
      if (broken("rename", path)) return boom("rename", path);
      const to = parent(path) + "/" + name;
      if (taken(to)) return { err: "exists", detail: name, name };
      files.set(to, files.get(path));
      files.delete(path);
      return { path: to, name };
    },
    async trash(path) {
      state.calls.push(["trash", path]);
      if (broken("trash", path)) return boom("trash", path);
      if (state.noTrash) return { err: "noTrash", detail: "x", name: base(path) };
      files.delete(path);
      state.trashed.push(path);
      return { path, name: base(path) };
    },
    async remove(path) {
      state.calls.push(["remove", path]);
      files.delete(path);
      return { path, name: base(path) };
    },
  };
  state.text = path => (files.has(path) ? files.get(path).text : undefined);
  state.names = dir => [...files.keys()].filter(f => parent(f) === dir).map(base).sort();
  return state;
}
const proj = { root: "/p", dir: "/p/.monacoframe", sep: "/" };
const M = "/p/.monacoframe";
const tableText = write.canon("tabelle", { api: 1, title: "Kunden", columns: [{ key: "name", type: "text" }, { key: "tags", type: "list" }] });
const dataText = write.canon("daten", { api: 1, nextId: 3, rows: [{ id: 1, name: "A" }, { id: 2, name: "B", tags: ["x"] }] }, [{ key: "name" }, { key: "tags" }]);
const queryText = write.canon("abfrage", { api: 1, table: "kunden", title: "Alle", filter: { all: [{ field: "name", op: "contains", value: "a" }] }, limit: 5, keepMe: true });
const formText = write.canon("formular", { api: 1, table: "kunden", groups: [{ title: "G", fields: ["name"] }] });
const projectFs = () => makeFs({
  [`${M}/tabellen/kunden.tabelle.json`]: tableText, [`${M}/daten/kunden.daten.json`]: dataText,
  [`${M}/abfragen/alle.abfrage.json`]: queryText, [`${M}/abfragen/andere.abfrage.json`]: write.canon("abfrage", { api: 1, table: "aufgaben" }),
  [`${M}/abfragen/kaputt.abfrage.json`]: "{ not json", [`${M}/formulare/kunden.formular.json`]: formText,
  [`${M}/tabellen/aufgaben.tabelle.json`]: tableText, "/p/notizen.md": "x",
});

eq(manage.placeOf("/p/.monacoframe/tabellen/kunden.tabelle.json"), { kind: "tabelle", name: "kunden", project: proj }, "place of a table file");
eq(manage.placeOf("C:\\a\\.monacoframe\\abfragen\\x.abfrage.json").project, { root: "C:\\a", dir: "C:\\a\\.monacoframe", sep: "\\" }, "place on Windows");
ok(manage.placeOf("/p/.monacoframe/daten/x.tabelle.json") === null, "folder and ending must fit");
ok(manage.placeOf("/p/.monacoframe/tabellen/x.json") === null && manage.placeOf("/p/x/tabellen/x.tabelle.json") === null, "other paths are no place");
eq(manage.filePath(proj, "daten", "kunden"), `${M}/daten/kunden.daten.json`, "path of a file");

{ // a new table, in a project that has no .monacoframe yet
  const fs = makeFs();
  const made = await manage.newTable(fs.io, proj, "kunden");
  ok(made.ok && made.path === `${M}/tabellen/kunden.tabelle.json`, "new table: " + JSON.stringify(made));
  const loaded = model.loadTableFile("kunden", fs.text(made.path));
  ok(loaded.ok && loaded.columns.length === 1 && loaded.columns[0].key === "name", "the new table is valid");
  ok(model.loadTableFile("kunden", fs.text(made.path)).ok && write.canon("tabelle", JSON.parse(fs.text(made.path))) === fs.text(made.path), "it is in the writing style");
  ok(fs.dirs.has(M) && fs.dirs.has(`${M}/tabellen`), "the folders were made");
  eq(fs.names(`${M}/tabellen`), ["kunden.tabelle.json"], "no data file yet");
  eq((await manage.newTable(fs.io, proj, "kunden")).code, "name-vergeben", "a taken name");
  for (const bad of ["Kunden", "a b", "", "a--b", "con", "../x", "x".repeat(51)]) eq((await manage.newTable(fs.io, proj, bad)).code, "name-ungueltig", `bad name ${JSON.stringify(bad).slice(0, 20)}`);
  const withData = makeFs({ [`${M}/daten/waise.daten.json`]: dataText });
  eq((await manage.newTable(withData.io, proj, "waise")).code, "daten-vorhanden", "data without a table would be taken over: refused");
  eq(withData.names(`${M}/tabellen`).length, 0, "and nothing was made");
  const broken = makeFs();
  broken.failing = { op: "save", match: () => true };
  const failed = await manage.newTable(broken.io, proj, "x");
  ok(!failed.ok && failed.code === "io" && failed.detail === "boom save", "a write error is reported");
  eq(broken.names(`${M}/tabellen`), [], "and the empty file does not stay");
}
{ // a new query
  const fs = projectFs();
  const made = await manage.newQuery(fs.io, proj, "neu", "kunden");
  ok(made.ok, "new query");
  const parsed = query.parseQuery("neu", fs.text(made.path));
  ok(parsed.ok && parsed.query.table === "kunden" && Object.keys(parsed.query).join() === "api,table", "the query names the table only: " + fs.text(made.path));
  ok(query.checkQuery(parsed.query, model.loadTableFile("kunden", tableText)).ok, "it runs");
  eq((await manage.newQuery(fs.io, proj, "neu", "kunden")).code, "name-vergeben", "taken");
  eq((await manage.newQuery(fs.io, proj, "x", "gibtsnicht")).code, "tabelle-fehlt", "no such table");
  eq((await manage.newQuery(fs.io, proj, "x", "../etc")).code, "tabelle-fehlt", "a table name is a name");
  eq((await manage.newQuery(fs.io, proj, "Bad", "kunden")).code, "name-ungueltig", "bad name");
}
{ // copies
  const fs = projectFs();
  fs.files.get(`${M}/daten/kunden.daten.json`).bom = true;
  const made = await manage.duplicate(fs.io, proj, "tabelle", "kunden", "kopie");
  ok(made.ok && made.created.length === 2, "copy of a table and its data");
  eq(fs.text(`${M}/tabellen/kopie.tabelle.json`), tableText, "the table is the same");
  eq(fs.text(`${M}/daten/kopie.daten.json`), dataText, "the data are the same");
  ok(fs.files.get(`${M}/daten/kopie.daten.json`).bom === true, "also the BOM");
  eq(fs.names(`${M}/abfragen`), ["alle.abfrage.json", "andere.abfrage.json", "kaputt.abfrage.json"], "queries stay with the original");
  eq((await manage.duplicate(fs.io, proj, "tabelle", "kunden", "kopie")).code, "name-vergeben", "target taken");
  eq((await manage.duplicate(fs.io, proj, "tabelle", "nix", "k2")).code, "tabelle-fehlt", "no such table");
  const noData = await manage.duplicate(fs.io, proj, "tabelle", "aufgaben", "aufgaben2");
  ok(noData.ok && noData.created.length === 1 && fs.text(`${M}/daten/aufgaben2.daten.json`) === undefined, "a table without data is copied without data");
  const half = projectFs();
  half.failing = { op: "save", match: p => p.endsWith("kopie.daten.json") };
  const bad = await manage.duplicate(half.io, proj, "tabelle", "kunden", "kopie");
  ok(!bad.ok && bad.code === "io", "failure in the second file");
  ok(half.text(`${M}/tabellen/kopie.tabelle.json`) === undefined && half.text(`${M}/daten/kopie.daten.json`) === undefined, "nothing of the copy stays");
  const q = await manage.duplicate(fs.io, proj, "abfrage", "alle", "alle-2");
  ok(q.ok && fs.text(`${M}/abfragen/alle-2.abfrage.json`) === queryText, "copy of a query");
  eq((await manage.duplicate(fs.io, proj, "abfrage", "alle", "ALLE")).code, "name-ungueltig", "name of the copy is checked");
}
{ // a new name for a table
  const fs = projectFs();
  const done = await manage.renameTable(fs.io, proj, "kunden", "partner");
  ok(done.ok, "rename: " + JSON.stringify(done));
  eq(done.renamed.map(x => x.to), [`${M}/tabellen/partner.tabelle.json`, `${M}/daten/partner.daten.json`], "table and data are renamed");
  ok(fs.text(`${M}/tabellen/kunden.tabelle.json`) === undefined && fs.text(`${M}/daten/kunden.daten.json`) === undefined, "the old names are gone");
  eq(done.changed, [`${M}/abfragen/alle.abfrage.json`, `${M}/formulare/kunden.formular.json`], "the files that named the table follow");
  const after = JSON.parse(fs.text(`${M}/abfragen/alle.abfrage.json`));
  ok(after.table === "partner" && after.keepMe === true && after.limit === 5 && after.filter.all.length === 1, "the query keeps everything else");
  eq(fs.text(`${M}/abfragen/alle.abfrage.json`), write.canon("abfrage", after), "and is in the writing style");
  eq(JSON.parse(fs.text(`${M}/formulare/kunden.formular.json`)).table, "partner", "also the form");
  eq(JSON.parse(fs.text(`${M}/abfragen/andere.abfrage.json`)).table, "aufgaben", "a query of another table is not touched");
  eq(fs.text(`${M}/abfragen/kaputt.abfrage.json`), "{ not json", "a file that is no JSON is not touched");
  eq((await manage.renameTable(fs.io, proj, "partner", "aufgaben")).code, "name-vergeben", "the new name is taken");
  eq((await manage.renameTable(fs.io, proj, "nix", "x")).code, "tabelle-fehlt", "no such table");
  eq((await manage.renameTable(fs.io, proj, "partner", "Gross")).code, "name-ungueltig", "bad name");
  eq(await manage.renameTable(fs.io, proj, "partner", "partner"), { ok: true, renamed: [], changed: [] }, "the same name is nothing");

  const open = projectFs();
  const refused = await manage.renameTable(open.io, proj, "kunden", "partner", [`${M}/abfragen/alle.abfrage.json`]);
  ok(refused.code === "tab-offen" && refused.arg === "alle.abfrage.json", "a query that is open stops it: " + JSON.stringify(refused));
  ok(open.text(`${M}/tabellen/kunden.tabelle.json`) === tableText && !open.calls.some(c => c[0] === "rename" || c[0] === "save"), "and nothing was changed");
  const okOpen = await manage.renameTable(open.io, proj, "kunden", "partner", [`${M}/tabellen/kunden.tabelle.json`, `${M}/daten/kunden.daten.json`]);
  ok(okOpen.ok, "the table and its data may be open (their tabs follow the new path)");

  const newer = projectFs();
  newer.files.set(`${M}/abfragen/zukunft.abfrage.json`, { text: '{"api": 2, "table": "kunden"}', bom: false });
  eq((await manage.renameTable(newer.io, proj, "kunden", "partner")).code, "schreibgeschuetzt", "a file of a newer format stops it");
  ok(newer.text(`${M}/tabellen/kunden.tabelle.json`) === tableText, "and nothing was changed");

  const half = projectFs();
  half.failing = { op: "save", match: p => p.endsWith("kunden.formular.json") };
  const bad = await manage.renameTable(half.io, proj, "kunden", "partner");
  ok(!bad.ok && bad.code === "io", "failure at the last file");
  ok(half.text(`${M}/tabellen/kunden.tabelle.json`) === tableText && half.text(`${M}/daten/kunden.daten.json`) === dataText, "table and data are back under the old names");
  ok(half.text(`${M}/tabellen/partner.tabelle.json`) === undefined && half.text(`${M}/daten/partner.daten.json`) === undefined, "no file with the new name");
  eq(half.text(`${M}/abfragen/alle.abfrage.json`), queryText, "the first query has its old text again");
  const moved = projectFs();
  moved.failing = { op: "rename", match: p => p.endsWith("kunden.daten.json") };
  const stuck = await manage.renameTable(moved.io, proj, "kunden", "partner");
  ok(!stuck.ok && moved.text(`${M}/tabellen/kunden.tabelle.json`) === tableText, "failure at the data file: the table is back");
  const changed = projectFs();
  changed.io.save = async () => ({ err: "changed", name: "alle.abfrage.json" });
  const clash = await manage.renameTable(changed.io, proj, "kunden", "partner");
  ok(!clash.ok && clash.err === "changed" && changed.text(`${M}/tabellen/kunden.tabelle.json`) === tableText, "a query that was changed meanwhile stops it, nothing changes");

  const orphan = makeFs({ [`${M}/daten/waise.daten.json`]: dataText });
  ok((await manage.renameTable(orphan.io, proj, "waise", "wiese")).ok && orphan.text(`${M}/daten/wiese.daten.json`) === dataText, "data without a table can be renamed");
}
{ // a new name for a query
  const fs = projectFs();
  const done = await manage.renameFile(fs.io, proj, "abfrage", "alle", "alles");
  ok(done.ok && fs.text(`${M}/abfragen/alles.abfrage.json`) === queryText && fs.text(`${M}/abfragen/alle.abfrage.json`) === undefined, "renamed query");
  eq((await manage.renameFile(fs.io, proj, "abfrage", "alles", "andere")).code, "name-vergeben", "taken");
  eq((await manage.renameFile(fs.io, proj, "abfrage", "alles", "Alles")).code, "name-ungueltig", "bad name");
}
{ // deleting
  const fs = projectFs();
  const plan = await manage.planDelete(fs.io, proj, "kunden");
  ok(plan.ok && plan.table === `${M}/tabellen/kunden.tabelle.json` && plan.data === `${M}/daten/kunden.daten.json`, "plan: table and data");
  eq(plan.linked.map(x => x.name + "." + x.kind), ["alle.abfrage", "kunden.formular"], "plan: the files that name the table");
  eq(plan.paths[plan.paths.length - 1], plan.table, "the table goes last");
  eq((await manage.planDelete(fs.io, proj, "nix")).code, "tabelle-fehlt", "plan: no such table");
  const done = await manage.trashFiles(fs.io, plan.paths);
  ok(done.ok && done.noTrash.length === 0 && done.done.length === 4, "trashed");
  eq(fs.names(`${M}/tabellen`), ["aufgaben.tabelle.json"], "the other table stays");
  ok(fs.text(`${M}/abfragen/andere.abfrage.json`) !== undefined && fs.text("/p/notizen.md") === "x", "other files stay");
  const stuck = projectFs();
  stuck.noTrash = true;
  const first = await manage.trashFiles(stuck.io, (await manage.planDelete(stuck.io, proj, "kunden")).paths);
  ok(first.ok && first.noTrash.length === 4 && first.done.length === 0, "no trash: the person is asked");
  const forced = await manage.removeFiles(stuck.io, first.noTrash);
  ok(forced.ok && stuck.text(`${M}/daten/kunden.daten.json`) === undefined, "deleted for good");
  const err = projectFs();
  err.failing = { op: "trash", match: p => p.endsWith("kunden.daten.json") };
  const bad = await manage.trashFiles(err.io, (await manage.planDelete(err.io, proj, "kunden")).paths);
  ok(!bad.ok && bad.code === "io" && bad.done.length === 2 && err.text(`${M}/tabellen/kunden.tabelle.json`) === tableText, "an error stops it, the table stays (the last)");
  const orphan = makeFs({ [`${M}/daten/waise.daten.json`]: dataText });
  const plan2 = await manage.planDelete(orphan.io, proj, "waise");
  ok(plan2.ok && plan2.table === "" && plan2.paths.length === 1, "data without a table can be deleted");
}

// ---------- Columns (columns.js) ----------

const cols = await load("daten/columns.js");
{
  const T = write.canon("tabelle", { api: 1, title: "Kunden", columns: [
    { key: "name", label: "Name", type: "text", required: true },
    { key: "status", type: "choice", choices: ["neu", "aktiv"], default: "neu", extra: "bleibt" },
    { key: "rating", type: "number", min: 1, max: 5, integer: true, hint: "1 bis 5" },
    { key: "vip", type: "bool", default: false },
  ], note: "stays" });
  const parsed = cols.parseTable(T);
  ok(parsed.ok && parsed.columns.length === 4 && parsed.title === "Kunden" && parsed.object.note === "stays", "parseTable");
  ok(!cols.parseTable("{").ok && !cols.parseTable('{"api": 2, "columns": []}').ok, "parseTable: a bad file");
  // fields of a column and back: the same column
  for (const column of parsed.columns) {
    const built = cols.buildColumn(cols.fieldsOf(column), column, parsed.columns.filter(c => c !== column).map(c => c.key));
    eq(built.errors, {}, `fields of ${column.key}: no errors`);
    eq(built.column, column, `fields of ${column.key} and back give the same column`);
  }
  const fields = key => ({ ...cols.fieldsOf(parsed.columns[0]), ...key });
  const build = (over, base = parsed.columns[0], others = ["status", "rating", "vip"]) => cols.buildColumn(fields(over), base, others);
  eq(build({ key: "Name" }).errors, { key: "spalte-ungueltig" }, "key: capital letter");
  eq(build({ key: "1a" }).errors, { key: "spalte-ungueltig" }, "key: digit first");
  eq(build({ key: "a-b" }).errors, { key: "spalte-ungueltig" }, "key: hyphen");
  eq(build({ key: "x".repeat(41) }).errors, { key: "spalte-ungueltig" }, "key: 41 characters");
  eq(build({ key: "id" }).errors, { key: "spalte-reserviert" }, "key: id");
  eq(build({ key: "status" }).errors, { key: "spalten-doppelt" }, "key: twice");
  eq(build({ key: " ok_1 " }).column.key, "ok_1", "key: trimmed");
  eq(build({ label: "  Der   Name \n" }).column.label, "Der Name", "label: blanks");
  ok(!("label" in build({ label: "" }).column), "label: empty is not written");
  ok(!("required" in build({ required: false }).column) && build({ required: true }).column.required === true, "required");
  const boolColumn = { key: "vip", type: "bool" };
  ok(!("required" in cols.buildColumn({ ...cols.fieldsOf(boolColumn), required: true }, boolColumn, []).column), "bool is never required");
  // type change: what does not belong to the type goes
  const asText = cols.buildColumn({ ...cols.fieldsOf(parsed.columns[2]), type: "text" }, parsed.columns[2], []);
  ok(!("min" in asText.column) && !("max" in asText.column) && !("integer" in asText.column) && asText.column.hint === "1 bis 5", "type change: min, max, integer go, hint stays");
  const asChoice = cols.buildColumn({ ...cols.fieldsOf(parsed.columns[0]), type: "choice", choices: "a\n\n b \na" }, parsed.columns[0], []);
  eq(asChoice.errors, { choices: "auswahl-doppelt" }, "choices: twice");
  eq(cols.buildColumn({ ...cols.fieldsOf(parsed.columns[0]), type: "choice", choices: "" }, parsed.columns[0], []).errors, { choices: "auswahl-fehlt" }, "choices: none");
  eq(cols.buildColumn({ ...cols.fieldsOf(parsed.columns[0]), type: "choice", choices: Array.from({ length: 101 }, (_, i) => "c" + i).join("\n") }, parsed.columns[0], []).errors, { choices: "auswahl-fehlt" }, "choices: 101");
  eq(cols.buildColumn({ ...cols.fieldsOf(parsed.columns[0]), type: "choice", choices: "x\ny" }, parsed.columns[0], []).column.choices, ["x", "y"], "choices: lines");
  // the extra keys of a column stay
  eq(cols.buildColumn(cols.fieldsOf(parsed.columns[1]), parsed.columns[1], []).column.extra, "bleibt", "unknown keys of a column stay");
  // number
  const num = over => cols.buildColumn({ ...cols.fieldsOf(parsed.columns[2]), ...over }, parsed.columns[2], []);
  eq(num({ min: "1,5", max: "9" }).column.min, 1.5, "min: comma");
  eq(num({ min: "abc" }).errors, { min: "wert-zahl" }, "min: no number");
  eq(num({ min: "6", max: "5" }).errors, { max: "min-max" }, "min above max");
  ok(!("min" in num({ min: "" }).column), "min: empty is not written");
  // the default value is checked like a value of a record
  const def = (over, base) => cols.buildColumn({ ...cols.fieldsOf(base), ...over }, base, []);
  eq(def({ default: "x" }, parsed.columns[2]).errors, { default: "wert-zahl" }, "default: no number");
  eq(def({ default: "9" }, parsed.columns[2]).errors, { default: "wert-bereich" }, "default: out of range");
  eq(def({ default: "2.5" }, parsed.columns[2]).errors, { default: "wert-bereich" }, "default: not an integer");
  eq(def({ default: "3" }, parsed.columns[2]).column.default, 3, "default: a number");
  eq(def({ default: "zzz" }, parsed.columns[1]).errors, { default: "wert-auswahl" }, "default: not a choice");
  eq(def({ default: "aktiv" }, parsed.columns[1]).column.default, "aktiv", "default: a choice");
  eq(def({ choices: "aktiv" }, parsed.columns[1]).errors, { default: "wert-auswahl" }, "default: gone from the choices");
  eq(def({ default: "31.2.2026" }, { key: "d", type: "date" }).errors, { default: "wert-datum" }, "default: bad date");
  eq(def({ default: "5.3.2026" }, { key: "d", type: "date" }).column.default, "2026-03-05", "default: German date");
  eq(def({ default: "{heute}" }, { key: "d", type: "date" }).column.default, "{heute}", "default: {heute}");
  ok(def({ default: "{heute}" }, { key: "t", type: "text" }).column.default === "{heute}", "default: {heute} is a plain text in a text column");
  eq(def({ default: "a\nb" }, { key: "l", type: "list" }).column.default, ["a", "b"], "default: a list");
  ok(!("default" in def({ default: "  " }, parsed.columns[0]).column), "default: empty is not written");
  eq(def({ default: true }, boolColumn).column.default, true, "default: bool ticked");
  eq(def({ default: false }, { key: "vip", type: "bool", default: false }).column.default, false, "default: bool false stays false");
  ok(!("default" in def({ default: false }, boolColumn).column), "default: bool unticked, none before: none");

  // Changing the text
  const set = cols.setColumn(T, 0, { ...parsed.columns[0], label: "Kunde" });
  ok(set.ok && JSON.parse(set.text).columns[0].label === "Kunde" && JSON.parse(set.text).note === "stays" && set.text === write.canon("tabelle", JSON.parse(set.text)), "setColumn: writing style, the rest stays");
  const add = cols.addColumn(T);
  ok(add.ok && add.index === 4 && JSON.parse(add.text).columns[4].key === "spalte" && model.loadTable(add.text).ok, "addColumn");
  const add2 = cols.addColumn(add.text);
  eq(JSON.parse(add2.text).columns[5].key, "spalte2", "addColumn: a free key");
  const full = write.canon("tabelle", { api: 1, columns: Array.from({ length: 100 }, (_, i) => ({ key: "c" + i, type: "text" })) });
  eq(cols.addColumn(full).code, "zu-viele-spalten", "addColumn: at most 100");
  const del = cols.removeColumn(T, 1);
  ok(del.ok && JSON.parse(del.text).columns.map(c => c.key).join() === "name,rating,vip" && del.index === 1, "removeColumn");
  eq(cols.removeColumn(cols.removeColumn(cols.removeColumn(del.text, 0).text, 0).text, 0).code, "letzte-spalte", "removeColumn: the last one stays");
  eq(JSON.parse(cols.moveColumn(T, 1, -1).text).columns.map(c => c.key).join(), "status,name,rating,vip", "moveColumn up");
  eq(cols.moveColumn(T, 1, -1).index, 0, "moveColumn: index follows");
  eq(cols.moveColumn(T, 0, -1).code, "spalte-ungueltig", "moveColumn: not past the top");
  eq(cols.moveColumn(T, 3, 1).code, "spalte-ungueltig", "moveColumn: not past the bottom");
  eq(JSON.parse(cols.setTitle(T, "  Meine  Kunden ").text).title, "Meine Kunden", "setTitle");
  ok(!("title" in JSON.parse(cols.setTitle(T, "").text)), "setTitle: empty removes it");
  ok(!cols.setColumn("{", 0, {}).ok, "ops on a bad text");

  // Sessions: which column is which
  const sessions = cols.createSessions();
  sessions.sync("/t", ["name", "status", "rating"]);
  eq(sessions.list("/t", ["name", "status", "rating"]), [], "sessions: nothing renamed at first");
  sessions.renamed("/t", 1, "zustand");
  sessions.sync("/t", ["name", "zustand", "rating"]);
  eq(sessions.list("/t", ["name", "status", "rating"]), [{ from: "status", to: "zustand" }], "sessions: a rename");
  sessions.renamed("/t", 1, "state");
  eq(sessions.list("/t", ["name", "status", "rating"]), [{ from: "status", to: "state" }], "sessions: a rename of a rename");
  sessions.renamed("/t", 1, "status");
  eq(sessions.list("/t", ["name", "status", "rating"]), [], "sessions: back to the first name");
  sessions.renamed("/t", 1, "zustand");
  sessions.moved("/t", 1, 0);
  sessions.sync("/t", ["zustand", "name", "rating"]);
  eq(sessions.list("/t", ["name", "status", "rating"]), [{ from: "status", to: "zustand" }], "sessions: a column that moves keeps its rename");
  sessions.added("/t", "neu");
  sessions.sync("/t", ["zustand", "name", "rating", "neu"]);
  eq(sessions.list("/t", ["name", "status", "rating"]), [{ from: "status", to: "zustand" }], "sessions: a new column is no rename");
  sessions.removed("/t", 3);
  sessions.sync("/t", ["zustand", "name", "rating"]);
  // edited in the source: a key that is gone and a new one are no rename
  sessions.sync("/t", ["zustand", "name", "bewertung"]);
  eq(sessions.list("/t", ["name", "status", "rating"]), [{ from: "status", to: "zustand" }], "sessions: a source edit is no rename");
  eq(sessions.list("/t", ["name", "rating"]), [], "sessions: a rename needs the column on the disk");
  sessions.saved("/t");
  ok(!sessions.has("/t"), "sessions: saved");
  // a swap
  sessions.sync("/s", ["a", "b"]);
  sessions.renamed("/s", 0, "b0"); sessions.renamed("/s", 1, "a"); sessions.renamed("/s", 0, "b");
  sessions.sync("/s", ["b", "a"]);
  eq(sessions.list("/s", ["a", "b"]), [{ from: "a", to: "b" }, { from: "b", to: "a" }], "sessions: a swap");
}
{
  // Names in the files of a table
  const q = { api: 1, table: "kunden", columns: ["name", "status"], filter: { any: [{ field: "status", op: "=", value: "x" }, { field: "id", op: ">", value: 1 }] }, sort: [{ field: "status", dir: "asc" }, { field: "id", dir: "desc" }] };
  eq([...cols.referencesOf("abfrage", q)].sort(), ["name", "status"], "references of a query (id is none)");
  eq(cols.renameIn("abfrage", q, { status: "zustand" }), { ...q, columns: ["name", "zustand"], filter: { any: [{ field: "zustand", op: "=", value: "x" }, { field: "id", op: ">", value: 1 }] }, sort: [{ field: "zustand", dir: "asc" }, { field: "id", dir: "desc" }] }, "rename in a query");
  eq(q.columns, ["name", "status"], "the object is copied");
  const g = { api: 1, table: "kunden", groupBy: "status", sort: [{ field: "count", dir: "desc" }, { field: "status", dir: "asc" }] };
  eq(cols.renameIn("abfrage", g, { status: "z", count: "n" }), { ...g, groupBy: "z", sort: [{ field: "count", dir: "desc" }, { field: "z", dir: "asc" }] }, "rename in a group query: count stays the count");
  const f = { api: 1, table: "kunden", groups: [{ title: "G", fields: ["name", "status"] }], readonly: ["status"] };
  eq(cols.renameIn("formular", f, { status: "z" }), { ...f, groups: [{ title: "G", fields: ["name", "z"] }], readonly: ["z"] }, "rename in a form");
  const v = { api: 1, table: "kunden", values: { status: "neu", name: "x" } };
  eq(cols.renameIn("vorlage", v, { status: "z" }), { ...v, values: { z: "neu", name: "x" } }, "rename in a template");
  eq(cols.renameIn("abfrage", { api: 1, table: "t" }, { a: "b" }), { api: 1, table: "t" }, "a query with nothing to rename");
  eq(cols.renameIn("abfrage", { api: 1, columns: ["a", "b"] }, { a: "b", b: "a" }).columns, ["b", "a"], "a swap in one step");
  const data = { api: 1, nextId: 3, rows: [{ id: 1, a: 1, b: 2 }, { id: 2, a: 3, extra: 1 }, { id: 3 }] };
  const r = cols.renameInData(data, { a: "b", b: "a" });
  eq(r.object.rows, [{ id: 1, b: 1, a: 2 }, { id: 2, b: 3, extra: 1 }, { id: 3 }], "rename in the records: a swap");
  eq(r.changed, 2, "the records that changed");
  eq(data.rows[0], { id: 1, a: 1, b: 2 }, "records: the object is copied");
  const c = cols.renameInData({ rows: [{ id: 7, a: 1, z: 2 }] }, { a: "z" });
  ok(c.conflict === 7 && c.key === "z", "a record that has the new key already: a conflict");
}
{
  // The plan and the work
  const newCols = [{ key: "name", type: "text" }, { key: "zustand", type: "choice", choices: ["a"] }];
  const fsx = makeFs({
    [`${M}/tabellen/kunden.tabelle.json`]: tableText,
    [`${M}/daten/kunden.daten.json`]: write.canon("daten", { api: 1, nextId: 3, rows: [{ id: 1, name: "A", status: "a" }, { id: 2, name: "B" }] }, [{ key: "name" }, { key: "status" }]),
    [`${M}/abfragen/q1.abfrage.json`]: write.canon("abfrage", { api: 1, table: "kunden", columns: ["name", "status"], keepMe: 1 }),
    [`${M}/abfragen/q2.abfrage.json`]: write.canon("abfrage", { api: 1, table: "kunden", columns: ["name"] }),
    [`${M}/abfragen/q3.abfrage.json`]: write.canon("abfrage", { api: 1, table: "aufgaben", columns: ["status"] }),
    [`${M}/abfragen/q4.abfrage.json`]: "{ nope",
    [`${M}/abfragen/q5.abfrage.json`]: write.canon("abfrage", { api: 1, table: "kunden", groupBy: "rating" }),
    [`${M}/formulare/kunden.formular.json`]: write.canon("formular", { api: 1, table: "kunden", groups: [{ title: "G", fields: ["status", "name"] }], readonly: ["status"] }),
    [`${M}/vorlagen/v.vorlage.json`]: write.canon("vorlage", { api: 1, table: "kunden", values: { status: "a" } }),
  });
  const nothing = await cols.planChanges(fsx.io, proj, "kunden", [], [], newCols);
  ok(nothing.files.length === 0 && nothing.blockers.length === 0 && fsx.calls.length === 0, "no change: nothing is read");
  const plan = await cols.planChanges(fsx.io, proj, "kunden", [{ from: "status", to: "zustand" }], ["rating"], newCols);
  eq(plan.files.map(f => `${f.kind}:${f.name}`).sort(), ["abfrage:q1", "daten:kunden", "formular:kunden", "vorlage:v"], "plan: the files that change");
  eq(plan.stale.map(f => `${f.kind}:${f.name}:${f.keys}`), ["abfrage:q5:rating"], "plan: a query that names a removed column");
  ok(plan.blockers.length === 0 && plan.open.length === 0, "plan: no blocker");
  const dataFile = plan.files.find(f => f.kind === "daten");
  eq(JSON.parse(dataFile.text).rows, [{ id: 1, name: "A", zustand: "a" }, { id: 2, name: "B" }], "plan: the records follow");
  ok(dataFile.count === 1 && dataFile.text === write.canon("daten", JSON.parse(dataFile.text), newCols), "plan: the data in the writing style");
  eq(JSON.parse(plan.files.find(f => f.name === "q1").text).keepMe, 1, "plan: unknown keys of a query stay");
  ok(fsx.text(`${M}/abfragen/q1.abfrage.json`).includes('"status"'), "plan: nothing is written yet");
  // open in a tab
  const open = await cols.planChanges(fsx.io, proj, "kunden", [{ from: "status", to: "zustand" }], [], newCols, [`${M}/Abfragen/Q1.abfrage.json`.replace("Abfragen", "abfragen").replace("Q1", "q1")]);
  eq(open.open, ["q1.abfrage.json"], "plan: a file that is open in a tab");
  // only removed columns: nothing changes, the names are listed
  const gone = await cols.planChanges(fsx.io, proj, "kunden", [], ["status"], newCols);
  ok(gone.files.length === 0 && gone.stale.map(f => f.name).sort().join() === "kunden,q1,v", "plan: removing changes no file, the files that name it are listed: " + JSON.stringify(gone.stale));
  // do it
  const done = await cols.applyChanges(fsx.io, plan);
  ok(done.ok, "apply");
  ok(fsx.text(`${M}/abfragen/q1.abfrage.json`).includes("zustand") && fsx.text(`${M}/daten/kunden.daten.json`).includes("zustand"), "apply: written");
  ok(fsx.text(`${M}/abfragen/q3.abfrage.json`).includes('"status"') && fsx.text(`${M}/abfragen/q2.abfrage.json`).includes('"name"'), "apply: the other tables' files and untouched files stay");
  await done.undo();
  ok(fsx.text(`${M}/abfragen/q1.abfrage.json`).includes('"status"') && !fsx.text(`${M}/daten/kunden.daten.json`).includes("zustand"), "undo: all files are as they were");
  // a write error half way: what was written goes back
  fsx.failing = { op: "save", match: p => p.endsWith("q1.abfrage.json") };
  const failed = await cols.applyChanges(fsx.io, plan);
  ok(!failed.ok && failed.err === "system" && !fsx.text(`${M}/daten/kunden.daten.json`).includes("zustand"), "a write error: the files before it are put back");
  fsx.failing = null;
  // someone changed a file since it was read
  fsx.files.set(`${M}/formulare/kunden.formular.json`, { text: formText + " ", bom: false });
  const changed = await cols.applyChanges(fsx.io, plan);
  ok(!changed.ok && changed.err === "changed" && !fsx.text(`${M}/daten/kunden.daten.json`).includes("zustand"), "a file that changed meanwhile: nothing is written");
  // blockers
  const bad = makeFs({ [`${M}/daten/kunden.daten.json`]: "{ nope", [`${M}/tabellen/kunden.tabelle.json`]: tableText });
  eq((await cols.planChanges(bad.io, proj, "kunden", [{ from: "name", to: "x" }], [], newCols)).blockers.map(b => b.code), ["daten-fehlerhaft"], "blocker: damaged data");
  const newer = makeFs({ [`${M}/daten/kunden.daten.json`]: '{"api": 2, "rows": []}', [`${M}/abfragen/n.abfrage.json`]: '{"api": 2, "table": "kunden", "columns": ["name"]}' });
  eq((await cols.planChanges(newer.io, proj, "kunden", [{ from: "name", to: "x" }], [], newCols)).blockers.map(b => b.code).sort(), ["schreibgeschuetzt", "schreibgeschuetzt"], "blocker: files of a newer format");
  const clash = makeFs({ [`${M}/daten/kunden.daten.json`]: write.canon("daten", { api: 1, nextId: 2, rows: [{ id: 1, a: 1, x: 2 }] }, [{ key: "a" }, { key: "x" }]) });
  const hit = await cols.planChanges(clash.io, proj, "kunden", [{ from: "a", to: "x" }], [], newCols);
  ok(hit.blockers.length === 1 && hit.blockers[0].code === "werte-vorhanden" && hit.blockers[0].arg === "x" && hit.blockers[0].id === 1, "blocker: values under the new key: " + JSON.stringify(hit.blockers));
  // no data file: only the files
  const noData = makeFs({ [`${M}/abfragen/q.abfrage.json`]: write.canon("abfrage", { api: 1, table: "kunden", columns: ["status"] }) });
  eq((await cols.planChanges(noData.io, proj, "kunden", [{ from: "status", to: "z" }], [], newCols)).files.map(f => f.kind), ["abfrage"], "a table without data");
}

{
  // The list of the columns (columnlist.js) and the questions when the table is saved (columnsave.js)
  const list = await load("daten/columnlist.js");
  const save = await load("daten/columnsave.js");
  const tx = (key, ...args) => ((texts.de[key] ?? key).replace(/\{(\d)\}/g, (_, i) => args[Number(i)]));
  const columnSet = [
    { key: "name", label: "<b>Name</b>", type: "text", required: true, hint: "x\"y" },
    { key: "stufe", type: "choice", choices: ["a", "b"], default: "a" },
    { key: "wert", type: "number", min: 1, max: 5, integer: true },
    { key: "ok", type: "bool", default: true },
  ];
  const page = list.columnsPage({ title: "Kunden <1>", name: "kunden", columns: columnSet, css, text: tx, editable: true });
  ok(page.includes("&lt;b&gt;Name&lt;/b&gt;") && !page.includes("<b>Name</b>") && page.includes("Kunden &lt;1&gt;"), "columnlist: everything is escaped");
  ok(page.includes("data-new-column") && page.includes("data-table") && (page.match(/data-col="/g) || []).length === 4, "columnlist: the buttons and the rows");
  ok(/data-move="-1"[^>]*disabled/.test(page) && (page.match(/data-move="1"[^>]*disabled/g) || []).length === 1, "columnlist: the first cannot go up, the last not down");
  ok(page.includes("1 bis 5") && page.includes("Nur ganze Zahlen") && page.includes("a, b"), "columnlist: details of choice and number");
  const printed = list.columnsPage({ title: "K", name: "k", columns: columnSet, css, text: tx, editable: false });
  ok(!printed.includes("data-new-column") && !printed.includes("data-move") && printed.includes("data-col=\"0\""), "columnlist: a page for the printer has no buttons");
  ok(printed.includes("Content-Security-Policy"), "columnlist: no scripts");

  // The sentences of the question
  const rename = [{ from: "status", to: "zustand" }];
  const plan = { files: [
    { kind: "daten", name: "kunden", count: 2 }, { kind: "abfrage", name: "q1" }, { kind: "formular", name: "kunden" },
  ], stale: [{ kind: "abfrage", name: "q5", keys: ["rating"] }], blockers: [], open: [] };
  const sentence = save.summary({ table: "Kunden", renames: rename, plan, text: tx });
  ok(sentence.includes("„Kunden“") && sentence.includes("• Spalte „status“ heißt jetzt „zustand“") && sentence.includes("In 2 Datensätzen wandert") && sentence.includes("Abfrage „q1“") && sentence.includes("Formular „kunden“") && sentence.includes("Abfrage „q5“: rating"), "summary: " + sentence);
  const only = save.summary({ table: "K", renames: [], plan: { files: [], stale: plan.stale }, text: tx });
  ok(only.startsWith("Die Tabelle „K“ wird gespeichert.") && only.includes("rating") && !only.includes("heißt jetzt"), "summary: only removed columns");
  eq(save.blocker({ code: "werte-vorhanden", arg: "x", id: 4 }, tx), "Im Datensatz 4 steht schon ein Wert unter „x“.", "blocker: values");
  ok(save.blocker({ code: "daten-fehlerhaft", arg: "a.daten.json" }, tx).includes("a.daten.json"), "blocker: damaged");

  // prepare: the whole way, with the questions answered by a script
  const table = write.canon("tabelle", { api: 1, columns: [{ key: "name", type: "text" }, { key: "status", type: "text" }] });
  const files = () => ({
    [`${M}/tabellen/kunden.tabelle.json`]: table,
    [`${M}/daten/kunden.daten.json`]: write.canon("daten", { api: 1, nextId: 2, rows: [{ id: 1, name: "A", status: "x" }] }, [{ key: "name" }, { key: "status" }]),
    [`${M}/abfragen/q.abfrage.json`]: write.canon("abfrage", { api: 1, table: "kunden", columns: ["status"] }),
  });
  const setup = (answer, open = []) => {
    const fsx = makeFs(files());
    const sessions = cols.createSessions();
    const asked = [];
    const errors = [];
    const saver = save.create({ io: fsx.io, text: tx, ask: async (message, choices) => { asked.push({ message, choices }); return answer(choices); }, openPaths: () => open, sessions, error: (...a) => errors.push(a) });
    return { fsx, sessions, saver, asked, errors };
  };
  const tpath = `${M}/tabellen/kunden.tabelle.json`;
  const renamed = text => { const r = JSON.parse(text); r.columns[1].key = "zustand"; return write.canon("tabelle", r); };
  {
    const c = setup(choices => choices[0].id);
    c.sessions.sync(tpath, ["name", "status"]);
    c.sessions.renamed(tpath, 1, "zustand");
    const result = await c.saver.prepare(tpath, renamed(table));
    ok(result.ok && c.asked.length === 1 && c.asked[0].choices[0].label === "Speichern und anpassen", "prepare: asked once");
    ok(c.fsx.text(`${M}/daten/kunden.daten.json`).includes("zustand") && c.fsx.text(`${M}/abfragen/q.abfrage.json`).includes("zustand"), "prepare: the other files are written");
    result.done();
    ok(!c.sessions.has(tpath), "prepare: done ends the session");
  }
  {
    const c = setup(choices => choices[choices.length - 1].id);
    c.sessions.sync(tpath, ["name", "status"]);
    c.sessions.renamed(tpath, 1, "zustand");
    const result = await c.saver.prepare(tpath, renamed(table));
    ok(!result.ok && c.fsx.text(`${M}/daten/kunden.daten.json`).includes("status"), "prepare: Cancel writes nothing");
  }
  {
    const c = setup(() => "save");
    c.sessions.sync(tpath, ["name", "status"]);
    c.sessions.renamed(tpath, 1, "zustand");
    const result = await c.saver.prepare(tpath, renamed(table));
    await result.undo();
    ok(c.fsx.text(`${M}/daten/kunden.daten.json`).includes("status") && !c.fsx.text(`${M}/abfragen/q.abfrage.json`).includes("zustand"), "prepare: undo puts the files back");
  }
  {
    const c = setup(() => "ok", [`${M}/abfragen/q.abfrage.json`]);
    c.sessions.sync(tpath, ["name", "status"]);
    c.sessions.renamed(tpath, 1, "zustand");
    const result = await c.saver.prepare(tpath, renamed(table));
    ok(!result.ok && c.asked.length === 1 && c.asked[0].message.includes("q.abfrage.json") && c.fsx.text(`${M}/daten/kunden.daten.json`).includes("status"), "prepare: a file that is open in a tab stops the save");
  }
  {
    const c = setup(() => "save");
    const result = await c.saver.prepare(tpath, write.canon("tabelle", { api: 1, columns: [{ key: "name", type: "text" }, { key: "zustand", type: "text" }] }));
    ok(result.ok && c.asked.length === 1 && c.asked[0].message.includes("Abfrage „q“: status") && !c.asked[0].message.includes("heißt jetzt") && c.fsx.text(`${M}/daten/kunden.daten.json`).includes("status"), "prepare: a column that is gone and a new one (a source edit) is no rename: only the notice");
  }
  {
    const c = setup(() => "save");
    c.sessions.sync(tpath, ["name", "status"]);
    const removedOnly = await c.saver.prepare(tpath, write.canon("tabelle", { api: 1, columns: [{ key: "name", type: "text" }] }));
    ok(removedOnly.ok && c.asked.length === 1 && c.asked[0].message.includes("Abfrage „q“: status"), "prepare: a removed column named by a query is told");
  }
  {
    const c = setup(() => "ok");
    ok((await c.saver.prepare(`${M}/abfragen/q.abfrage.json`, "{}")).ok && c.asked.length === 0, "prepare: other files pass");
    ok((await c.saver.prepare(tpath, "{ nope")).ok && c.asked.length === 0, "prepare: a table with an error is saved as it is");
    ok((await c.saver.prepare(`${M}/tabellen/neu.tabelle.json`, table)).ok && c.asked.length === 0, "prepare: a new table file");
  }
  // the texts
  for (const file of ["columnctl.js", "columnpanel.js", "columnsave.js", "columnlist.js"]) {
    const source = readFileSync(path.join(js, "daten", file), "utf8");
    for (const m of source.matchAll(/\btext\("([A-Za-z0-9_]+)"/g)) if (!m[1].endsWith("_")) ok(m[1] in texts.de && m[1] in texts.en, `text ${m[1]} is used by ${file}`);
  }
  for (const type of ["text", "longtext", "number", "date", "bool", "choice", "list"]) ok(`colType_${type}` in texts.de && `colType_${type}` in texts.en, `a text for the type ${type}`);
  for (const code of ["spalte-ungueltig", "spalte-reserviert", "spalten-doppelt", "auswahl-fehlt", "auswahl-doppelt", "min-max", "wert-lang"]) {
    const key = "colErr_" + code.replace(/-/g, "_");
    ok(key in texts.de && key in texts.en, `the error ${code} has a text`);
  }
  for (const key of Object.keys(texts.de).filter(key => key.startsWith("col"))) ok(key in texts.en, `col text ${key} exists in English`);
  for (const key of Object.keys(texts.en).filter(key => key.startsWith("col"))) ok(key in texts.de, `col text ${key} exists in German`);
  for (const key of Object.keys(texts.de).filter(key => key.startsWith("col"))) {
    const holes = s => [...s.matchAll(/\{(\d)\}/g)].map(m => m[1]).sort().join();
    eq(holes(texts.de[key]), holes(texts.en[key]), `col text ${key}: the same {n} in both languages`);
  }
}

// A file inside .monacoframe has no address on the web server (it does not show folders that start with a dot)
ok(manage.inDataFolder("C:\\p\\.monacoframe\\tabellen\\a.tabelle.json") && manage.inDataFolder("/p/.monacoframe/abfragen/a.abfrage.json"), "inDataFolder: paths of the data feature");
ok(!manage.inDataFolder("/p/src/a.js") && !manage.inDataFolder("/p/.monacoframe") && !manage.inDataFolder("/p/x.monacoframe/a.json") && !manage.inDataFolder(""), "inDataFolder: other paths");

// ---------- Packages (paket.js) ----------

const paket = await load("daten/paket.js");
{
  // What can be exported
  const fs = projectFs();
  const { groups, loose } = await paket.exportGroups(fs.io, proj);
  eq(groups.map(g => g.table), ["aufgaben", "kunden"], "export: a group for each table");
  const kunden = groups.find(g => g.table === "kunden");
  eq(kunden.files.map(f => f.kind + ":" + f.name), ["tabelle:kunden", "daten:kunden", "abfrage:alle", "formular:kunden"], "export: table, data and what names it");
  ok(kunden.queries === 1 && kunden.forms === 1 && kunden.templates === 0 && kunden.hasTable && kunden.hasData, "export: counts");
  const aufgaben = groups.find(g => g.table === "aufgaben");
  eq(aufgaben.files.map(f => f.kind + ":" + f.name), ["tabelle:aufgaben", "abfrage:andere"], "export: a query of another table goes with that table");
  eq(loose.files.map(f => f.kind + ":" + f.name), ["abfrage:kaputt"], "export: a file that names no table is loose");
  eq(paket.exportPaths(groups, new Set(["t:kunden"]), true), [`${M}/tabellen/kunden.tabelle.json`, `${M}/daten/kunden.daten.json`, `${M}/abfragen/alle.abfrage.json`, `${M}/formulare/kunden.formular.json`], "export: paths with data");
  eq(paket.exportPaths(groups, new Set(["t:kunden", "t:aufgaben"]), false).filter(p => p.includes("/daten/")), [], "export: no data without withData");
  eq(paket.exportPaths([...groups, loose], new Set(["loose"]), true), [`${M}/abfragen/kaputt.abfrage.json`], "export: the loose files");
  eq(paket.exportPaths(groups, new Set(), true), [], "export: nothing chosen");
  const empty = await paket.exportGroups(makeFs().io, proj);
  ok(empty.groups.length === 0 && empty.loose === null, "export: an empty project");
  eq(paket.cleanTitle("  a \n b\t c  "), "a b c", "title: lines and blanks");
  eq(paket.cleanTitle("x".repeat(300)).length, 100, "title: at most 100");
}
{
  const m = text => paket.readManifest(text);
  eq(m('{"api": 1, "title": " Kunden ", "withData": true}'), { ok: true, title: "Kunden", withData: true }, "manifest");
  eq(m('\ufeff{"api": 1}'), { ok: true, title: "", withData: false }, "manifest: BOM, no title");
  eq(m('{"api": 1, "title": 5, "withData": "yes"}'), { ok: true, title: "", withData: false }, "manifest: wrong types are not used");
  for (const [text, code] of [["{", "paket-json-ungueltig"], ["[]", "paket-json-ungueltig"], ["null", "paket-json-ungueltig"], ["{}", "paket-api-fehlt"], ['{"api": "1"}', "paket-api-ungueltig"], ['{"api": 0}', "paket-api-ungueltig"], ['{"api": 1.5}', "paket-api-ungueltig"], ['{"api": 2}', "paket-api-neuer"]]) eq(m(text).code, code, "manifest: " + text);
  const p = paket.problemOf;
  eq(p("tabelle", "kunden", tableText), "", "problem: a good table");
  eq(p("tabelle", "kunden", write.canon("tabelle", { api: 1, columns: [{ key: "x", type: "nope" }] })), "datei", "problem: a table with errors of its own");
  eq(p("abfrage", "alle", queryText), "", "problem: a good query");
  eq(p("abfrage", "alle", '{"api": 1}'), "datei", "problem: a query without a table");
  eq(p("daten", "kunden", dataText), "", "problem: data");
  eq(p("formular", "k", "{"), "json-ungueltig", "problem: no JSON");
  eq(p("formular", "k", "[1]"), "json-ungueltig", "problem: not an object");
  eq(p("formular", "k", "{}"), "api-fehlt", "problem: no api");
  eq(p("formular", "k", '{"api": 2}'), "api-neuer", "problem: newer");
  eq(p("vorlage", "k", '{"api": "x"}'), "api-ungueltig", "problem: bad api");
}

// A package in memory: files = { rel: text }; the listing as Go gives it.
const packageOf = (files, manifest = '{"api": 1, "title": "T", "withData": true}') => {
  const listing = { manifest, entries: Object.entries(files).map(([rel, text]) => ({ rel, size: text.length })).sort((a, b) => (a.rel < b.rel ? -1 : 1)), ignored: 0 };
  const reads = [];
  const source = { reads, async read(rel) {
    reads.push(rel);
    return rel in files ? { text: files[rel].replace(/^\ufeff/, ""), bom: files[rel].startsWith("\ufeff") } : { err: "missing", name: rel };
  } };
  return { listing, source };
};
const otherTable = write.canon("tabelle", { api: 1, columns: [{ key: "titel", type: "text" }] });
const otherData = write.canon("daten", { api: 1, nextId: 2, rows: [{ id: 1, titel: "T" }] }, [{ key: "titel" }]);
const newQuery = write.canon("abfrage", { api: 1, table: "projekte", sort: [{ field: "titel", dir: "asc" }] });
{
  const fs = projectFs();
  const { listing, source } = packageOf({
    "tabellen/kunden.tabelle.json": tableText, "daten/kunden.daten.json": dataText,                  // the same as in the project
    "tabellen/projekte.tabelle.json": otherTable, "daten/projekte.daten.json": otherData, "abfragen/projekte-alle.abfrage.json": newQuery,
    "abfragen/alle.abfrage.json": queryText,                                                          // the same
    "abfragen/andere.abfrage.json": write.canon("abfrage", { api: 1, table: "aufgaben", limit: 3 }), // another text than in the project
    "abfragen/waise.abfrage.json": write.canon("abfrage", { api: 1, table: "gibtsnirgends" }),        // names a table that is nowhere
    "abfragen/kaputt-neu.abfrage.json": "{ nope", "formulare/projekte.formular.json": '{"api": 2, "table": "projekte"}',
    "daten/lose.daten.json": otherData,
  });
  const pkg = await paket.readPackage(listing, source);
  ok(pkg.ok && pkg.title === "T" && pkg.withData === true && pkg.files.length === 11, "package read");
  ok(!source.reads.some(rel => rel.startsWith("daten/")), "the data files are not read for the listing");
  eq(pkg.files.find(f => f.rel === "abfragen/kaputt-neu.abfrage.json").problem, "json-ungueltig", "a broken file is marked");
  eq(pkg.files.find(f => f.rel === "formulare/projekte.formular.json").problem, "api-neuer", "a newer file is marked");
  eq((await paket.readPackage({ ...listing, manifest: "{}" }, source)).code, "paket-api-fehlt", "a package without api");
  const found = await manage.scan(fs.io, proj);
  const items = await paket.buildPlan(fs.io, proj, pkg, source, found);
  const by = id => items.find(item => item.id === id);
  eq(by("t:kunden").status, "same", "plan: the same table and data");
  eq(by("t:kunden").actions, ["skip"], "plan: same: only skip");
  eq(by("t:projekte").status + "/" + by("t:projekte").action, "new/import", "plan: a new table is imported at first");
  ok(by("t:projekte").hasData, "plan: it has data");
  eq(by("t:lose").status, "new", "plan: data without table (not in the project)");
  eq(by("t:lose").warnings.map(w => w.code), ["daten-ohne-tabelle"], "plan: a warning for it");
  eq(by("f:abfrage:alle").status, "same", "plan: the same query");
  eq(by("f:abfrage:andere").status + "/" + by("f:abfrage:andere").action, "conflict/skip", "plan: a query that is there with another text is skipped at first");
  eq(by("f:abfrage:andere").actions, ["skip", "replace", "rename"], "plan: and may be replaced or renamed");
  eq(by("f:abfrage:waise").warnings, [{ code: "tabelle-fehlt", arg: "gibtsnirgends" }], "plan: a query for a table that is nowhere gets a warning");
  eq(by("f:abfrage:projekte-alle").warnings, [], "plan: a query for a table of the package has none");
  eq(by("f:abfrage:kaputt-neu").problem + "/" + by("f:abfrage:kaputt-neu").action, "json-ungueltig/skip", "plan: a broken query cannot be imported");
  eq(by("f:formular:projekte").actions, ["skip"], "plan: a newer file cannot be imported");
  ok(source.reads.includes("daten/kunden.daten.json"), "the data file was read to compare it");
  ok(!source.reads.includes("daten/projekte.daten.json"), "but not a data file that is new");
  // A table that is there with other data: a conflict, even if the table is the same.
  const changed = projectFs();
  changed.files.set(`${M}/daten/kunden.daten.json`, { text: dataText.replace('"A"', '"Z"'), bom: false });
  const again = await paket.buildPlan(changed.io, proj, pkg, source, await manage.scan(changed.io, proj));
  eq(again.find(item => item.id === "t:kunden").status, "conflict", "plan: other data are a conflict");
  // Choices
  const fsx = await manage.scan(fs.io, proj);
  const choose = (id, action, newName = "") => { const item = by(id); item.action = action; item.newName = newName; };
  choose("t:projekte", "import");
  eq(paket.checkChoices(items, fsx).ok, true, "choices: fine at first");
  choose("f:abfrage:andere", "rename", "andere");
  eq(paket.checkChoices(items, fsx).errors, { "f:abfrage:andere": "name-gleich" }, "choices: the same name");
  choose("f:abfrage:andere", "rename", "Andere 2");
  eq(paket.checkChoices(items, fsx).errors, { "f:abfrage:andere": "name-ungueltig" }, "choices: a bad name");
  choose("f:abfrage:andere", "rename", "alle");
  eq(paket.checkChoices(items, fsx).errors, { "f:abfrage:andere": "name-vergeben" }, "choices: a name that the project has");
  choose("f:abfrage:andere", "rename", "projekte-alle");
  eq(paket.checkChoices(items, fsx).errors, { "f:abfrage:andere": "name-vergeben" }, "choices: a name that another item brings");
  choose("f:abfrage:andere", "rename", "andere-2");
  eq(paket.checkChoices(items, fsx).ok, true, "choices: a good new name");
  choose("f:abfrage:waise", "import"); choose("f:abfrage:waise", "rename", "andere-2");
  ok(!paket.checkChoices(items, fsx).ok, "choices: two renames to one name");
  choose("f:abfrage:waise", "skip");
}
{
  // The import itself
  const entries = {
    "tabellen/projekte.tabelle.json": otherTable, "daten/projekte.daten.json": "\ufeff" + otherData, "abfragen/projekte-alle.abfrage.json": newQuery,
    "formulare/projekte.formular.json": write.canon("formular", { api: 1, table: "projekte" }), "abfragen/kaputt-neu.abfrage.json": "{ nope",
  };
  const run = async (fs, pkgFiles, choose, open = []) => {
    const { listing, source } = packageOf(pkgFiles);
    const pkg = await paket.readPackage(listing, source);
    const found = await manage.scan(fs.io, proj);
    const items = await paket.buildPlan(fs.io, proj, pkg, source, found);
    choose(id => items.find(item => item.id === id));
    const checked = paket.checkChoices(items, found);
    ok(checked.ok, "the choices are fine: " + JSON.stringify(checked.errors));
    return paket.runImport(fs.io, proj, pkg, source, items, open);
  };
  // into an empty project: all that can be imported
  const fresh = makeFs();
  const done = await run(fresh, entries, () => {});
  eq(done.imported.sort(), [`${M}/abfragen/projekte-alle.abfrage.json`, `${M}/daten/projekte.daten.json`, `${M}/formulare/projekte.formular.json`, `${M}/tabellen/projekte.tabelle.json`].sort(), "import into an empty project");
  ok(done.failed.length === 0 && done.skipped === 1, "the broken one is skipped: " + JSON.stringify(done));
  eq(fresh.text(`${M}/tabellen/projekte.tabelle.json`), otherTable, "the text is as in the package");
  ok(fresh.files.get(`${M}/daten/projekte.daten.json`).bom === true && fresh.text(`${M}/daten/projekte.daten.json`) === otherData, "BOM and text of the data are kept");
  ok(fresh.dirs.has(`${M}/abfragen`), "the folders are made");
  // a rename of a table: the queries and forms of the package follow
  const have = projectFs();
  have.files.set(`${M}/tabellen/projekte.tabelle.json`, { text: tableText, bom: false });
  const renamed = await run(have, entries, get => { get("t:projekte").action = "rename"; get("t:projekte").newName = "vorhaben"; });
  ok(renamed.failed.length === 0, "rename: " + JSON.stringify(renamed));
  ok(have.text(`${M}/tabellen/vorhaben.tabelle.json`) === otherTable && have.text(`${M}/daten/vorhaben.daten.json`) !== undefined, "rename: table and data have the new name");
  eq(JSON.parse(have.text(`${M}/abfragen/projekte-alle.abfrage.json`)).table, "vorhaben", "rename: the query of the package follows");
  eq(JSON.parse(have.text(`${M}/formulare/projekte.formular.json`)).table, "vorhaben", "rename: and the form");
  eq(have.text(`${M}/tabellen/projekte.tabelle.json`), tableText, "rename: the table of the project is as it was");
  // a skipped table: its queries come and name the table of the project
  const skipped = projectFs();
  skipped.files.set(`${M}/tabellen/projekte.tabelle.json`, { text: tableText, bom: false });
  await run(skipped, entries, get => { get("t:projekte").action = "skip"; });
  eq(JSON.parse(skipped.text(`${M}/abfragen/projekte-alle.abfrage.json`)).table, "projekte", "skip: the queries stay as they are");
  eq(skipped.text(`${M}/tabellen/projekte.tabelle.json`), tableText, "skip: nothing of the table");
  // replace: the old goes to the trash
  const rep = projectFs();
  rep.files.set(`${M}/tabellen/projekte.tabelle.json`, { text: tableText, bom: false });
  rep.files.set(`${M}/daten/projekte.daten.json`, { text: dataText, bom: false });
  const replaced = await run(rep, entries, get => { get("t:projekte").action = "replace"; });
  ok(replaced.replaced === 1 && replaced.failed.length === 0, "replace: " + JSON.stringify(replaced));
  eq(rep.trashed.sort(), [`${M}/daten/projekte.daten.json`, `${M}/tabellen/projekte.tabelle.json`], "replace: the old files are in the trash");
  eq(rep.text(`${M}/tabellen/projekte.tabelle.json`), otherTable, "replace: the new text");
  // replace of a file that is open in a tab: refused, nothing is touched
  const busy = projectFs();
  busy.files.set(`${M}/abfragen/projekte-alle.abfrage.json`, { text: queryText, bom: false });
  const refused = await run(busy, entries, get => { get("f:abfrage:projekte-alle").action = "replace"; }, [`${M}/abfragen/projekte-alle.abfrage.json`]);
  ok(refused.failed.length === 1 && refused.failed[0].code === "tab-offen" && busy.trashed.length === 0 && busy.text(`${M}/abfragen/projekte-alle.abfrage.json`) === queryText, "replace: an open file stops that item: " + JSON.stringify(refused.failed));
  // a write error in the second file: the first goes again
  const bad = makeFs();
  bad.failing = { op: "save", match: p => p.endsWith("projekte.daten.json") };
  const failed = await run(bad, entries, () => {});
  ok(failed.failed.length === 1 && failed.failed[0].id === "t:projekte" && failed.failed[0].code === "io", "a write error: " + JSON.stringify(failed.failed));
  ok(bad.text(`${M}/tabellen/projekte.tabelle.json`) === undefined && bad.text(`${M}/daten/projekte.daten.json`) === undefined, "and nothing of that table stays");
  ok(bad.text(`${M}/abfragen/projekte-alle.abfrage.json`) !== undefined, "while the other items are imported");
  // a trash that does not work: that item is not replaced
  const stuck = projectFs();
  stuck.noTrash = true;
  const noTrash = await run(stuck, entries, get => { get("f:abfrage:projekte-alle").action = "skip"; });
  ok(noTrash.failed.length === 0, "nothing to replace, nothing to trash");
  const stuck2 = projectFs();
  stuck2.files.set(`${M}/abfragen/projekte-alle.abfrage.json`, { text: queryText, bom: false });
  stuck2.noTrash = true;
  const cannot = await run(stuck2, entries, get => { get("f:abfrage:projekte-alle").action = "replace"; });
  ok(cannot.failed.length === 1 && cannot.failed[0].err === "noTrash" && stuck2.text(`${M}/abfragen/projekte-alle.abfrage.json`) === queryText, "no trash: the old file stays: " + JSON.stringify(cannot.failed));
  // a data file that is damaged is found when it is read for the import
  const damaged = makeFs();
  const failedData = await run(damaged, { ...entries, "daten/projekte.daten.json": "{ nope" }, () => {});
  ok(failedData.failed.length === 1 && failedData.failed[0].code === "datei" && failedData.failed[0].detail === "daten/projekte.daten.json", "damaged data: " + JSON.stringify(failedData.failed));
  ok(damaged.text(`${M}/tabellen/projekte.tabelle.json`) === undefined, "damaged data: nothing of that table is written");
}

{
  const source = readFileSync(path.join(js, "daten", "manageui.js"), "utf8");
  for (const m of source.matchAll(/\bt\("([A-Za-z0-9_]+)"/g)) if (!m[1].endsWith("_")) ok(m[1] in texts.de && m[1] in texts.en, `text ${m[1]} is used by manageui.js`);
  for (const code of ["name-ungueltig", "name-vergeben", "daten-vorhanden", "tabelle-fehlt", "tab-offen", "schreibgeschuetzt"]) {
    const key = "dmErr_" + code.replace(/-/g, "_");
    ok(key in texts.de && key in texts.en, `the answer ${code} has a text`);
  }
  for (const key of Object.keys(texts.de).filter(key => key.startsWith("dm"))) ok(key in texts.en, `dm text ${key} exists in English`);
  for (const key of Object.keys(texts.en).filter(key => key.startsWith("dm"))) ok(key in texts.de, `dm text ${key} exists in German`);
  ok(!/\{\d\}/.test(texts.de.dmErr_name_ungueltig + texts.en.dmErr_name_ungueltig), "the name rule needs no argument");
}

{
  const source = readFileSync(path.join(js, "daten", "paketui.js"), "utf8");
  for (const m of source.matchAll(/\bt\("([A-Za-z0-9_]+)"/g)) if (!m[1].endsWith("_")) ok(m[1] in texts.de && m[1] in texts.en, `text ${m[1]} is used by paketui.js`);
  // texts that are put together: pkKind_<kind>, pkStatus_<status>, pkAct_<action>, pkProb_<code>, pkWarn_<code>, pkErr_<code>
  for (const key of ["pkCopyTitle", "pkCopyText", "pkImportText", "pkMenuFromProject", "pkKind_abfrage", "pkKind_formular", "pkKind_vorlage", "pkStatus_new", "pkStatus_conflict", "pkStatus_same", "pkAct_import", "pkAct_skip", "pkAct_replace", "pkAct_rename",
    ...["json_ungueltig", "api_fehlt", "api_ungueltig", "api_neuer", "datei", "lesen"].map(c => "pkProb_" + c),
    ...["daten_ohne_tabelle", "tabelle_fehlt"].map(c => "pkWarn_" + c),
    ...["name_ungueltig", "name_vergeben", "name_gleich", "paket_json_ungueltig", "paket_api_fehlt", "paket_api_ungueltig", "paket_api_neuer"].map(c => "pkErr_" + c)])
    ok(key in texts.de && key in texts.en, `text ${key} exists`);
  for (const code of ["tab-offen", "name-vergeben"]) ok(("pkFail_" + code.replace(/-/g, "_")) in texts.de && ("pkFail_" + code.replace(/-/g, "_")) in texts.en, `a failed import item says ${code}`);
  // every problem and every code of paket.js has a text
  const code = readFileSync(path.join(js, "daten", "paket.js"), "utf8");
  for (const m of code.matchAll(/"(paket-[a-z-]+|name-gleich|name-ungueltig|name-vergeben|daten-ohne-tabelle|tabelle-fehlt)"/g)) {
    const c = m[1].replace(/-/g, "_");
    const known = ["pkErr_" + c, "pkWarn_" + c];
    ok(known.some(key => key in texts.de && key in texts.en), `paket.js code ${m[1]} has a text`);
  }
  for (const key of Object.keys(texts.de).filter(key => key.startsWith("pk"))) ok(key in texts.en, `pk text ${key} exists in English`);
  for (const key of Object.keys(texts.en).filter(key => key.startsWith("pk"))) ok(key in texts.de, `pk text ${key} exists in German`);
}

console.log(`daten: ${checks} checks passed`);
