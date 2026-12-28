// daten/model.js: tables of a project (daten/FORMAT.md): reading and checking the files, sorting the rows.
// No window, no files: the texts come in, results go out, so that node can test it (tools/test-daten.mjs).
//
// What a file is like and what the codes mean is in FORMAT.md. A *file* with an error is not loaded
// ({ ok: false, errors: [code, ...] }); a wrong *value* in a good file is only a warning at the field.

export const LIMITS = { bytes: 20 * 1024 * 1024, rows: 20000, columns: 100 };
export const TYPES = ["text", "longtext", "number", "date", "bool", "choice", "list"];

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const KEY = /^[a-z][a-z0-9_]{0,39}$/;
// Names of devices: Windows cannot make a file with such a name (whatever its ending is).
const DEVICES = new Set(["con", "prn", "aux", "nul", ...[1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap(n => ["com" + n, "lpt" + n])]);

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const chars = text => [...text].length; // characters, not UTF-16 units: an emoji is one

// Is this a key for a column? ('id' is reserved: that is checked where columns are made.)
export const validKey = key => typeof key === "string" && KEY.test(key);

// Is this a name for a table (or a query ...)? It is the name of the file without its endings.
export const validName = name =>
  typeof name === "string" && name.length >= 1 && name.length <= 50 && NAME.test(name) && !DEVICES.has(name);

// --- Where the files are ---

// A data file is <project>/.monacoframe/daten/<name>.daten.json. dataPlace(path) tells { dir, name, sep }
// (dir: the .monacoframe folder, sep: the separator of the path) or null for any other path.
export function dataPlace(path) {
  const m = /^(.*?)([\\/])\.monacoframe[\\/]daten[\\/]([^\\/]+)\.daten\.json$/.exec(String(path || ""));
  if (!m) return null;
  return { dir: `${m[1]}${m[2]}.monacoframe`, name: m[3], sep: m[2] };
}

// A query is <project>/.monacoframe/abfragen/<name>.abfrage.json: { dir, name, sep } or null.
export function queryPlace(path) {
  const m = /^(.*?)([\\/])\.monacoframe[\\/]abfragen[\\/]([^\\/]+)\.abfrage\.json$/.exec(String(path || ""));
  if (!m) return null;
  return { dir: `${m[1]}${m[2]}.monacoframe`, name: m[3], sep: m[2] };
}

// A table file is <project>/.monacoframe/tabellen/<name>.tabelle.json: { dir, name, sep } or null.
export function tablePlace(path) {
  const m = /^(.*?)([\\/])\.monacoframe[\\/]tabellen[\\/]([^\\/]+)\.tabelle\.json$/.exec(String(path || ""));
  if (!m) return null;
  return { dir: `${m[1]}${m[2]}.monacoframe`, name: m[3], sep: m[2] };
}

// The path of the file of the table (tabellen/) or of its data (daten/) for the name of a table: "" if it is not a name.
export function projectFile(place, folder, name, ending) {
  return validName(name) ? `${place.dir}${place.sep}${folder}${place.sep}${name}.${ending}.json` : "";
}

// The path of the table that belongs to a data file ("" if the name is not a name for a table).
export function tablePathOf(dataPath) {
  const place = dataPlace(dataPath);
  if (!place || !validName(place.name)) return "";
  return `${place.dir}${place.sep}tabellen${place.sep}${place.name}.tabelle.json`;
}

// --- Reading ---

const byteLength = text => (text.length * 3 <= LIMITS.bytes ? 0 : new TextEncoder().encode(text).length);
const tooBig = text => byteLength(text) > LIMITS.bytes;

// The JSON of a file: { object } or { errors: ["json-ungueltig"], detail }.
function parse(text) {
  if (tooBig(text)) return { errors: ["zu-gross"] };
  const plain = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  try {
    return { object: JSON.parse(plain) };
  } catch (error) {
    return { errors: ["json-ungueltig"], detail: String(error && error.message) };
  }
}

// The problem with the top of a file, or "": the "api" says which format it has.
function headProblem(object) {
  if (!isObject(object)) return "json-ungueltig";
  if (!Number.isInteger(object.api) || object.api < 1) return "api-fehlt";
  return object.api > 1 ? "api-neuer" : "";
}

const failure = (errors, detail) => ({ ok: false, errors, detail: detail || "", readonly: errors.includes("api-neuer") });

// loadTable(text): the text of a .tabelle.json file → { ok: true, title, columns } or { ok: false, errors, detail, readonly }.
export function loadTable(text) {
  const parsed = parse(text);
  if (!parsed.object) return failure(parsed.errors, parsed.detail);
  const object = parsed.object;
  const head = headProblem(object);
  if (head) return failure([head]);
  const list = object.columns;
  if (!Array.isArray(list) || list.length === 0) return failure(["spalten-fehlen"]);
  const errors = [];
  if (list.length > LIMITS.columns) errors.push("zu-viele-spalten");
  const seen = new Set();
  for (const column of list) {
    if (!isObject(column) || typeof column.key !== "string" || !KEY.test(column.key)) {
      errors.push("spalte-ungueltig");
      continue;
    }
    if (column.key === "id") errors.push("spalte-reserviert");
    if (seen.has(column.key)) errors.push("spalten-doppelt");
    seen.add(column.key);
    if (!TYPES.includes(column.type)) {
      errors.push("typ-unbekannt");
      continue;
    }
    if (column.type === "choice") {
      const choices = column.choices;
      const good = Array.isArray(choices) && choices.length >= 1 && choices.length <= 100 &&
        choices.every(item => typeof item === "string" && item !== "") && new Set(choices).size === choices.length;
      if (!good) errors.push("auswahl-fehlt");
    }
  }
  if (errors.length) return failure([...new Set(errors)]);
  return { ok: true, title: typeof object.title === "string" ? object.title : "", columns: list };
}

export const isEmpty = value => value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);

