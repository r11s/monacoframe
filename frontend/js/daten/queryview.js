// daten/queryview.js: the page of a query (the view of a .abfrage.json file, preview.js puts it into the frame): the
// result as a list, or as groups with their number, and what the query asks in plain words. Pure: it only makes
// text, so node can test it (tools/test-daten.mjs). No script runs in the page; a click on a header is heard by
// preview.js (it reads data-key), the link to the table is a[data-link] like in a page of Markdown.
//
// text(key, ...args) gives the texts of the user interface (i18n.js: t).

import { esc, head, message, tableHtml } from "./listview.js";
import { sortRows } from "./model.js";

const labelOf = (columns, key, text) => {
  if (key === "id") return text("tblId");
  const column = columns.find(item => item.key === key);
  return column ? column.label || column.key : key;
};

// A value of a condition as the person reads it.
function valueText(value, text) {
  if (typeof value === "string") return text("qryQuote", value);
  if (typeof value === "boolean") return value ? text("qryTrue") : text("qryFalse");
  if (Array.isArray(value)) return value.map(item => text("qryQuote", item)).join(", ");
  return String(value);
}

const OP_KEY = { "=": "qryOpEq", "!=": "qryOpNe", "<": "qryOpLt", "<=": "qryOpLe", ">": "qryOpGt", ">=": "qryOpGe", contains: "qryOpContains", starts: "qryOpStarts", in: "qryOpIn", empty: "qryOpEmpty", notempty: "qryOpNotempty" };

// What the query asks, in lines of text: [filter, groups, sort, limit] (those that it has). The query is checked.
export function describe(query, columns, text) {
  const lines = [];
  if (query.filter) {
    const mode = Object.keys(query.filter)[0];
    const conditions = query.filter[mode].map(condition => {
      const word = text(OP_KEY[condition.op]);
      const value = condition.op === "empty" || condition.op === "notempty" ? "" : " " + valueText(condition.value, text);
      return `${labelOf(columns, condition.field, text)} ${word}${value}`;
    });
    if (conditions.length) lines.push(text(mode === "all" ? "qryFilterAll" : "qryFilterAny", conditions.join(` ${text(mode === "all" ? "qryAnd" : "qryOr")} `)));
  }
  if (query.groupBy) lines.push(text("qryGroupBy", labelOf(columns, query.groupBy, text)));
  if (Array.isArray(query.sort) && query.sort.length) {
    const names = query.sort.map(entry => {
      const name = entry.field === "count" && query.groupBy ? text("qryCount") : labelOf(columns, entry.field, text);
      return `${name} ${entry.dir === "desc" ? "▼" : "▲"}`;
    });
    lines.push(text("qrySort", names.join(", ")));
  }
  if (query.limit !== undefined) lines.push(text("qryLimit", query.limit));
  return lines;
}

