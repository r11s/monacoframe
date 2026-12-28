// daten/pkgdialog.js: the dialog for packages (export: which tables; import: what to do with each table, query ...).
// choose(spec) gives a promise of the state or null (cancelled). Built with createElement and textContent, no HTML
// of the package or the project is ever put into the page as markup.
//
// spec = { title, text, field: { label, value, placeholder } | null,
//          rows: [{ id, kind: "check" | "action", label, detail, sub, warn: [text], off,
//                   checked, disabled,                       (check)
//                   actions: [{ id, label }], action, name }], (action: a choice, "rename" shows a field for the new name)
//          options: [{ id, label, checked }], ok, cancel,
//          validate(state) → { ok, problem, rows: { id: text } } }  (optional: checked at every change)
// state = { field, rows: { id: { checked, action, name } }, options: { id: boolean } }

const dialog = document.getElementById("pkg");
const title = document.getElementById("pkg-title");
const text = document.getElementById("pkg-text");
const fieldRow = document.getElementById("pkg-field-row");
const fieldLabel = document.getElementById("pkg-field-label");
const field = document.getElementById("pkg-field");
const list = document.getElementById("pkg-rows");
const optionBox = document.getElementById("pkg-options");
const problem = document.getElementById("pkg-problem");
const buttons = document.getElementById("pkg-buttons");

const el = (tag, className, content) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
};

export function choose(spec) {
  title.textContent = spec.title || "";
  text.textContent = spec.text || "";
  text.hidden = !spec.text;
  fieldRow.hidden = !spec.field;
  if (spec.field) {
    fieldLabel.textContent = spec.field.label || "";
    field.value = spec.field.value || "";
    field.placeholder = spec.field.placeholder || "";
  }
  list.replaceChildren();
  optionBox.replaceChildren();
  problem.hidden = true;
  buttons.replaceChildren();

  const state = { field: spec.field ? field.value : "", rows: {}, options: {} };
  const errorNodes = new Map();
  let update = () => {};   // set below: the rows call it when something changes

  for (const row of spec.rows || []) {
    const entry = { checked: !!row.checked, action: row.action, name: row.name || "" };
    state.rows[row.id] = entry;
    const node = el("div", "pkg-row" + (row.off ? " pkg-off" : ""));
    node.dataset.id = row.id;
    if (row.kind === "check") {
      const label = el("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = entry.checked;
      box.disabled = !!row.disabled;
      box.addEventListener("change", () => { entry.checked = box.checked; update(); });
      label.append(box, el("span", "pkg-label", row.label));
      node.append(label);
    } else {
      node.append(el("span", "pkg-label", row.label));
      const select = document.createElement("select");
      select.disabled = row.actions.length < 2;
      for (const action of row.actions) {
        const option = document.createElement("option");
        option.value = action.id;
        option.textContent = action.label;
        select.append(option);
      }
      select.value = entry.action;
      const name = document.createElement("input");
      name.type = "text";
      name.spellcheck = false;
      name.autocomplete = "off";
      name.value = entry.name;
      name.placeholder = row.namePlaceholder || "";
      name.hidden = entry.action !== "rename";
      select.addEventListener("change", () => {
        entry.action = select.value;
        name.hidden = entry.action !== "rename";
        if (!name.hidden) name.focus();
        update();
      });
      name.addEventListener("input", () => { entry.name = name.value; update(); });
      node.append(select, name);
    }
    if (row.detail) node.append(el("span", "pkg-detail", row.detail));
    if (row.sub) node.append(el("span", "pkg-sub", row.sub));
    for (const warn of row.warn || []) node.append(el("span", "pkg-warn", "⚠ " + warn));
    const error = el("span", "pkg-error");
    error.hidden = true;
    errorNodes.set(row.id, error);
    node.append(error);
    list.append(node);
  }

  for (const option of spec.options || []) {
    const label = el("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = !!option.checked;
    state.options[option.id] = box.checked;
    box.addEventListener("change", () => { state.options[option.id] = box.checked; update(); });
    label.append(box, el("span", "", option.label));
    optionBox.append(label);
  }

  return new Promise(resolve => {
    const ok = el("button", "", spec.ok);
    ok.type = "button";
    const cancel = el("button", "", spec.cancel);
    cancel.type = "button";
    buttons.append(ok, cancel);

    update = () => {
      state.field = field.value;
      const verdict = spec.validate ? spec.validate(state) : { ok: true };
      for (const [id, node] of errorNodes) {
        const message = verdict.rows && verdict.rows[id];
        node.hidden = !message;
        node.textContent = message || "";
      }
      problem.hidden = !verdict.problem;
      problem.textContent = verdict.problem || "";
      ok.disabled = !verdict.ok;
    };
    const finish = value => {
      dialog.removeEventListener("cancel", onCancel);
      field.removeEventListener("input", update);
      dialog.close();
      resolve(value);
    };
    const onCancel = event => {
      event.preventDefault();
      finish(null);
    };
    ok.addEventListener("click", () => { update(); if (!ok.disabled) finish(structuredClone(state)); });
    cancel.addEventListener("click", () => finish(null));
    field.addEventListener("input", update);
    dialog.addEventListener("cancel", onCancel);
    update();
    dialog.showModal();
    (spec.field ? field : ok.disabled ? cancel : ok).focus();
  });
}
