// daten/write.js: the text of a file as the program writes it (daten/FORMAT.md, "Schreibstil"). The same data
// always gives the same text, so Git shows clean differences and an unchanged file stays unchanged.
// Used from M2 on, when the program saves; the tests and the example projects use it already.

const ORDER = {
  tabelle: ["api", "title", "columns"],
  daten: ["api", "nextId", "rows"],
  abfrage: ["api", "table", "title", "columns", "filter", "groupBy", "sort", "limit"],
  formular: ["api", "table", "title", "groups", "readonly"],
  vorlage: ["api", "table", "title", "values"],
  paket: ["api", "title", "withData"],
};
const COLUMN_ORDER = ["key", "label", "type", "required", "default", "choices", "min", "max", "integer", "hint"];

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

// The keys in the given order first, the others after them in their old order.
function ordered(object, order) {
  const out = {};
  for (const key of order) if (Object.prototype.hasOwnProperty.call(object, key)) out[key] = object[key];
  for (const key of Object.keys(object)) if (!(key in out)) out[key] = object[key];
  return out;
}

// One line: a space after ":" and ",", none elsewhere. JSON.stringify masks only ", \ and control characters.
function line(value) {
  if (Array.isArray(value)) return "[" + value.map(line).join(", ") + "]";
  if (isObject(value)) return "{" + Object.keys(value).map(key => JSON.stringify(key) + ": " + line(value[key])).join(", ") + "}";
  return JSON.stringify(value);
}

// canon(kind, object, columns): kind is "tabelle", "daten", "abfrage", "formular", "vorlage" or "paket"; columns
// (the columns of the table) only for "daten": the order of the keys in a row.
export function canon(kind, object, columns = []) {
  const top = ordered(object, ORDER[kind]);
  const lines = Object.keys(top).map(key => {
    let value = top[key];
    if (Array.isArray(value) && value.length > 0 && value.every(isObject)) {
      if (kind === "tabelle" && key === "columns") value = value.map(column => ordered(column, COLUMN_ORDER));
      if (kind === "daten" && key === "rows") value = value.map(row => ordered(row, ["id", ...columns.map(column => column.key)]));
      return `  ${JSON.stringify(key)}: [\n` + value.map(item => "    " + line(item)).join(",\n") + "\n  ]";
    }
    return `  ${JSON.stringify(key)}: ${line(value)}`;
  });
  return "{\n" + lines.join(",\n") + "\n}\n";
}