// The page of the result: { title, query, result, tableColumns, tableTitle, tableHref, warnings, sort, css, text }.
// result is the result of runQuery, warnings the wrong values of the table (the cells that show them are marked),
// sort what a click on a header made ({ key, dir } or null: the order of the query), tableHref the address of the
// data file of the table (relative to the file of the query).
export function queryPage({ title, query, result, tableColumns, tableTitle, tableHref, warnings = [], sort, css, text }) {
  const groups = result.kind === "groups";
  const ordered = sort ? sortRows(result.rows, result.columns, sort) : result.rows;
  const marks = new Map();
  if (!groups) {
    // Only what is on the page: a wrong value in a record or a column that the result does not show is not counted.
    const shown = new Set(result.columns.map(column => column.key));
    const present = new Set(result.rows.map(row => row.id));
    for (const warning of warnings) {
      if (warning.field !== undefined && shown.has(warning.field) && present.has(warning.id) && !marks.has(`${warning.id}|${warning.field}`)) marks.set(`${warning.id}|${warning.field}`, warning.code);
    }
  }
  let count;
  if (groups) {
    const total = text(result.total === 1 ? "tblRow1" : "tblRows", result.total);
    count = result.cut ? text("qryGroupsCut", result.rows.length, result.groups) : text("qryGroups", result.groups);
    count += " · " + total;
  } else if (result.cut) {
    count = text("qryCut", result.rows.length, result.total);
  } else {
    count = result.rows.length === 1 ? text("tblRow1") : text("tblRows", result.rows.length);
  }
  const marked = marks.size;
  const meta = [count, ...(marked > 0 ? [marked === 1 ? text("tblWarning1") : text("tblWarnings", marked)] : [])].join(" · ");
  const rules = describe(query, tableColumns, text).map(line => `<p class="rule">${esc(line)}</p>`).join("");
  const link = `<p class="rule last">${esc(text("qryTable"))} <a data-link="" data-href="${esc(tableHref)}">${esc(tableTitle)}</a></p>`;
  const { header, body } = tableHtml({ columns: result.columns, rows: ordered, marks, sort, text, withId: !groups, rowIds: false, groups });
  const empty = result.rows.length === 0 ? `<p class="meta">${esc(text("qryNone"))}</p>` : "";
  return head(css, title) + `<h1>${esc(title)}</h1><p class="meta">${esc(meta)}</p>` + rules + link + empty +
    (result.rows.length > 0 ? `<table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table>` : "") + `</body></html>`;
}

const WHERE = { columns: "qryAtColumn", filter: "qryAtCondition", sort: "qryAtSort" };

// The sentence for a code of a query: the own one (qryErr_...) or the one of every file (tblErr_...).
function codeText(code, arg, text) {
  const key = "qryErr_" + code.replace(/-/g, "_");
  const own = text(key, arg === undefined ? "" : arg);
  return own !== key ? own : message(text, "tblErr_", code, arg === undefined ? "" : arg);
}

// The sentence for a problem of the query: { code, part, index?, arg? } (query.js: checkQuery).
function sentence(problem, text) {
  const { code, part, arg, index } = problem;
  if (code !== "wert-ungueltig") return codeText(code, arg, text);
  // A value that is not allowed: with the value it says what is wrong with it, without it the part is wrong as a whole.
  if (part === "sort" && arg !== undefined) return text("qryBadDir", arg);
  if (part === "filter" && arg !== undefined) return text("qryErr_wert_ungueltig", arg);
  if (part === "limit") return text("qryBad_limit");
  const key = part === "filter" && index !== undefined ? "qryBad_condition" : part === "sort" && index !== undefined ? "qryBad_sortentry" : "qryBad_" + part;
  return text(key);
}

// The page for a query that cannot be shown: errors (the codes), problems (with the place of each, for a query),
// tableErrors (what is wrong with the table of the query), headline (instead of the usual one).
export function queryErrorPage({ title, errors, problems = [], detail, readonly, css, text, tableErrors = [], headline }) {
  const items = [];
  if (problems.length) {
    for (const problem of problems) {
      let where = "";
      if (problem.part !== "table") where = (WHERE[problem.part] && problem.index !== undefined ? text(WHERE[problem.part], problem.index) : problem.part) + ": ";
      items.push(`<li>${esc(where + sentence(problem, text))}</li>`);
    }
  } else {
    for (const code of errors) items.push(`<li>${esc(codeText(code, undefined, text))}</li>`);
  }
  const nested = tableErrors.length ? `<ul>${tableErrors.map(code => `<li>${esc(codeText(code, undefined, text))}</li>`).join("")}</ul>` : "";
  const heading = headline || (readonly ? text("tblReadonlyTitle") : text("qryErrTitle"));
  const more = detail ? `<p class="detail">${esc(detail)}</p>` : "";
  return head(css, title) + `<div class="box"><h2>${esc(heading)}</h2><ul>${items.join("")}</ul>${nested}${more}` +
    `<p>${esc(text("tblErrHint"))}</p></div></body></html>`;
}
