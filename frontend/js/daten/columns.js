// daten/columns.js: the columns of a table (daten/FORMAT.md, "Tabelle"): changing them in the text of the table file,
// and what that means for the other files of the project (data, queries, forms, templates). The window for it is
// columnpanel.js / columnctl.js; no window here, no files: texts come in, texts go out, files are reached through io
// (as in manage.js), so that node can test all of it (tools/test-daten.mjs).
//
// What a change does (the person asked for it in M6):
//  - A new name for the key of a column is carried to the records and to every query, form and template of the
//    table that names the column. It is done when the table is saved (planChanges, applyChanges), after a question.
//  - A column that is removed leaves its values in the records (unknown keys stay, FORMAT.md); the files that
//    still name the column are listed so that the person knows.
//  - A new type changes no value: a value that does not fit is marked with a warning, as always.
// Only a rename made here is a rename. Edited in the source, a key that is gone and a key that is new are two things.

import { TYPES, loadTable, validKey } from "./model.js";
import { readFields } from "./form.js";
import { canon } from "./write.js";
import { LINKED, filePath, scan } from "./manage.js";

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const stripBom = text => (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
const chars = text => [...text].length;
export const LIMIT_CHOICES = 100;

// ---------- The text of the table ----------

// The table of a text: { ok: true, object, columns, title } (object: the whole JSON, with what the program does not
// know) or { ok: false, errors, readonly } (as loadTable).
export function parseTable(text) {
  const loaded = loadTable(text);
  if (!loaded.ok) return loaded;
  const object = JSON.parse(stripBom(text));
  return { ok: true, object, columns: object.columns, title: loaded.title };
}

// The text of an edited table object, checked as a file is (it must load again).
function written(object) {
  const text = canon("tabelle", object);
  const check = loadTable(text);
  if (!check.ok) return { ok: false, code: check.errors[0] };
  return { ok: true, text };
}

// ---------- A column from the fields of the panel ----------

// The fields of the panel for a column: texts (and true / false for the boxes).
export function fieldsOf(column) {
  const text = value => (typeof value === "string" ? value : value === undefined || value === null ? "" : String(value));
  const base = Array.isArray(column.default) ? column.default.join("\n") : column.default;
  return {
    key: column.key, label: text(column.label), type: column.type, required: column.required === true,
    default: column.type === "bool" ? column.default === true : text(base),
    choices: Array.isArray(column.choices) ? column.choices.join("\n") : "",
    min: text(column.min), max: text(column.max), integer: column.integer === true, hint: text(column.hint),
  };
}

const number = text => {
  const s = String(text).trim();
  if (s === "") return { empty: true };
  const t = s.includes(".") ? s : s.replace(",", ".");
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t) || !Number.isFinite(Number(t))) return { error: "wert-zahl" };
  return { value: Number(t) };
};

// buildColumn(fields, base, others): the column for the fields, made from the old one (base: what the program does not know
// stays) → { column, errors: { field: code } }. others: the keys of the other columns. The codes: spalte-ungueltig,
// spalte-reserviert, spalten-doppelt (key), auswahl-fehlt, auswahl-doppelt (choices), wert-zahl, min-max (min, max), and for the
// default the codes of a wrong value (model.js: checkValue, form.js).
export function buildColumn(fields, base, others) {
  const errors = {};
  const key = String(fields.key).trim();
  if (!validKey(key)) errors.key = "spalte-ungueltig";
  else if (key === "id") errors.key = "spalte-reserviert";
  else if (others.includes(key)) errors.key = "spalten-doppelt";
  const type = TYPES.includes(fields.type) ? fields.type : "text";
  const column = { ...base, key, type };
  const set = (name, value) => { if (value === undefined || value === "") delete column[name]; else column[name] = value; };
  const label = String(fields.label).replace(/\s+/g, " ").trim();
  if (chars(label) > 200) errors.label = "wert-lang";
  set("label", label);
  if (fields.required === true && type !== "bool") column.required = true; else delete column.required;
  // choices
  if (type === "choice") {
    const items = String(fields.choices).replace(/\r\n?/g, "\n").split("\n").map(item => item.trim()).filter(item => item !== "");
    if (items.length === 0 || items.length > LIMIT_CHOICES) errors.choices = "auswahl-fehlt";
    else if (new Set(items).size !== items.length) errors.choices = "auswahl-doppelt";
    column.choices = items;
  } else delete column.choices;
  // number: min, max, integer
  if (type === "number") {
    const low = number(fields.min), high = number(fields.max);
    if (low.error) errors.min = low.error;
    if (high.error) errors.max = high.error;
    set("min", low.value);
    set("max", high.value);
    if (!errors.min && !errors.max && low.value !== undefined && high.value !== undefined && low.value > high.value) errors.max = "min-max";
    if (fields.integer === true) column.integer = true; else delete column.integer;
  } else {
    delete column.min;
    delete column.max;
    delete column.integer;
  }
  set("hint", String(fields.hint).replace(/\s+/g, " ").trim());
  // the default value, checked like a value in a record (so the new record starts with a good value)
  delete column.default;
  if (type === "bool") {
    if (fields.default === true) column.default = true;
    else if (base && base.default === false) column.default = false; // as the file had it
  } else {
    const text = String(fields.default ?? "");
    if (type === "date" && text.trim() === "{heute}") column.default = "{heute}";
    else if (text.trim() !== "") {
      const probe = { ...column, key: "x", required: false };
      const read = readFields([probe], { x: text });
      if (read.errors.x) errors.default = read.errors.x;
      else if (read.values.x !== undefined) column.default = read.values.x;
    }
  }
  return { column, errors };
}

