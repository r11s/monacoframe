// daten/query.js: a query of a project (daten/FORMAT.md, "Abfrage"): reading and checking the file of the query
// and running it on the records of a table. No window, no files: texts and lists come in, results go out, so
// that node can test it (tools/test-daten.mjs). The page of the result is queryview.js.
//
// A query with an error is not run: there is a code for what is wrong ({ ok: false, errors, problems }) and, in
// problems, the place of each ({ code, part, index? }), so that the page can say which condition it is.

import { isDate, isEmpty, sortRows, validName } from "./model.js";

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const defaultCollator = new Intl.Collator();

// Which operators a type has (FORMAT.md): "id" is the number of the record.
const COMPARE = ["=", "!=", "<", "<=", ">", ">=", "empty", "notempty"];
export const OPERATORS = {
  text: ["=", "!=", "contains", "starts", "in", "empty", "notempty"],
  longtext: ["contains", "starts", "empty", "notempty"],
  choice: ["=", "!=", "contains", "starts", "in", "empty", "notempty"],
  number: COMPARE,
  date: COMPARE,
  bool: ["=", "!=", "empty", "notempty"],
  list: ["contains", "empty", "notempty"],
  id: ["=", "!=", "<", "<=", ">", ">="],
};

const failure = (errors, extra = {}) => ({ ok: false, errors, detail: "", readonly: false, problems: [], ...extra });

