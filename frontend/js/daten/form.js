// daten/form.js: the form of one record (daten/FORMAT.md, "Formular"): from the values in the fields to the values
// of a record, the checks, and the new text of the data file for a new, changed or deleted record.
// No window, no files: texts come in, texts go out, so that node can test it (tools/test-daten.mjs).
// The window of the form is formpanel.js.
//
// The fields hold plain values: a text for every type but "bool" (true / false). A "list" is one entry per line.
// A field that was not touched keeps the value it had in the file, whatever it was (so saving a record does not
// change what the person did not change); all others are read from the field and checked like a file is
// (model.js: checkValue): the form takes no wrong value.

import { LIMITS, checkValue, isDate, isEmpty, loadData } from "./model.js";
import { canon } from "./write.js";

const lines = text => String(text).replace(/\r\n?/g, "\n");

// The text of a field for a value in the file (a wrong value is shown as it is).
function fieldOf(column, value) {
  if (column.type === "bool") return value === true;
  if (isEmpty(value)) return "";
  if (column.type === "list") return Array.isArray(value) ? value.map(item => (typeof item === "string" ? item : JSON.stringify(item))).join("\n") : String(value);
  if (typeof value === "object") return JSON.stringify(value);
  return lines(value);
}

// The date of today as the file has it: YYYY-MM-DD (the day of the person, not of Greenwich).
export function today(now = new Date()) {
  const two = number => String(number).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

// toFields(columns, row): the fields for a record that is there.
export function toFields(columns, row) {
  const fields = {};
  for (const column of columns) fields[column.key] = fieldOf(column, row[column.key]);
  return fields;
}

// newFields(columns, now): the fields of a new record: the "default" of each column ("{heute}" is today in a date).
export function newFields(columns, now = new Date()) {
  const fields = {};
  for (const column of columns) {
    let value = column.default;
    if (column.type === "date" && value === "{heute}") value = today(now);
    fields[column.key] = fieldOf(column, value);
  }
  return fields;
}

// The number in a field: a dot or a comma is the decimal separator. null if it is no number.
export function parseNumber(text) {
  let s = text.trim();
  if (!s.includes(".")) s = s.replace(",", ".");
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return null;
  const value = Number(s);
  return Number.isFinite(value) ? value : null;
}

// The date in a field: YYYY-MM-DD, or also D.M.YYYY (what people write in Germany). Anything else stays as it is.
function parseDate(text) {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text);
  if (!m) return text;
  const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return isDate(iso) ? iso : text;
}

// The value of a field: { value } (undefined = empty: the key is not written) or { error } (a code).
function parseField(column, field) {
  if (column.type === "bool") return { value: field === true ? true : undefined };
  const text = lines(field).trim();
  if (text === "") return { value: undefined };
  switch (column.type) {
    case "number": {
      const value = parseNumber(text);
      return value === null ? { error: "wert-zahl" } : { value };
    }
    case "date":
      return { value: parseDate(text) };
    case "list": {
      const items = text.split("\n").map(item => item.trim()).filter(item => item !== "");
      return { value: items.length ? items : undefined };
    }
    default:
      return { value: text }; // text, longtext, choice
  }
}

// readFields(columns, fields, base, row): { values, errors }. values: the value of each column (undefined: the key
// is not written); errors: { key: code } (model.js: checkValue, and "wert-zahl" for a field that is no number).
// base is what the fields were when the form was opened and row the record as it is in the file now: a field that
// still has its first value keeps the value of the row. A new record has no base (null).
export function readFields(columns, fields, base = null, row = null) {
  const values = {};
  const errors = {};
  for (const column of columns) {
    const field = fields[column.key];
    let value;
    if (base && row && field === base[column.key]) {
      value = row[column.key];
    } else {
      const parsed = parseField(column, field);
      if (parsed.error) {
        errors[column.key] = parsed.error;
        continue;
      }
      value = parsed.value;
    }
    const code = checkValue(column, value);
    if (code) errors[column.key] = code;
    values[column.key] = value;
  }
  return { values, errors };
}

// --- The new text of the file ---

const plain = text => (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);

// What the data file is now: { ok: true, object, rows, nextId } or { ok: false, errors, readonly }.
function open(text, columns) {
  const data = loadData(text, columns);
  if (!data.ok) return { ok: false, errors: data.errors, readonly: data.readonly };
  const object = JSON.parse(plain(text));
  return { ok: true, object, rows: object.rows, nextId: data.nextId };
}

// The text of the file for the object: always in the writing style, with a right "nextId".
function finish(object, columns, nextId, extra = {}) {
  object.nextId = nextId;
  const text = canon("daten", object, columns);
  if (text.length * 3 > LIMITS.bytes && new TextEncoder().encode(text).length > LIMITS.bytes) return { ok: false, errors: ["zu-gross"] };
  return { ok: true, text, ...extra };
}

const rowOf = (columns, id, values, old = {}) => {
  const row = { id };
  for (const column of columns) if (values[column.key] !== undefined) row[column.key] = values[column.key];
  // Keys that the program does not know stay (FORMAT.md).
  const known = new Set(["id", ...columns.map(column => column.key)]);
  for (const key of Object.keys(old)) if (!known.has(key)) row[key] = old[key];
  return row;
};

// insertRow(text, columns, values) → { ok: true, text, id } or { ok: false, errors }.
export function insertRow(text, columns, values) {
  const file = open(text, columns);
  if (!file.ok) return file;
  if (file.rows.length >= LIMITS.rows) return { ok: false, errors: ["zu-viele-zeilen"] };
  const id = file.nextId;
  file.rows.push(rowOf(columns, id, values));
  return finish(file.object, columns, id + 1, { id });
}

// replaceRow(text, columns, id, values) → { ok: true, text } or { ok: false, errors } ("zeile-fehlt": the record is gone).
export function replaceRow(text, columns, id, values) {
  const file = open(text, columns);
  if (!file.ok) return file;
  const at = file.rows.findIndex(row => row.id === id);
  if (at < 0) return { ok: false, errors: ["zeile-fehlt"] };
  file.rows[at] = rowOf(columns, id, values, file.rows[at]);
  return finish(file.object, columns, file.nextId);
}

// deleteRow(text, columns, id) → { ok: true, text } or { ok: false, errors }. The id is not used again (nextId stays).
export function deleteRow(text, columns, id) {
  const file = open(text, columns);
  if (!file.ok) return file;
  const at = file.rows.findIndex(row => row.id === id);
  if (at < 0) return { ok: false, errors: ["zeile-fehlt"] };
  file.rows.splice(at, 1);
  return finish(file.object, columns, file.nextId);
}

// The record with this id in the text of a data file, or null.
export function findRow(text, columns, id) {
  const data = loadData(text, columns);
  return (data.ok && data.rows.find(row => row.id === id)) || null;
}
