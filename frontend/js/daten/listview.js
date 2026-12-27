// daten/listview.js: the page of a table as a list (the view of a .daten.json file, preview.js puts it into
// the frame). Pure: it only makes text, so node can test it (tools/test-daten.mjs). No script runs in the
// page; a click on a header is heard by preview.js (it reads data-key).
//
// text(key, ...args) gives the texts of the user interface (i18n.js: t).

import { sortRows } from "./model.js";

// A table with more rows than this shows the first ones (the page is plain HTML: 20 000 rows would be slow).
export const LIST_LIMIT = 5000;

const escapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
export const esc = value => String(value).replace(/[&<>"]/g, ch => escapes[ch]);

// The style sheet of the page. colors: { bg, fg, bar, line, link } (hex texts), fontSize in px.
export function tableCss(colors, fontSize, dark = false) {
  const size = Math.max(8, Math.min(40, Number(fontSize) || 14));
  const warn = dark ? "#e0b341" : "#b07d00";
  return `
:root { color-scheme: ${dark ? "dark" : "light"}; }
html { background: ${colors.bg}; }
body { margin: 0; padding: 16px 24px 48px; background: ${colors.bg}; color: ${colors.fg};
  font: ${size}px/1.5 system-ui, "Segoe UI", sans-serif; }
h1 { font-size: 1.5em; margin: 0 0 0.2em; font-weight: 600; }
.meta { margin: 0 0 1em; opacity: 0.75; }
.note { margin: 0 0 0.6em; color: ${warn}; }
.dim { opacity: 0.6; font-style: italic; }
.rule { margin: 0 0 0.3em; opacity: 0.75; }
.rule.last { margin-bottom: 1em; }
a { color: ${colors.link || colors.fg}; text-decoration: underline; cursor: pointer; }
table { border-collapse: collapse; }
th, td { border: 1px solid ${colors.line}; padding: 4px 10px; text-align: left; vertical-align: top; }
th { background: ${colors.bar}; font-weight: 600; white-space: nowrap; position: sticky; top: 0; cursor: pointer; user-select: none; }
th:hover { text-decoration: underline; }
th .dir { opacity: 0.7; margin-left: 0.3em; }
td.id { text-align: right; opacity: 0.6; }
td.num { text-align: right; }
td.nowrap { white-space: nowrap; }
tbody tr[data-id] { cursor: pointer; }
tbody tr:hover td { background: color-mix(in srgb, ${colors.fg} 7%, transparent); }
tbody tr.sel td { background: color-mix(in srgb, ${colors.link || colors.fg} 20%, transparent); }
button.add { font: inherit; color: inherit; background: ${colors.bar}; border: 1px solid ${colors.line}; border-radius: 4px; padding: 3px 12px; cursor: pointer; margin: 0 0 1em; }
button.add:hover { border-color: ${colors.link || colors.fg}; }
td.warn { box-shadow: inset 0 -2px 0 ${warn}; }
td.warn .mark { color: ${warn}; margin-right: 0.3em; }
.tag { background: ${colors.bar}; border: 1px solid ${colors.line}; border-radius: 4px; padding: 0 6px; margin-right: 4px; white-space: nowrap; }
.more { margin-top: 0.8em; opacity: 0.75; }
.box { max-width: 46em; border: 1px solid ${colors.line}; border-left: 4px solid ${warn}; border-radius: 4px; padding: 8px 16px; background: ${colors.bar}; }
.box h2 { font-size: 1.1em; margin: 0.4em 0; }
.box ul { margin: 0.4em 0; padding-left: 1.4em; }
.detail { opacity: 0.8; font-family: Consolas, Menlo, monospace; font-size: 0.9em; word-break: break-word; }
@media print { th { position: static; } }
`;
}

export const head = (css, title) =>
  `<!DOCTYPE html><html><head><meta charset="utf-8">` +
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">` +
  `<title>${esc(title)}</title><style>${css}</style></head><body>`;

// The sentence for an error or a warning (the code is in daten/FORMAT.md); an unknown code is shown as it is.
export function message(text, prefix, code, detail = "") {
  const key = prefix + code.replace(/-/g, "_"); // a code has hyphens, a name of a text has none
  const sentence = text(key, detail);
  return sentence === key ? code : sentence;
}

// The page for a file that cannot be shown: errors is a list of { code, arg } (arg is the word for {0} in the
// sentence, a name), detail the text of the parser of a file that is no JSON.
export function errorPage({ title, errors, detail, readonly, css, text }) {
  const items = errors.map(error => `<li>${esc(message(text, "tblErr_", error.code, error.arg))}</li>`).join("");
  const headline = readonly ? text("tblReadonlyTitle") : text("tblErrTitle");
  const more = detail && errors.some(error => error.code === "json-ungueltig") ? `<p class="detail">${esc(detail)}</p>` : "";
  return head(css, title) + `<div class="box"><h2>${esc(headline)}</h2><ul>${items}</ul>${more}` +
    `<p>${esc(text("tblErrHint"))}</p></div></body></html>`;
}

// What a cell shows: { html, title } (the title shows the whole text of a long one).
export function cellContent(column, value) {
  if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) return { html: "" };
  switch (column.type) {
    case "longtext": {
      const whole = String(value);
      const first = whole.split(/\r?\n/)[0];
      const cut = first.length > 120 ? first.slice(0, 120) + "…" : first + (whole.includes("\n") ? " …" : "");
      return { html: esc(cut), title: whole.slice(0, 2000) };
    }
    case "bool":
      // A tick for true; false is the same as nothing (FORMAT.md); anything else is a wrong value and shown as it is.
      return { html: value === true ? "✓" : value === false ? "" : esc(String(value)) };
    case "list":
      if (Array.isArray(value)) return { html: value.map(item => `<span class="tag">${esc(typeof item === "string" ? item : JSON.stringify(item))}</span>`).join("") };
      return { html: esc(String(value)) };
    default:
      return { html: esc(typeof value === "object" ? JSON.stringify(value) : String(value)) };
  }
}


// The head and the body of the table: columns are the columns that are shown (columns of a table, or of the groups of a
// query), marks the wrong values by "id|key", withId puts the number of the record first, rowIds gives each row its
// data-id (the form of a record opens by a click). group: the text for a value of a bool in a group.
export function tableHtml({ columns, rows, marks = new Map(), sort, text, withId, rowIds, groups = false }) {
  const arrow = key => (sort && sort.key === key ? `<span class="dir">${sort.dir === "desc" ? "▼" : "▲"}</span>` : "");
  const header = (withId ? [`<th data-key="id" title="${esc(text("tblSortHint"))}">${esc(text("tblId"))}${arrow("id")}</th>`] : [])
    .concat(columns.map(column =>
      `<th data-key="${esc(column.key)}" title="${esc(column.hint || text("tblSortHint"))}">${esc(column.label || (groups && column.key === "count" ? text("qryCount") : column.key))}${arrow(column.key)}</th>`))
    .join("");
  const body = rows.map(row => {
    const cells = columns.map(column => {
      let content;
      if (groups && column.key === "group" && row.group === undefined) content = { html: `<span class="dim">${esc(text("qryNoGroup"))}</span>` };
      else if (groups && column.type === "bool") content = { html: esc(row.group === true ? text("qryTrue") : text("qryFalse")) };
      else content = cellContent(column, row[column.key]);
      const code = marks.get(`${row.id}|${column.key}`);
      const classes = [column.type === "number" ? "num" : "", column.type === "number" || column.type === "date" ? "nowrap" : "", code ? "warn" : ""].filter(Boolean).join(" ");
      const tip = code ? "⚠ " + message(text, "tblWarn_", code) : content.title || "";
      const mark = code ? `<span class="mark">⚠</span>` : "";
      return `<td${classes ? ` class="${classes}"` : ""}${tip ? ` title="${esc(tip)}"` : ""}>${mark}${content.html}</td>`;
    }).join("");
    const id = withId ? `<td class="id">${esc(row.id)}</td>` : "";
    return `<tr${rowIds ? ` data-id="${esc(row.id)}"` : ""}>${id}${cells}</tr>`;
  }).join("");
  return { header, body };
}

// The page of a table: { title, columns, rows, warnings, sort, css, text, limit, editable }. editable: with the button for a new record
// (it is data-new: preview.js hears the click; a click on a row, which has data-id, is heard too).
export function listPage({ title, columns, rows, warnings, sort, css, text, limit = LIST_LIMIT, editable = false }) {
  const sorted = sortRows(rows, columns, sort);
  const shown = sorted.length > limit ? sorted.slice(0, limit) : sorted;
  const marks = new Map();
  const notes = [];
  for (const warning of warnings) {
    if (warning.field === undefined) notes.push(message(text, "tblWarn_", warning.code));
    else if (!marks.has(`${warning.id}|${warning.field}`)) marks.set(`${warning.id}|${warning.field}`, warning.code);
  }
  const count = rows.length === 1 ? text("tblRow1") : text("tblRows", rows.length);
  const marked = marks.size;
  const meta = [count, ...(marked > 0 ? [marked === 1 ? text("tblWarning1") : text("tblWarnings", marked)] : [])].join(" · ");
  const { header, body } = tableHtml({ columns, rows: shown, marks, sort, text, withId: true, rowIds: true });
  const empty = rows.length === 0 ? `<p class="meta">${esc(text("tblEmpty"))}</p>` : "";
  const cut = sorted.length > shown.length ? `<p class="more">${esc(text("tblCut", shown.length, sorted.length))}</p>` : "";
  const add = editable ? `<p><button class="add" type="button" data-new>${esc(text("frmAdd"))}</button></p>` : "";
  return head(css, title) + `<h1>${esc(title)}</h1><p class="meta">${esc(meta)}</p>` + add +
    notes.map(note => `<p class="note">⚠ ${esc(note)}</p>`).join("") + empty +
    (rows.length > 0 ? `<table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table>` : "") + cut + `</body></html>`;
}

// The next state of the sort when a header was clicked: the first click sorts upwards, the second downwards,
// the third gives the order of the file again.
export function nextSort(sort, key) {
  if (!sort || sort.key !== key) return { key, dir: "asc" };
  return sort.dir === "asc" ? { key, dir: "desc" } : null;
}