// parseQuery(name, text): the file of a query → { ok: true, query } or a failure. Only what can be seen without the
// table: the file, the head, the kind of each part. What the fields are is checkQuery.
export function parseQuery(name, text) {
  if (!validName(name)) return failure(["name-ungueltig"]);
  if (text.length * 3 > 20 * 1024 * 1024 && new TextEncoder().encode(text).length > 20 * 1024 * 1024) return failure(["zu-gross"]);
  let object;
  try {
    object = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch (error) {
    return failure(["json-ungueltig"], { detail: String(error && error.message) });
  }
  if (!isObject(object)) return failure(["json-ungueltig"]);
  if (!Number.isInteger(object.api) || object.api < 1) return failure(["api-fehlt"]);
  if (object.api > 1) return failure(["api-neuer"], { readonly: true });
  if (typeof object.table !== "string") return failure(["wert-ungueltig"], { problems: [{ code: "wert-ungueltig", part: "table" }] });
  return { ok: true, query: object };
}

// checkQuery(query, table): table is the result of loadTableFile for the table of the query (undefined: there is no
// such file) → { ok: true } or a failure (errors without doubles, problems with the place of each).
export function checkQuery(query, table) {
  if (!table) return failure(["tabelle-fehlt"], { problems: [{ code: "tabelle-fehlt", part: "table", arg: query.table }] });
  if (!table.ok) return failure(["tabelle-fehlerhaft"], { tableErrors: table.errors, problems: [{ code: "tabelle-fehlerhaft", part: "table", arg: query.table }] });
  const columns = table.columns;
  const typeOf = key => (key === "id" ? "id" : (columns.find(column => column.key === key) || {}).type);
  const problems = [];
  const add = (code, part, index, arg) => problems.push({ code, part, ...(index === undefined ? {} : { index }), ...(arg === undefined ? {} : { arg }) });
  const text = value => (typeof value === "string" ? value : JSON.stringify(value));

  if (query.columns !== undefined) {
    if (!Array.isArray(query.columns)) add("wert-ungueltig", "columns");
    else query.columns.forEach((key, index) => {
      if (typeof key !== "string") add("wert-ungueltig", "columns", index + 1);
      else if (key === "id" || typeOf(key) === undefined) add("feld-unbekannt", "columns", index + 1, key); // id is always there
    });
  }
  let group = null;
  if (query.groupBy !== undefined) {
    if (typeof query.groupBy !== "string") add("wert-ungueltig", "groupBy");
    else if (query.groupBy === "id" || typeOf(query.groupBy) === undefined) add("feld-unbekannt", "groupBy", undefined, query.groupBy);
    else group = query.groupBy;
  }
  if (query.limit !== undefined && !(Number.isInteger(query.limit) && query.limit >= 1)) add("wert-ungueltig", "limit", undefined, text(query.limit));

  if (query.filter !== undefined) {
    const keys = isObject(query.filter) ? Object.keys(query.filter) : [];
    const mode = keys.length === 1 ? keys[0] : "";
    if ((mode !== "all" && mode !== "any") || !Array.isArray(query.filter[mode])) {
      add("wert-ungueltig", "filter"); // anything but one list "all" or "any", also a nested filter
    } else {
      query.filter[mode].forEach((condition, at) => {
        const index = at + 1;
        if (!isObject(condition) || typeof condition.field !== "string") return add("wert-ungueltig", "filter", index);
        const type = typeOf(condition.field);
        if (type === undefined) return add("feld-unbekannt", "filter", index, condition.field);
        if (!OPERATORS[type].includes(condition.op)) return add("operator-ungueltig", "filter", index, text(condition.op));
        if (!valueFits(type, condition.op, condition.value)) add("wert-ungueltig", "filter", index, text(condition.value));
      });
    }
  }
  if (query.sort !== undefined) {
    if (!Array.isArray(query.sort)) add("wert-ungueltig", "sort");
    else query.sort.forEach((entry, at) => {
      const index = at + 1;
      if (!isObject(entry) || typeof entry.field !== "string") return add("wert-ungueltig", "sort", index);
      // In a query with groupBy the groups are sorted: by the field of the group or by "count".
      const known = group ? entry.field === group || entry.field === "count" : typeOf(entry.field) !== undefined;
      if (!known) add("feld-unbekannt", "sort", index, entry.field);
      else if (entry.dir !== "asc" && entry.dir !== "desc") add("wert-ungueltig", "sort", index, text(entry.dir));
    });
  }
  if (problems.length === 0) return { ok: true };
  return failure([...new Set(problems.map(problem => problem.code))], { problems });
}

// Does the value of a condition fit the type and the operator? (A number for number and id, YYYY-MM-DD for a date,
// true or false for bool, a text for the others, a list of texts for "in".)
function valueFits(type, op, value) {
  if (op === "empty" || op === "notempty") return true;
  if (op === "in") return Array.isArray(value) && value.length > 0 && value.every(item => typeof item === "string");
  if (type === "number" || type === "id") return typeof value === "number" && Number.isFinite(value);
  if (type === "date") return isDate(value);
  if (type === "bool") return typeof value === "boolean";
  return typeof value === "string";
}

// --- Running ---

const norm = text => text.normalize("NFC").toLowerCase(); // the texts are compared without regard to case

// A tick is the only value of a "bool" that is not empty (FORMAT.md: no tick is no tick).
const blank = (type, value) => (type === "bool" ? value !== true : isEmpty(value));

// The test of one condition for a row: (row) → boolean. The condition is checked (checkQuery).
function test(condition, type) {
  const { field, op } = condition;
  const value = row => (field === "id" ? row.id : row[field]);
  if (op === "empty") return row => blank(type, value(row));
  if (op === "notempty") return row => !blank(type, value(row));
  const wanted = condition.value;
  const equal = row => {
    const have = value(row);
    if (type === "bool") return (have === true) === wanted;
    if (type === "number" || type === "id") return typeof have === "number" && have === wanted;
    if (type === "date") return typeof have === "string" && have === wanted;
    return typeof have === "string" && norm(have) === norm(wanted);
  };
  switch (op) {
    case "=": return equal;
    case "!=": return row => !equal(row); // a record without a value is not equal either
    case "<": case "<=": case ">": case ">=": {
      const compare = {
        "<": (a, b) => a < b, "<=": (a, b) => a <= b, ">": (a, b) => a > b, ">=": (a, b) => a >= b,
      }[op];
      if (type === "date") return row => isDate(value(row)) && compare(value(row), wanted); // ISO dates are in order as texts
      return row => typeof value(row) === "number" && compare(value(row), wanted);
    }
    case "contains":
      if (type === "list") {
        const needle = norm(wanted);
        return row => Array.isArray(value(row)) && value(row).some(item => typeof item === "string" && norm(item) === needle);
      }
      return row => typeof value(row) === "string" && norm(value(row)).includes(norm(wanted));
    case "starts":
      return row => typeof value(row) === "string" && norm(value(row)).startsWith(norm(wanted));
    case "in": {
      const list = wanted.map(norm);
      return row => typeof value(row) === "string" && list.includes(norm(value(row)));
    }
  }
  return () => false;
}

// runQuery(query, columns, rows, collator): the result of a checked query on the records of its table.
//   { kind: "rows", columns, rows, total, cut }   the records, the columns that are shown (not the id: it is always there),
//     total: how many fit (before "limit"), cut: true if "limit" cut the list
//   { kind: "groups", columns, rows, total, groups }   one row per value: { group, count }; columns are the column of the
//     group (type "text" for a list: each entry counts) and "count"; total: how many records fit; groups: the number of rows
//     (before "limit")
export function runQuery(query, columns, rows, collator = defaultCollator) {
  const byKey = key => (key === "id" ? { key: "id", type: "id" } : columns.find(column => column.key === key));
  let fit = rows.slice();
  if (query.filter) {
    const mode = Object.keys(query.filter)[0];
    const tests = query.filter[mode].map(condition => test(condition, byKey(condition.field).type));
    fit = rows.filter(row => (mode === "all" ? tests.every(one => one(row)) : tests.some(one => one(row))));
  }
  const limit = query.limit;
  const sorts = Array.isArray(query.sort) ? query.sort : [];
  if (query.groupBy) return groupRows(query, byKey(query.groupBy), fit, sorts, limit, collator);

  // Several keys: the last first (sorting keeps the order of equal rows), so the first key is the main one.
  let ordered = fit;
  for (const entry of sorts.slice().reverse()) ordered = sortRows(ordered, columns, { key: entry.field, dir: entry.dir }, collator);
  const shown = Array.isArray(query.columns) && query.columns.length ? [...new Set(query.columns)].map(byKey) : columns;
  const cut = limit !== undefined && ordered.length > limit;
  return { kind: "rows", columns: shown, rows: cut ? ordered.slice(0, limit) : ordered, total: fit.length, cut };
}

function groupRows(query, column, fit, sorts, limit, collator) {
  const counts = new Map(); // the value (or "" for none) → { value, count }
  const add = value => {
    const key = value === undefined ? "" : typeof value + ":" + String(value);
    const entry = counts.get(key);
    if (entry) entry.count += 1;
    else counts.set(key, { group: value, count: 1 });
  };
  for (const row of fit) {
    const value = row[column.key];
    if (column.type === "bool") add(value === true);
    else if (isEmpty(value)) add(undefined);
    else if (Array.isArray(value)) value.length ? value.forEach(item => add(typeof item === "string" ? item : JSON.stringify(item))) : add(undefined);
    else add(typeof value === "number" || typeof value === "string" ? value : String(value));
  }
  const shown = { key: "group", label: column.label || column.key, type: column.type === "list" ? "text" : column.type };
  const number = { key: "count", type: "number" };
  const pseudo = [shown, number];
  // First by the group (empty last), then by what the query says; "count" is the number of records.
  let ordered = sortRows([...counts.values()], pseudo, { key: "group", dir: "asc" }, collator);
  for (const entry of sorts.slice().reverse()) {
    const key = entry.field === "count" ? "count" : "group";
    ordered = sortRows(ordered, pseudo, { key, dir: entry.dir }, collator);
  }
  const cut = limit !== undefined && ordered.length > limit;
  return { kind: "groups", columns: pseudo, rows: cut ? ordered.slice(0, limit) : ordered, total: fit.length, groups: ordered.length, cut, bool: column.type === "bool" };
}