export function isDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

// checkValue(column, value): the code of the warning for a value, or "" if it is fine.
export function checkValue(column, value) {
  if (isEmpty(value)) return column.required && column.type !== "bool" ? "pflicht-fehlt" : "";
  switch (column.type) {
    case "text":
      if (typeof value !== "string") return "wert-typ";
      return /[\r\n]/.test(value) || chars(value) > 1000 ? "wert-lang" : "";
    case "longtext":
      if (typeof value !== "string") return "wert-typ";
      return chars(value) > 100000 ? "wert-lang" : "";
    case "number":
      if (typeof value !== "number" || !Number.isFinite(value)) return "wert-typ";
      if (column.integer && !Number.isInteger(value)) return "wert-bereich";
      if (typeof column.min === "number" && value < column.min) return "wert-bereich";
      if (typeof column.max === "number" && value > column.max) return "wert-bereich";
      return "";
    case "date":
      if (typeof value !== "string") return "wert-typ";
      return isDate(value) ? "" : "wert-datum";
    case "bool":
      return typeof value === "boolean" ? "" : "wert-typ";
    case "choice":
      if (typeof value !== "string") return "wert-typ";
      return column.choices.includes(value) ? "" : "wert-auswahl";
    case "list":
      if (!Array.isArray(value)) return "wert-typ";
      if (value.length > 100) return "wert-lang";
      for (const item of value) {
        if (typeof item !== "string" || item === "") return "wert-typ";
        if (chars(item) > 200) return "wert-lang";
      }
      return "";
  }
  return "";
}

