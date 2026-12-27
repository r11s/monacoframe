// daten/formctl.js: what the form of a record does (form.js knows the values, formpanel.js the elements).
// preview.js tells which table is shown (setTable) and which record was clicked (edit, add); app.js puts the new
// text of the data file into the tab and saves it (change).

import { findRow, insertRow, deleteRow, newFields, readFields, replaceRow, toFields } from "./form.js";
import { loadData } from "./model.js";

// create({ panel, text, getText(), change(text) → Promise<boolean>, ask(message, choices) → Promise<id>, select(id | null) })
//   panel: formpanel.js; text: i18n t; getText: the text of the data file as it is in the tab now;
//   change: puts the text into the tab and saves it (true: saved); ask: a question with buttons (dialog.js);
//   select: the record that the form shows (null: none), so that the list can mark it.
export function create({ panel, text, getText, change, ask, select }) {
  let table = null;   // { path, title, columns } of the table that is shown
  let current = null; // the form that is open: { id, base, columns }

  // The sentence for the code of a wrong value (model.js: checkValue, form.js).
  function sentence(code, column) {
    if (code === "wert-zahl") return text("frmNotNumber");
    if (code === "wert-bereich") {
      // What is allowed, instead of the general sentence (if the column says anything about it).
      const min = typeof column.min === "number", max = typeof column.max === "number";
      const parts = [];
      if (column.integer) parts.push(text("frmInteger"));
      if (min && max) parts.push(text("frmBetween", column.min, column.max));
      else if (min) parts.push(text("frmAtLeast", column.min));
      else if (max) parts.push(text("frmAtMost", column.max));
      if (parts.length) return parts.join(" ");
    }
    return text("tblWarn_" + code.replace(/-/g, "_"));
  }

  const closeNow = () => {
    panel.close();
    current = null;
    select(null);
  };

  const dirty = () => !!current && JSON.stringify(panel.fields()) !== JSON.stringify(current.base);

  // Close the form; with changes that are not saved the person is asked.
  async function requestClose() {
    if (!current) return true;
    if (dirty()) {
      const choice = await ask(text("frmDiscardAsk"), [{ id: "discard", label: text("frmDiscard") }, { id: "stay", label: text("frmStay") }]);
      if (choice !== "discard") return false;
    }
    closeNow();
    return true;
  }

  const mainValue = (columns, row) => {
    const value = row && row[columns[0].key];
    return typeof value === "string" ? value : value === undefined || value === null ? "" : String(value);
  };

  // The sentence for a result of form.js that is not fine.
  const problem = result => {
    const code = result.errors[0];
    if (code === "zeile-fehlt") return text("frmGone");
    if (code === "api-neuer") return text("tblErr_api_neuer");
    return text("tblErr_" + code.replace(/-/g, "_"), table ? table.title : "");
  };

  async function onSave(fields) {
    const { columns } = current;
    const now = getText();
    let read;
    let row = null;
    if (current.id !== null) {
      row = findRow(now, columns, current.id);
      if (!row) return panel.showMessage(text("frmGone"));
    }
    read = readFields(columns, fields, current.id === null ? null : current.base, row);
    const errors = {};
    for (const [key, code] of Object.entries(read.errors)) errors[key] = sentence(code, columns.find(column => column.key === key));
    panel.showErrors(errors);
    if (Object.keys(errors).length) return panel.showMessage(text("frmFix"));
    const result = current.id === null ? insertRow(now, columns, read.values) : replaceRow(now, columns, current.id, read.values);
    if (!result.ok) return panel.showMessage(problem(result));
    await write(result.text);
  }

  // The text goes into the tab and is saved. If it cannot be saved the form stays (the tab shows why).
  async function write(newText) {
    panel.showMessage("");
    panel.busy(true);
    let saved = false;
    try {
      saved = await change(newText);
    } finally {
      panel.busy(false);
    }
    if (saved) closeNow();
    else panel.showMessage(text("frmNotSaved"));
  }

  async function onDelete() {
    const { columns } = current;
    const now = getText();
    const row = findRow(now, columns, current.id);
    if (!row) return panel.showMessage(text("frmGone"));
    const choice = await ask(text("frmDeleteAsk", mainValue(columns, row) || `${text("tblId")} ${row.id}`), [
      { id: "delete", label: text("frmDelete") },
      { id: "keep", label: text("cancel") },
    ]);
    if (choice !== "delete") return;
    const result = deleteRow(getText(), columns, current.id);
    if (!result.ok) return panel.showMessage(problem(result));
    await write(result.text);
  }

  // The form for a record (id) or a new one (id === null) of the table that is shown.
  async function show(id) {
    if (!table) return;
    if (current && current.id === id && id !== null) return;
    if (!(await requestClose())) return;
    const { columns } = table;
    const data = loadData(getText(), columns);
    if (!data.ok) return;
    let row = null;
    if (id !== null) {
      row = data.rows.find(item => item.id === id);
      if (!row) return;
    }
    const base = id === null ? newFields(columns) : toFields(columns, row);
    const warnings = {};
    if (row) {
      for (const warning of data.warnings) {
        if (warning.id === row.id && !warnings[warning.field]) {
          warnings[warning.field] = "⚠ " + sentence(warning.code, columns.find(column => column.key === warning.field));
        }
      }
    }
    current = { id, base, columns };
    panel.open({
      title: id === null ? text("frmNewTitle", table.title) : `${table.title} · ${text("tblId")} ${row.id}`,
      columns, fields: base, isNew: id === null, warnings,
      onSave, onDelete, onClose: requestClose,
    });
    select(id);
  }

  return {
    // The table that is shown now (or null: a file with an error, another kind of page).
    setTable(info) {
      if (current && (!info || info.path !== table.path)) closeNow();
      table = info;
    },
    edit: id => show(id),
    add: () => show(null),
    // The page is gone (another tab): the form goes without asking.
    drop() {
      table = null;
      if (current) closeNow();
    },
    isOpen: () => !!current,
  };
}
