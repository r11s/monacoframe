// daten/columnlist.js: the page of a table file (.tabelle.json): the columns as a list (preview.js puts it into the frame; the
// panel for one column is columnpanel.js). Pure: it only makes text, so node can test it. No script runs in the page; the
// clicks are heard by preview.js (data-col on a row, data-move on a button, data-new-column, data-table).
//
// text(key, ...args) gives the texts of the user interface (i18n.js: t).

import { esc, head } from "./listview.js";

// The style sheet of the list: the one of the tables (listview.js: tableCss) and a little more.
export const columnsCss = (colors) => `
tbody tr[data-col] { cursor: pointer; }
tbody tr[data-col]:hover td { background: color-mix(in srgb, ${colors.fg} 7%, transparent); }
tbody tr[data-col].sel td { background: color-mix(in srgb, ${colors.link || colors.fg} 20%, transparent); }
td.key { font-family: Consolas, Menlo, monospace; white-space: nowrap; }
td.act { white-space: nowrap; text-align: right; padding: 2px 6px; }
button.mv { font: inherit; color: inherit; background: none; border: 1px solid transparent; border-radius: 3px; padding: 0 6px; cursor: pointer; opacity: 0.7; }
button.mv:hover:enabled { border-color: ${colors.link || colors.fg}; opacity: 1; }
button.mv:disabled { opacity: 0.2; cursor: default; }
.buttons { display: flex; gap: 8px; margin: 0 0 1em; }
.buttons button.add { margin: 0; }
th.plain { cursor: default; }
th.plain:hover { text-decoration: none; }
`;

// What a column says besides key, label and type: "A, B, C", "1 to 5 · whole numbers".
function details(column, text) {
  const parts = [];
  if (column.type === "choice" && Array.isArray(column.choices)) {
    const list = column.choices.join(", ");
    parts.push(list.length > 80 ? list.slice(0, 80) + "…" : list);
  }
  if (column.type === "number") {
    const low = typeof column.min === "number", high = typeof column.max === "number";
    if (low && high) parts.push(text("colRange", column.min, column.max));
    else if (low) parts.push(text("colAtLeast", column.min));
    else if (high) parts.push(text("colAtMost", column.max));
    if (column.integer) parts.push(text("colInteger"));
  }
  return parts.join(" · ");
}

// The default value as the list shows it.
function defaultOf(column, text) {
  const value = column.default;
  if (value === undefined || value === null || value === "") return "";
  if (column.type === "bool") return value === true ? "✓" : "";
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
}

// The page: { title, name, columns, css, text, editable }. editable: with the buttons and the arrows (a page for the
// printer has none).
export function columnsPage({ title, name, columns, css, text, editable = false }) {
  const count = columns.length === 1 ? text("colCount1") : text("colCount", columns.length);
  const buttons = editable
    ? `<div class="buttons"><button class="add" type="button" data-new-column>${esc(text("colAdd"))}</button>` +
      `<button class="add" type="button" data-table>${esc(text("colTableProps"))}</button></div>`
    : "";
  const head_ = ["colNr", "colKey", "colLabel", "colType", "colRequired", "colDefault", "colDetails", "colHint"]
    .map(key => `<th class="plain">${esc(text(key))}</th>`).join("") + (editable ? `<th class="plain"></th>` : "");
  const rows = columns.map((column, i) => {
    const arrows = editable
      ? `<td class="act"><button class="mv" type="button" data-move="-1" title="${esc(text("colUp"))}" aria-label="${esc(text("colUp"))}"${i === 0 ? " disabled" : ""}>▲</button>` +
        `<button class="mv" type="button" data-move="1" title="${esc(text("colDown"))}" aria-label="${esc(text("colDown"))}"${i === columns.length - 1 ? " disabled" : ""}>▼</button></td>`
      : "";
    return `<tr data-col="${i}"><td class="id">${i + 1}</td><td class="key">${esc(column.key)}</td><td>${esc(column.label || "")}</td>` +
      `<td>${esc(text("colType_" + column.type))}</td><td>${column.required === true ? "✓" : ""}</td><td>${esc(defaultOf(column, text))}</td>` +
      `<td>${esc(details(column, text))}</td><td>${esc(column.hint || "")}</td>${arrows}</tr>`;
  }).join("");
  const meta = [text("colTableName", name), count].join(" · ");
  return head(css, title) + `<h1>${esc(title)}</h1><p class="meta">${esc(meta)}</p>` + buttons +
    `<table><thead><tr>${head_}</tr></thead><tbody>${rows}</tbody></table></body></html>`;
}