// loadData(text, columns): the text of a .daten.json file and the columns of its table → { ok: true, rows,
// nextId, warnings: [{ code, id?, field? }] } or { ok: false, errors, detail, readonly }.
export function loadData(text, columns) {
  const parsed = parse(text);
  if (!parsed.object) return failure(parsed.errors, parsed.detail);
  const object = parsed.object;
  const head = headProblem(object);
  if (head) return failure([head]);
  if (!Array.isArray(object.rows)) return failure(["zeilen-fehlen"]);
  if (object.rows.length > LIMITS.rows) return failure(["zu-viele-zeilen"]);
  const errors = [];
  const ids = new Set();
  let largest = 0;
  for (const row of object.rows) {
    if (!isObject(row)) {
      errors.push("zeile-kein-objekt");
      continue;
    }
    if (!Number.isInteger(row.id) || row.id < 1) {
      errors.push("id-ungueltig");
      continue;
    }
    if (ids.has(row.id)) errors.push("id-doppelt");
    ids.add(row.id);
    largest = Math.max(largest, row.id);
  }
  if (errors.length) return failure([...new Set(errors)]);
  const warnings = [];
  const nextIdFine = Number.isInteger(object.nextId) && object.nextId > largest;
  if (!nextIdFine) warnings.push({ code: "nextid-zu-klein" });
  for (const row of object.rows) {
    for (const column of columns) {
      const code = checkValue(column, row[column.key]);
      if (code) warnings.push({ code, id: row.id, field: column.key });
    }
  }
  return { ok: true, rows: object.rows, nextId: nextIdFine ? object.nextId : largest + 1, warnings };
}

// The same for the files of a project: the name (of the file) must be fine, and a data file needs its table.
// loadTableFile(name, text) → as loadTable. loadDataFile(name, text, table): table is the result of
// loadTableFile for it, or undefined if there is no such file → as loadData; if the table is not fine
// the error is "tabelle-fehlerhaft", and tableErrors tells what is wrong with it.
export function loadTableFile(name, text) {
  return validName(name) ? loadTable(text) : failure(["name-ungueltig"]);
}

export function loadDataFile(name, text, table) {
  if (!validName(name)) return failure(["name-ungueltig"]);
  if (!table) return failure(["tabelle-fehlt"]);
  if (!table.ok) return { ...failure(["tabelle-fehlerhaft"], table.detail), tableErrors: table.errors, readonly: table.readonly };
  return loadData(text, table.columns);
}

// --- Sorting ---

const defaultCollator = new Intl.Collator(); // the rules of the language of the system: "ä" is near "a"

// What a value is when the rows are sorted: { empty } or { rank, value }. rank 0 is a value of the right
// kind, rank 1 a wrong one (it was only a warning): those come after, as text.
function sortKey(column, row) {
  const value = column.key === "id" ? row.id : row[column.key];
  // No tick is no tick: a missing value counts as false (FORMAT.md), anything but true and false is a wrong kind.
  if (column.type === "bool") return { rank: typeof value === "boolean" || value === undefined || value === null ? 0 : 1, value: value === true ? 1 : 0 };
  if (isEmpty(value)) return { empty: true };
  switch (column.type) {
    case "number":
    case "id":
      return typeof value === "number" ? { rank: 0, value } : { rank: 1, value: String(value) };
    case "date":
      return isDate(value) ? { rank: 0, value } : { rank: 1, value: String(value) };
    case "list":
      return Array.isArray(value) ? { rank: 0, value: value.join(", ") } : { rank: 1, value: String(value) };
    default:
      return typeof value === "string" ? { rank: 0, value } : { rank: 1, value: String(value) };
  }
}

// sortRows(rows, columns, sort, collator): a new list of the rows, sorted by { key, dir: "asc" | "desc" } (key is a
// column or "id"); without sort the list as it is. Empty values are always last, equal values keep their order.
export function sortRows(rows, columns, sort, collator = defaultCollator) {
  if (!sort || !sort.key) return rows.slice();
  const column = sort.key === "id" ? { key: "id", type: "id" } : columns.find(item => item.key === sort.key);
  if (!column) return rows.slice();
  const sign = sort.dir === "desc" ? -1 : 1;
  const keyed = rows.map(row => ({ row, key: sortKey(column, row) }));
  keyed.sort((a, b) => {
    if (a.key.empty || b.key.empty) return a.key.empty === b.key.empty ? 0 : a.key.empty ? 1 : -1;
    if (a.key.rank !== b.key.rank) return a.key.rank - b.key.rank; // a wrong kind is last, for either direction
    const same = typeof a.key.value === "number" && typeof b.key.value === "number";
    const order = same ? a.key.value - b.key.value : collator.compare(String(a.key.value), String(b.key.value));
    return sign * order;
  });
  return keyed.map(item => item.row);
}
