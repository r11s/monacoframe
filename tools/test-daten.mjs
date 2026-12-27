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

console.log(`daten: ${checks} checks passed`);
