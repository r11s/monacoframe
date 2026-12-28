// daten/columnctl.js: what the columns of a table do when they are edited (columns.js knows the text and the checks, columnpanel.js
// the elements). preview.js tells which table is shown (setTable) and what was clicked (edit, add, move, remove, title);
// app.js puts the new text into the tab (change). Nothing is saved here: the table file is saved with Ctrl+S like any file
// (and then app.js carries the renames along, columnsave.js).

import { addColumn, buildColumn, fieldsOf, moveColumn, parseTable, removeColumn, setColumn, setTitle } from "./columns.js";

// create({ panel, text, getText(), change(text), ask(message, choices) → Promise<id>, prompt(message, options) → Promise<text|null>,
//          select(index | null), sessions })
//   panel: columnpanel.js; text: i18n t; getText: the text of the table file as it is in the tab now; change: puts the text
//   into the tab (not saved); ask, prompt: dialog.js; select: the column that the panel shows (the list marks it);
//   sessions: columns.js createSessions (which column was which on the disk).
export function create({ panel, text, getText, change, ask, prompt, select, sessions }) {
  let table = null;   // { path } of the table that is shown
  let current = null; // the panel that is open: { index, base, column, isNew }

  const read = () => parseTable(getText());

  // The sentence for the code of a wrong field.
  function sentence(code) {
    if (code === "wert-zahl") return text("frmNotNumber");
    const key = "colErr_" + code.replace(/-/g, "_");
    const own = text(key);
    return own !== key ? own : text("tblWarn_" + code.replace(/-/g, "_"));
  }

  const closeNow = () => {
    panel.close();
    current = null;
    select(null);
  };

  const dirty = () => !!current && JSON.stringify(panel.fields()) !== JSON.stringify(current.base);

  async function requestClose() {
    if (!current) return true;
    if (dirty()) {
      const choice = await ask(text("frmDiscardAsk"), [{ id: "discard", label: text("frmDiscard") }, { id: "stay", label: text("frmStay") }]);
      if (choice !== "discard") return false;
    }
    closeNow();
    return true;
  }

  // The text of the file has a new column list: the entries of the sessions follow (the changes made here were told
  // to the sessions already), and a panel for a column that is not there any more goes.
  function follow(info) {
    sessions.sync(table.path, info.columns.map(column => column.key));
    if (current && !current.isNew && info.columns[current.index]?.key !== current.column.key) closeNow();
  }

  // The problem of an operation on the text, as a sentence.
  const problem = result => (result.code === "letzte-spalte" ? text("colLast") : result.code === "zu-viele-spalten" ? text("tblErr_zu_viele_spalten") : text("colNotChanged"));

  async function onApply(fields) {
    const parsed = read();
    if (!parsed.ok || !current) return panel.showMessage(text("colNotChanged"));
    const { columns } = parsed;
    const others = columns.filter((_, i) => i !== (current.isNew ? -1 : current.index)).map(column => column.key);
    const built = buildColumn(fields, current.column, others);
    const errors = {};
    for (const [name, code] of Object.entries(built.errors)) errors[name] = sentence(code);
    panel.showErrors(errors);
    if (Object.keys(errors).length) return panel.showMessage(text("frmFix"));
    let result;
    let index = current.index;
    if (current.isNew) {
      const added = addColumn(getText());
      if (!added.ok) return panel.showMessage(problem(added));
      index = added.index;
      result = setColumn(added.text, index, built.column);
      if (result.ok) sessions.added(table.path, built.column.key);
    } else {
      result = setColumn(getText(), index, built.column);
      if (result.ok && built.column.key !== current.column.key) sessions.renamed(table.path, index, built.column.key);
    }
    if (!result.ok) return panel.showMessage(problem(result));
    change(result.text);
    closeNow();
  }

  async function onRemove() {
    if (!current || current.isNew) return;
    await remove(current.index);
  }

  // The panel for a column (index) or a new one (index === null) of the table that is shown.
  async function show(index) {
    if (!table) return;
    if (current && current.index === index && index !== null) return;
    if (!(await requestClose())) return;
    const parsed = read();
    if (!parsed.ok) return;
    let column;
    let isNew = index === null;
    if (isNew) {
      const added = addColumn(getText()); // only to find a free key and the standard column
      if (!added.ok) return void (await ask(problem(added), [{ id: "ok", label: text("dmOk") }]));
      column = parseTable(added.text).columns[added.index];
      index = parsed.columns.length;
    } else {
      column = parsed.columns[index];
      if (!column) return;
    }
    const base = fieldsOf(column);
    current = { index, base, column, isNew };
    panel.open({
      title: isNew ? text("colNewTitle") : text("colEditTitle", column.key),
      fields: base, isNew, onApply, onRemove, onClose: requestClose,
    });
    select(isNew ? null : index);
  }

  async function remove(index) {
    const parsed = read();
    if (!parsed.ok || !parsed.columns[index]) return;
    if (parsed.columns.length === 1) return void (await ask(text("colLast"), [{ id: "ok", label: text("dmOk") }]));
    const key = parsed.columns[index].key;
    const choice = await ask(text("colRemoveAsk", key), [{ id: "remove", label: text("colRemove") }, { id: "keep", label: text("cancel") }]);
    if (choice !== "remove") return;
    const result = removeColumn(getText(), index);
    if (!result.ok) return void (await ask(problem(result), [{ id: "ok", label: text("dmOk") }]));
    if (current) closeNow();
    sessions.removed(table.path, index);
    change(result.text);
  }

  async function move(index, delta) {
    if (!table) return;
    if (!(await requestClose())) return;
    const result = moveColumn(getText(), index, delta);
    if (!result.ok) return;
    sessions.moved(table.path, index, index + delta);
    change(result.text);
  }

  async function title() {
    if (!table) return;
    if (!(await requestClose())) return;
    const parsed = read();
    if (!parsed.ok) return;
    const answer = await prompt(text("colTitleAsk"), { ok: text("dmOk"), cancel: text("cancel"), value: parsed.title || "", check: () => ({ ok: true }) });
    if (answer === null) return;
    const result = setTitle(getText(), answer);
    if (result.ok) change(result.text);
  }

  return {
    // The table that is shown now (info: { path, columns }) or null (a file with an error, another kind of page).
    setTable(info) {
      if (!info) {
        if (current) closeNow();
        table = null;
        return;
      }
      if (current && (!table || info.path !== table.path)) closeNow();
      table = { path: info.path };
      follow(info);
    },
    edit: index => show(index),
    add: () => show(null),
    remove,
    move,
    title,
    // The page is gone (another tab): the panel goes without asking.
    drop() {
      table = null;
      if (current) closeNow();
    },
    isOpen: () => !!current,
  };
}
