// settings.js: the settings of the user and their dialog. The settings are one
// object; Go keeps it as JSON in settings.json (backend.js). Every change is
// told to the listener at once (app.js applies and saves it).

import { t } from "./i18n.js";

// The settings: key, kind and what is allowed. Anything else in the file is
// ignored, a wrong value is replaced by the default.
export const schema = [
  { key: "theme", kind: "select", options: ["system", "light", "dark"], value: "system" },
  { key: "language", kind: "select", options: ["auto", "de", "en"], value: "auto" },
  { key: "fontSize", kind: "number", min: 8, max: 40, value: 14 },
  { key: "tabSize", kind: "number", min: 1, max: 8, value: 4 },
  { key: "insertSpaces", kind: "bool", value: true },
  { key: "detectIndentation", kind: "bool", value: true },
  { key: "wordWrap", kind: "select", options: ["off", "on"], value: "off" },
  { key: "minimap", kind: "bool", value: true },
  { key: "renderWhitespace", kind: "select", options: ["none", "selection", "all"], value: "selection" },
];

export const defaults = Object.fromEntries(schema.map(item => [item.key, item.value]));

// normalize makes a complete, valid settings object out of anything.
export function normalize(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const result = {};
  for (const item of schema) {
    const value = source[item.key];
    if (item.kind === "bool") {
      result[item.key] = typeof value === "boolean" ? value : item.value;
    } else if (item.kind === "select") {
      result[item.key] = item.options.includes(value) ? value : item.value;
    } else {
      // Only a number, or a text that is a number ("18"); not true, [], "" or "  ".
      const given = typeof value === "number" ? value
        : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
      const number = Math.round(given);
      result[item.key] = Number.isFinite(number) ? Math.min(item.max, Math.max(item.min, number)) : item.value;
    }
  }
  return result;
}

let current = { ...defaults };
let listener = () => {};

export const get = () => current;

// load takes the JSON text from the file ("" or damaged: the defaults).
export function load(json) {
  let raw = null;
  try { raw = json ? JSON.parse(json) : null; } catch { /* damaged: defaults */ }
  current = normalize(raw);
  return current;
}

// update changes some settings from outside the dialog (the menus): { fontSize: 16 }.
export function update(patch) {
  change({ ...current, ...patch });
}

// init: onChange(settings) is called after every change in the dialog.
export function init(onChange) {
  listener = onChange;
}

function change(next) {
  current = normalize(next);
  listener(current);
}

// --- The dialog ---

// open builds the dialog (in the language that is set now) and shows it.
export function open() {
  const dialog = document.getElementById("settings");
  texts();
  build();
  if (!dialog.open) dialog.showModal();
}

// retranslate writes the dialog again after the language was changed.
export function retranslate() {
  if (document.getElementById("settings").open) {
    texts();
    build();
  }
}

function texts() {
  const dialog = document.getElementById("settings");
  document.getElementById("settings-title").textContent = t("settingsTitle");
  document.getElementById("settings-note").textContent = t("settingsNote");
  const reset = document.getElementById("settings-reset");
  const close = document.getElementById("settings-close");
  reset.textContent = t("reset");
  close.textContent = t("close");
  reset.onclick = () => { change({ ...defaults }); texts(); build(); };
  close.onclick = () => dialog.close();
}

function build() {
  const form = document.getElementById("settings-form");
  form.replaceChildren();
  for (const item of schema) {
    const id = "set-" + item.key;
    const label = document.createElement("label");
    label.htmlFor = id;
    label.textContent = t("set_" + item.key);

    let control;
    if (item.kind === "select") {
      control = document.createElement("select");
      for (const option of item.options) {
        const element = document.createElement("option");
        element.value = option;
        element.textContent = t(`opt_${item.key}_${option}`);
        control.append(element);
      }
      control.value = current[item.key];
      control.addEventListener("change", () => change({ ...current, [item.key]: control.value }));
    } else if (item.kind === "bool") {
      control = document.createElement("input");
      control.type = "checkbox";
      control.checked = current[item.key];
      control.addEventListener("change", () => change({ ...current, [item.key]: control.checked }));
    } else {
      control = document.createElement("input");
      control.type = "number";
      control.min = item.min;
      control.max = item.max;
      control.value = current[item.key];
      control.addEventListener("change", () => {
        change({ ...current, [item.key]: control.value });
        control.value = current[item.key]; // shows the value that was kept
      });
    }
    control.id = id;
    form.append(label, control);
  }
}