// ---------- Changing the text ----------

// The ops give { ok: true, text, index } (index: the column that the person works on now) or { ok: false, code }.
function edit(text, change) {
  const table = parseTable(text);
  if (!table.ok) return { ok: false, code: table.errors[0] };
  const object = { ...table.object, columns: table.columns.map(column => ({ ...column })) };
  const index = change(object.columns, object);
  if (typeof index === "string") return { ok: false, code: index };
  const result = written(object);
  return result.ok ? { ...result, index } : result;
}

export const setColumn = (text, index, column) => edit(text, columns => {
  if (!columns[index]) return "spalte-ungueltig";
  columns[index] = column;
  return index;
});

// A new column at the end, with a key that is free ("spalte", "spalte2", ...), the type text.
export function addColumn(text) {
  return edit(text, columns => {
    if (columns.length >= 100) return "zu-viele-spalten";
    const keys = new Set(columns.map(column => column.key));
    let key = "spalte";
    for (let n = 2; keys.has(key); n++) key = "spalte" + n;
    columns.push({ key, label: "", type: "text" });
    return columns.length - 1;
  });
}

// Removes a column (the last one cannot go: a table has at least one).
export const removeColumn = (text, index) => edit(text, columns => {
  if (!columns[index]) return "spalte-ungueltig";
  if (columns.length === 1) return "letzte-spalte";
  columns.splice(index, 1);
  return Math.min(index, columns.length - 1);
});

// Moves a column by delta places (-1: up).
export const moveColumn = (text, index, delta) => edit(text, columns => {
  const to = index + delta;
  if (!columns[index] || to < 0 || to >= columns.length) return "spalte-ungueltig";
  [columns[index], columns[to]] = [columns[to], columns[index]];
  return to;
});

export const setTitle = (text, title) => edit(text, (columns, object) => {
  const clean = String(title).replace(/\s+/g, " ").trim();
  if (chars(clean) > 200) return "wert-lang";
  if (clean === "") delete object.title; else object.title = clean;
  return -1;
});

// ---------- Which column is which (renames) ----------

// What the view remembers about the columns of a table file as long as it is open: for each column its key as the
// file on the disk had it (orig; null for a column made here) and its key now. Entries are in the order of the columns.
export function createSessions() {
  const sessions = new Map(); // path → [{ orig, key }]
  return {
    // The columns of the text now (their keys, in order): the entries follow them. An entry stays with its key; a key that is
    // not known is a new column (orig null), an entry whose key is gone is dropped.
    sync(path, keys) {
      const old = sessions.get(path);
      const next = old ? keys.map(key => old.find(entry => entry.key === key) || { orig: null, key }) : keys.map(key => ({ orig: key, key }));
      sessions.set(path, next);
      return next;
    },
    // The same columns in another order or with one more / less (a change made here): the entries move with them.
    // keys: the keys of the columns after the change; from: the index of the entry that moved or is removed (or -1).
    renamed(path, index, key) {
      const entries = sessions.get(path);
      if (entries && entries[index]) entries[index] = { ...entries[index], key };
    },
    moved(path, index, to) {
      const entries = sessions.get(path);
      if (entries && entries[index] && entries[to]) [entries[index], entries[to]] = [entries[to], entries[index]];
    },
    removed(path, index) {
      const entries = sessions.get(path);
      if (entries) entries.splice(index, 1);
    },
    added(path, key) {
      const entries = sessions.get(path);
      if (entries) entries.push({ orig: null, key });
    },
    // The renames to carry out when the table is saved: [{ from, to }]; diskKeys: the keys of the file on the disk.
    // A rename counts only if the file on the disk has that column.
    list(path, diskKeys) {
      const entries = sessions.get(path) || [];
      return entries.filter(entry => entry.orig !== null && entry.orig !== entry.key && diskKeys.includes(entry.orig)).map(entry => ({ from: entry.orig, to: entry.key }));
    },
    // Saved: the file on the disk is the text now.
    saved(path) { sessions.delete(path); },
    forget(path) { sessions.delete(path); },
    has: path => sessions.has(path),
  };
}

