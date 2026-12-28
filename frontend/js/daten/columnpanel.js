// daten/columnpanel.js: the window of one column of a table (the strip beside the list of the columns). Only the elements: what
// the fields mean is told by columnctl.js (open: onApply, onRemove, onClose). It looks like the form of a record (formpanel.js,
// the same strip and the same styles). Everything that comes from a file is put in with textContent / value, never as HTML.

import { TYPES } from "./model.js";

const make = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
};

// Which fields belong to which type of column (the others are hidden; their values are dropped when the column is made).
const ONLY = {
  choices: ["choice"],
  min: ["number"], max: ["number"], integer: ["number"],
  required: TYPES.filter(type => type !== "bool"),
};

// create(host, text): host is the element (an <aside>) that holds the panel; text(key, ...args) gives the texts of the user
// interface (i18n.js: t). Returns { open, close, isOpen, fields, showErrors, showMessage, busy }.
export function create(host, text) {
  let controls = new Map(); // name → { row, element, error }
  let callbacks = null;
  let message = null;
  let buttons = {};
  let working = false;

  const isOpen = () => !host.hidden;

  function close() {
    host.hidden = true;
    host.replaceChildren();
    controls = new Map();
    callbacks = null;
  }

  // The value of each field: a text, or true / false for a box.
  function fields() {
    const out = {};
    for (const [name, control] of controls) out[name] = control.element.type === "checkbox" ? control.element.checked : control.element.value;
    return out;
  }

  // errors: { name: sentence } → each under its field; the first field that is shown gets the focus.
  function showErrors(errors) {
    let first = null;
    for (const [name, control] of controls) {
      const sentence = errors[name] || "";
      control.error.textContent = sentence;
      control.error.hidden = !sentence;
      control.element.toggleAttribute("aria-invalid", !!sentence);
      if (sentence && !first && !control.row.hidden) first = control.element;
    }
    if (first) first.focus();
  }

  function showMessage(sentence) {
    if (!message) return;
    message.textContent = sentence || "";
    message.hidden = !sentence;
  }

  function busy(value) {
    working = value;
    for (const button of Object.values(buttons)) if (button) button.disabled = value;
  }

  // The fields that belong to the type are shown; the default value of a column of bool is a box, of the others a text.
  function arrange() {
    const type = controls.get("type").element.value;
    for (const [name, allowed] of Object.entries(ONLY)) {
      const control = controls.get(name);
      if (control) control.row.hidden = !allowed.includes(type);
    }
    controls.get("default").row.hidden = type === "bool";
    controls.get("defaultBool").row.hidden = type !== "bool";
  }

  // fields() as the controller needs it: the default value is the box for bool, the text for the others.
  const values = () => {
    const all = fields();
    const { defaultBool, ...rest } = all;
    return { ...rest, default: all.type === "bool" ? defaultBool : all.default };
  };

  const apply = async () => {
    if (!working && callbacks) await callbacks.onApply(values());
  };

  // open({ title, fields, isNew, onApply(fields), onRemove(), onClose() }): the form of a column; fields: see columns.js fieldsOf.
  function open(options) {
    host.replaceChildren();
    controls = new Map();
    callbacks = options;
    working = false;
    const value = options.fields;

    const head = make("div", "frm-head");
    head.append(make("h2", "frm-title", options.title));
    const closeButton = make("button", "frm-x", "×");
    closeButton.type = "button";
    closeButton.title = text("frmClose");
    closeButton.setAttribute("aria-label", text("frmClose"));
    closeButton.addEventListener("click", () => options.onClose());
    head.append(closeButton);

    const body = make("div", "frm-body");
    // add(name, label, element, hint, kind): the row of a field
    const add = (name, labelText, element, hint, boxed = false) => {
      const row = make("div", "frm-field");
      const label = make("label", "frm-label", labelText);
      element.id = `col-${name}`;
      element.name = name;
      label.htmlFor = element.id;
      element.spellcheck = false;
      const error = make("div", "frm-err");
      error.hidden = true;
      error.setAttribute("role", "alert");
      controls.set(name, { row, element, error });
      if (boxed) {
        row.classList.add("frm-bool");
        row.append(element, label);
      } else row.append(label, element);
      if (hint) row.append(make("div", "frm-hint", hint));
      row.append(error);
      body.append(row);
      return element;
    };
    const input = (name, labelText, hint) => {
      const element = make("input");
      element.type = "text";
      element.value = value[name];
      return add(name, labelText, element, hint);
    };
    const area = (name, labelText, rows, hint) => {
      const element = make("textarea");
      element.rows = rows;
      element.value = value[name];
      return add(name, labelText, element, hint);
    };
    const box = (name, labelText, checked, hint) => {
      const element = make("input");
      element.type = "checkbox";
      element.checked = checked === true;
      return add(name, labelText, element, hint, true);
    };

    input("key", text("colKey"), text("colKeyHint"));
    input("label", text("colLabel"), text("colLabelHint"));
    const select = make("select");
    for (const type of TYPES) select.append(new Option(text("colType_" + type), type));
    select.value = value.type;
    add("type", text("colType"), select, "");
    box("required", text("colRequired"), value.required);
    area("default", text("colDefault"), 2, text("colDefaultHint"));
    box("defaultBool", text("colDefault"), value.type === "bool" && value.default === true);
    area("choices", text("colChoices"), 5, text("frmListHint"));
    input("min", text("colMin"));
    input("max", text("colMax"));
    box("integer", text("colInteger"), value.integer);
    input("hint", text("colHint"), text("colHintHint"));
    select.addEventListener("change", arrange);
    arrange();

    message = make("div", "frm-msg");
    message.hidden = true;
    message.setAttribute("role", "alert");

    const foot = make("div", "frm-foot");
    buttons = {};
    buttons.apply = make("button", "frm-save", text("colApply"));
    buttons.apply.type = "button";
    buttons.apply.title = text("colApplyTitle");
    buttons.apply.addEventListener("click", () => apply());
    buttons.cancel = make("button", "", text("cancel"));
    buttons.cancel.type = "button";
    buttons.cancel.addEventListener("click", () => options.onClose());
    foot.append(buttons.apply, buttons.cancel);
    if (!options.isNew) {
      buttons.remove = make("button", "frm-delete", text("colRemove"));
      buttons.remove.type = "button";
      buttons.remove.addEventListener("click", () => {
        if (!working) options.onRemove();
      });
      foot.append(make("span", "frm-space"), buttons.remove);
    }

    host.append(head, body, message, foot);
    host.hidden = false;
    // Keys: Esc closes; Enter in a one-line field and Ctrl/Cmd+Enter apply (Ctrl+S saves the tab, as everywhere).
    host.onkeydown = event => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        options.onClose();
      } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey || event.target.tagName === "INPUT" && event.target.type === "text")) {
        event.preventDefault();
        event.stopPropagation();
        apply();
      }
    };
    controls.get("key").element.focus();
    controls.get("key").element.select();
  }

  return { open, close, isOpen, fields: values, showErrors, showMessage, busy };
}
