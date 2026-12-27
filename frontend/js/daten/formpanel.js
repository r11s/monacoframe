// daten/formpanel.js: the window of the form of one record (the strip beside the list). Only the elements: what
// a field is, what the buttons do is told by formctl.js (open: onSave, onDelete, onClose).
// Everything that comes from a file is put in with textContent / value, never as HTML.

import { today } from "./form.js";

const make = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
};

// create(host, text): host is the element (an <aside>) that holds the panel; text(key, ...args) gives the texts
// of the user interface (i18n.js: t). Returns { open, close, isOpen, fields, showErrors, showMessage, busy, focus }.
export function create(host, text) {
  let controls = new Map(); // key → { column, element, error }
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
    for (const [key, control] of controls) {
      out[key] = control.element.type === "checkbox" ? control.element.checked : control.element.value;
    }
    return out;
  }

  // errors: { key: sentence } → each under its field; the first field gets the focus.
  function showErrors(errors) {
    let first = null;
    for (const [key, control] of controls) {
      const sentence = errors[key] || "";
      control.error.textContent = sentence;
      control.error.hidden = !sentence;
      control.element.toggleAttribute("aria-invalid", !!sentence);
      if (sentence && !first) first = control.element;
    }
    if (first) first.focus();
  }

  function showMessage(sentence) {
    if (!message) return;
    message.textContent = sentence || "";
    message.hidden = !sentence;
  }

  // While the file is written: the buttons wait.
  function busy(value) {
    working = value;
    for (const button of Object.values(buttons)) if (button) button.disabled = value;
  }

  const save = async () => {
    if (!working && callbacks) await callbacks.onSave(fields());
  };

  // open({ title, columns, fields, isNew, warnings, onSave(fields), onDelete(), onClose() }): the form for the columns,
  // with the values in fields ({ key: text | boolean }). warnings: { key: sentence } of the record as it is in the file.
  function open(options) {
    host.replaceChildren();
    controls = new Map();
    callbacks = options;
    working = false;

    const head = make("div", "frm-head");
    head.append(make("h2", "frm-title", options.title));
    const closeButton = make("button", "frm-x", "×");
    closeButton.type = "button";
    closeButton.title = text("frmClose");
    closeButton.setAttribute("aria-label", text("frmClose"));
    closeButton.addEventListener("click", () => options.onClose());
    head.append(closeButton);

    const body = make("div", "frm-body");
    for (const column of options.columns) {
      const id = `frm-${column.key}`;
      const row = make("div", "frm-field");
      const label = make("label", "frm-label", column.label || column.key);
      label.htmlFor = id;
      if (column.required && column.type !== "bool") label.append(make("span", "frm-req", " *"));
      let element;
      const value = options.fields[column.key];
      switch (column.type) {
        case "longtext":
        case "list": {
          element = make("textarea");
          element.rows = column.type === "longtext" ? 5 : 3;
          element.value = value;
          break;
        }
        case "bool": {
          element = make("input");
          element.type = "checkbox";
          element.checked = value === true;
          break;
        }
        case "choice": {
          element = make("select");
          element.append(new Option("", ""));
          const choices = column.choices.slice();
          if (value !== "" && !choices.includes(value)) choices.push(value); // a value that the table does not know is shown
          for (const choice of choices) element.append(new Option(choice, choice));
          element.value = value;
          break;
        }
        default: {
          element = make("input");
          element.type = "text";
          if (column.type === "number") element.inputMode = "decimal";
          if (column.type === "date") element.placeholder = text("frmDatePlaceholder");
          element.value = value;
        }
      }
      element.id = id;
      element.name = column.key;
      element.spellcheck = false;
      const error = make("div", "frm-err");
      error.hidden = true;
      error.setAttribute("role", "alert");
      controls.set(column.key, { column, element, error });
      if (column.type === "bool") {
        row.classList.add("frm-bool");
        row.append(element, label);
      } else if (column.type === "date") {
        const line = make("div", "frm-line");
        const todayButton = make("button", "frm-today", text("frmToday"));
        todayButton.type = "button";
        todayButton.addEventListener("click", () => {
          element.value = today();
          element.focus();
        });
        line.append(element, todayButton);
        row.append(label, line);
      } else {
        row.append(label, element);
      }
      if (column.type === "list") row.append(make("div", "frm-hint", text("frmListHint")));
      if (column.hint) row.append(make("div", "frm-hint", column.hint));
      row.append(error);
      body.append(row);
    }

    message = make("div", "frm-msg");
    message.hidden = true;
    message.setAttribute("role", "alert");

    const foot = make("div", "frm-foot");
    buttons = {};
    buttons.save = make("button", "frm-save", text("frmSave"));
    buttons.save.type = "button";
    buttons.save.title = text("frmSaveTitle");
    buttons.save.addEventListener("click", () => save());
    buttons.cancel = make("button", "", text("cancel"));
    buttons.cancel.type = "button";
    buttons.cancel.addEventListener("click", () => options.onClose());
    foot.append(buttons.save, buttons.cancel);
    if (!options.isNew) {
      buttons.remove = make("button", "frm-delete", text("frmDelete"));
      buttons.remove.type = "button";
      buttons.remove.addEventListener("click", () => {
        if (!working) options.onDelete();
      });
      foot.append(make("span", "frm-space"), buttons.remove);
    }

    host.append(head, body, message, foot);
    host.hidden = false;

    // The warnings of the record in the file, under the fields (only until the person saves).
    showErrors0(options.warnings || {});
    // Keys: Esc closes, Ctrl/Cmd+S and Ctrl/Cmd+Enter save (the program's own Ctrl+S would save the tab).
    host.onkeydown = event => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        options.onClose();
      } else if ((event.ctrlKey || event.metaKey) && (event.key === "s" || event.key === "Enter")) {
        event.preventDefault();
        event.stopPropagation();
        save();
      }
    };
    // The first field gets the focus (not a box: Space would switch it).
    const firstText = [...controls.values()].find(control => control.element.type !== "checkbox");
    if (firstText) firstText.element.focus();
  }

  // The warnings are shown without moving the focus.
  function showErrors0(errors) {
    for (const [key, control] of controls) {
      const sentence = errors[key] || "";
      control.error.textContent = sentence;
      control.error.hidden = !sentence;
    }
  }

  return { open, close, isOpen, fields, showErrors, showMessage, busy, focus: () => host.querySelector("input, textarea, select")?.focus() };
}