// ---------- What names a column ----------

// The keys of columns that a file of a table names: for each kind of file (the object of the file).
export function referencesOf(kind, object) {
  const keys = new Set();
  const add = value => { if (typeof value === "string") keys.add(value); };
  if (kind === "abfrage") {
    if (Array.isArray(object.columns)) object.columns.forEach(add);
    const filter = isObject(object.filter) ? object.filter : {};
    for (const group of ["all", "any"]) if (Array.isArray(filter[group])) for (const item of filter[group]) if (isObject(item)) add(item.field);
    add(object.groupBy);
    if (Array.isArray(object.sort)) for (const item of object.sort) if (isObject(item) && !(object.groupBy !== undefined && item.field === "count")) add(item.field);
    keys.delete("id");
  } else if (kind === "formular") {
    if (Array.isArray(object.groups)) for (const group of object.groups) if (isObject(group) && Array.isArray(group.fields)) group.fields.forEach(add);
    if (Array.isArray(object.readonly)) object.readonly.forEach(add);
  } else if (kind === "vorlage") {
    if (isObject(object.values)) for (const key of Object.keys(object.values)) keys.add(key);
  }
  return keys;
}

// The same object with the keys of the columns named by `map` ({ old: new }) changed. The object is copied.
export function renameIn(kind, object, map) {
  const to = key => (typeof key === "string" && Object.prototype.hasOwnProperty.call(map, key) ? map[key] : key);
  const copy = JSON.parse(JSON.stringify(object));
  if (kind === "abfrage") {
    if (Array.isArray(copy.columns)) copy.columns = copy.columns.map(to);
    const filter = isObject(copy.filter) ? copy.filter : {};
    for (const group of ["all", "any"]) if (Array.isArray(filter[group])) for (const item of filter[group]) if (isObject(item) && item.field !== "id") item.field = to(item.field);
    if (copy.groupBy !== undefined) copy.groupBy = to(copy.groupBy);
    if (Array.isArray(copy.sort)) for (const item of copy.sort) if (isObject(item) && item.field !== "id" && !(copy.groupBy !== undefined && item.field === "count")) item.field = to(item.field);
  } else if (kind === "formular") {
    if (Array.isArray(copy.groups)) for (const group of copy.groups) if (isObject(group) && Array.isArray(group.fields)) group.fields = group.fields.map(to);
    if (Array.isArray(copy.readonly)) copy.readonly = copy.readonly.map(to);
  } else if (kind === "vorlage" && isObject(copy.values)) {
    const values = {};
    for (const [key, value] of Object.entries(copy.values)) values[to(key)] = value;
    copy.values = values;
  }
  return copy;
}

// The records with the keys changed: { rows (changed count), object } or { conflict: id of a record that has the new key already }.
export function renameInData(object, map) {
  const copy = JSON.parse(JSON.stringify(object));
  if (!Array.isArray(copy.rows)) return { object: copy, changed: 0 };
  let changed = 0;
  for (const row of copy.rows) {
    if (!isObject(row)) continue;
    const touched = Object.keys(row).filter(key => Object.prototype.hasOwnProperty.call(map, key) && map[key] !== key);
    if (!touched.length) continue;
    // A new key that the record has already (and that is not itself renamed away) would be overwritten.
    for (const key of touched) if (Object.prototype.hasOwnProperty.call(row, map[key]) && !touched.includes(map[key])) return { conflict: row.id, key: map[key] };
    const entries = Object.entries(row).map(([key, value]) => [touched.includes(key) ? map[key] : key, value]);
    for (const key of Object.keys(row)) delete row[key];
    for (const [key, value] of entries) row[key] = value;
    changed++;
  }
  return { object: copy, changed };
}

// ---------- The plan and the work ----------

// planChanges(io, project, table, renames, removed, newColumns, openPaths): what saving the table needs.
//   table: the name of the table; renames: [{ from, to }]; removed: the keys of the columns that are gone (not renamed);
//   newColumns: the columns after the change (the order of the keys in a record); openPaths: the paths that are open in tabs.
// → { files: [{ kind, name, path, text, old: { text, bom, stamp }, count }], blockers: [{ code, arg }], open: [file names],
//     stale: [{ kind, name, keys }] } where stale are the files that name a removed column (they are not changed).
// A blocker stops the saving: daten-fehlerhaft, schreibgeschuetzt (a file of a newer format that would change), werte-vorhanden.
export async function planChanges(io, project, table, renames, removed, newColumns, openPaths = []) {
  const plan = { files: [], blockers: [], open: [], stale: [] };
  const map = {};
  for (const { from, to } of renames) map[from] = to;
  const removedSet = new Set(removed);
  if (!renames.length && !removedSet.size) return plan;
  const found = await scan(io, project);
  const open = new Set(openPaths.map(path => path.toLowerCase()));
  const note = (file, code, arg) => plan.blockers.push({ code, arg: arg ?? file });

  if (renames.length && found.daten.has(table)) {
    const path = filePath(project, "daten", table);
    const read = await io.read(path);
    const name = `${table}.daten.json`;
    if (read.err) plan.blockers.push({ code: "lesen", arg: name, err: read.err, detail: read.detail });
    else {
      let object = null;
      try { object = JSON.parse(stripBom(read.text)); } catch { /* handled below */ }
      if (!isObject(object) || !Array.isArray(object.rows)) note(name, "daten-fehlerhaft");
      else if (object.api !== 1) note(name, "schreibgeschuetzt");
      else {
        const result = renameInData(object, map);
        if (result.conflict !== undefined) plan.blockers.push({ code: "werte-vorhanden", arg: result.key, id: result.conflict });
        else if (result.changed) {
          plan.files.push({ kind: "daten", name: table, path, text: canon("daten", result.object, newColumns), old: { text: read.text, bom: !!read.bom, stamp: read.stamp }, count: result.changed });
        }
      }
    }
  }

  for (const kind of LINKED) {
    for (const name of [...found[kind]].sort()) {
      const path = filePath(project, kind, name);
      const read = await io.read(path);
      if (read.err) continue; // a file that cannot be read names no table as far as anyone can tell (as in manage.js)
      let object = null;
      try { object = JSON.parse(stripBom(read.text)); } catch { continue; }
      if (!isObject(object) || object.table !== table) continue;
      const names = referencesOf(kind, object);
      const gone = [...names].filter(key => removedSet.has(key));
      if (gone.length) plan.stale.push({ kind, name, keys: gone });
      const touched = renames.some(({ from }) => names.has(from));
      if (!touched) continue;
      if (object.api !== 1) { note(`${name}.${kind}.json`, "schreibgeschuetzt"); continue; }
      plan.files.push({ kind, name, path, text: canon(kind, renameIn(kind, object, map)), old: { text: read.text, bom: !!read.bom, stamp: read.stamp }, count: 1 });
    }
  }
  for (const file of plan.files) if (open.has(file.path.toLowerCase())) plan.open.push(`${file.name}.${file.kind}.json`);
  return plan;
}

// Writes the files of the plan. → { ok: true, undo() } or { ok: false, err, detail, name } (what was written is put back before).
// undo(): puts all files back (when the table itself could not be saved afterwards).
export async function applyChanges(io, plan) {
  const done = [];
  const undo = async () => {
    for (const file of done.reverse()) await io.save(file.path, file.old.text, file.old.bom, ""); // the old text, no check
    done.length = 0;
  };
  for (const file of plan.files) {
    const saved = await io.save(file.path, file.text, false, file.old.stamp);
    if (saved.err) {
      await undo();
      return { ok: false, err: saved.err, detail: saved.detail, name: saved.name || `${file.name}.${file.kind}.json` };
    }
    done.push(file);
  }
  return { ok: true, undo };
}
