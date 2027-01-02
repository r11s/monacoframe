// settings.js: the settings of the user and their page. The settings are one
// object; Go keeps it as JSON in settings.json (backend.js). Every change is
// told to the listener at once (appsettings.js applies and saves it).
//
// The page is like the settings of VS Code: it lies over the editor, with its own
// tab. At the top a search box, at the left the categories, then each setting with
// its title, a short explanation and its control. A setting that differs from the
// default is marked and can be taken back.

import { clamp } from "../clamp.js";
import { t } from "../i18n.js";
import { ids, schemeById, nameOf, standard } from "./schemes.js";
import { fontNames, validFont } from "./fonts.js";

// The name of a color scheme in the list: a scheme of the user says what kind of file it is.
function schemeLabel(id) {
  const scheme = schemeById(id);
  return scheme?.own ? `${scheme.name} (${scheme.own.kind})` : nameOf(id);
}

// The categories of the page, in the order they are shown (texts: cat_<name>).
export const categories = ["general", "editor"];

// The settings: key, category, kind and what is allowed. Anything else in the
// file is ignored, a wrong value is replaced by the default.
// Texts: set_<key> (title), d_<key> (explanation), opt_<key>_<option>.
export const schema = [
  { key: "theme", cat: "general", kind: "select", options: ["system", "light", "dark"], value: "system" },
  // The color schemes (schemes.js): one for the light look, one for the dark look. label: the
  // names are the names of the schemes, not texts of i18n.js. The options are asked every time:
  // the schemes of the user (ownschemes.js) come and go.
  { key: "schemeLight", cat: "general", kind: "select", get options() { return ids("light"); }, value: standard, label: schemeLabel },
  { key: "schemeDark", cat: "general", kind: "select", get options() { return ids("dark"); }, value: standard, label: schemeLabel },
  { key: "language", cat: "general", kind: "select", options: ["auto", "de", "en"], value: "auto" },
  // Which windows come back at the start: all that were open, the one used last, none (internal/app/launch.go reads it).
  { key: "restoreWindows", cat: "general", kind: "select", options: ["all", "last", "none"], value: "all" },
  { key: "fontSize", cat: "editor", kind: "number", min: 8, max: 40, value: 14 },
  // A font of the list or an own name (fonts.js); empty: the default fonts.
  { key: "fontFamily", cat: "editor", kind: "font", value: "" },
  // The distance of the lines in percent of the font size (a line of 14 px at 150 is 21 px high).
  { key: "lineHeight", cat: "editor", kind: "number", min: 100, max: 250, step: 5, value: 150 },
  { key: "tabSize", cat: "editor", kind: "number", min: 1, max: 8, value: 4 },
  { key: "insertSpaces", cat: "editor", kind: "bool", value: true },
  { key: "detectIndentation", cat: "editor", kind: "bool", value: true },
  { key: "wordWrap", cat: "editor", kind: "select", options: ["off", "on"], value: "off" },
  { key: "minimap", cat: "editor", kind: "bool", value: true },
  { key: "scrollbar", cat: "editor", kind: "bool", value: true },
  { key: "vimColoring", cat: "editor", kind: "bool", value: true },
  { key: "renderWhitespace", cat: "editor", kind: "select", options: ["none", "selection", "all"], value: "selection" },
];

function defaultValues() {
  const values = {};
  for (const item of schema) values[item.key] = item.value;
  return values;
}

export const defaults = defaultValues();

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
    } else if (item.kind === "font") {
      const name = typeof value === "string" ? value.trim() : "";
      result[item.key] = validFont(name) ? name : item.value;
    } else {
      // Only a number, or a text that is a number ("18"); not true, [], "" or "  ".
      const given = typeof value === "number" ? value
        : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
      const number = Math.round(given);
      result[item.key] = Number.isFinite(number) ? clamp(number, item.min, item.max) : item.value;
    }
  }
  return result;
}

let current = { ...defaults };
function nobody() {}

let listener = nobody;
let visibleListener = nobody;

export function get() {
  return current;
}

// load takes the JSON text from the file ("" or damaged: the defaults).
export function load(json) {
  let raw = null;
  try { raw = json ? JSON.parse(json) : null; } catch { /* damaged: defaults */ }
  current = normalize(raw);
  return current;
}

// adopt takes settings that another window has saved (the JSON text of the file): shown on the page
// and returned, not told to the listener, which would keep them again. false: nothing is different.
export function adopt(json) {
  const before = JSON.stringify(current);
  load(json);
  if (JSON.stringify(current) === before) return false;
  refresh();
  return true;
}

// update changes some settings from outside the dialog (the menus): { fontSize: 16 }.
export function update(patch) {
  change({ ...current, ...patch });
}

// init: onChange(settings) is called after every change on the page or in the menus.
// onVisible(shown) is called when the page is shown or hidden (the tab bar, the focus).
export function init(onChange, onVisible) {
  listener = onChange;
  visibleListener = onVisible || nobody;
  // Esc closes the page, wherever the focus is on it.
  document.getElementById("settings").addEventListener("keydown", onEscape);
}

function onEscape(event) {
  if (event.key === "Escape" && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    close();
  }
}

function change(next) {
  current = normalize(next);
  listener(current);
  refresh();
}

// --- The page ---

function element(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

let shown = false;
let rows = [];     // { item, root, control, reset, haystack }
let search = null;
let list = null;
let empty = null;

export function visible() {
  return shown;
}

// The label of an entry of the list of fonts.
function fontLabel(value, own) {
  if (value === "") return t("fontDefault");
  if (value === "monospace") return t("fontSystem");
  if (value === own) return t("fontCustom");
  return value;
}

// One setting: title, button to take it back, explanation and control.
function buildRow(item) {
  const root = element("div", "set");
  root.dataset.key = item.key;
  const headline = element("div", "set-head");
  headline.append(element("span", "set-title", t(`set_${item.key}`)));
  const reset = element("button", "set-reset", t("settingsReset"));
  reset.type = "button";
  reset.title = t("settingsResetTitle");
  reset.hidden = true;
  function onReset() {
    change({ ...current, [item.key]: item.value });
  }
  reset.addEventListener("click", onReset);
  headline.append(reset);
  root.append(headline);

  const description = t(`d_${item.key}`);
  const id = `set-${item.key}`;
  let control;
  let after = []; // more elements below the control
  let show = null; // sets the controls of a setting that has more than one
  let words = "";
  if (item.kind === "bool") {
    const label = element("label", "set-flag");
    control = element("input");
    control.type = "checkbox";
    label.append(control, element("span", "", description));
    function onToggle() {
      change({ ...current, [item.key]: control.checked });
    }
    control.addEventListener("change", onToggle);
    root.append(label);
  } else {
    root.append(element("p", "set-desc", description));
    if (item.kind === "select") {
      control = element("select");
      for (const option of item.options) {
        const optionNode = element("option", "", item.label ? item.label(option) : t(`opt_${item.key}_${option}`));
        optionNode.value = option;
        control.append(optionNode);
        words = `${words} ${optionNode.textContent}`;
      }
      function onSelect() {
        change({ ...current, [item.key]: control.value });
      }
      control.addEventListener("change", onSelect);
    } else if (item.kind === "font") {
      // A list of fonts, ending with "Custom ...": then a field for any name. A name that is not in
      // the list (also from the settings file) shows there.
      const options = ["", ...fontNames, "monospace"];
      const own = "__own__";
      let ownMode = false; // "Custom ..." was chosen, the name follows
      control = element("select");
      for (const value of [...options, own]) {
        const text = fontLabel(value, own);
        const optionNode = element("option", "", text);
        optionNode.value = value;
        control.append(optionNode);
        words = `${words} ${text}`;
      }
      const custom = element("input", "set-custom");
      custom.type = "text";
      custom.spellcheck = false;
      custom.autocomplete = "off";
      custom.placeholder = t("fontCustomName");
      custom.setAttribute("aria-label", t("fontCustomName"));
      custom.hidden = true;
      const problem = element("p", "set-error", t("fontInvalid"));
      problem.hidden = true;
      // A font from the list is used at once; the entry for an own font shows the field for its name.
      function onFont() {
        problem.hidden = true;
        if (control.value === own) {
          ownMode = true;
          custom.hidden = false;
          custom.focus();
          return;
        }
        ownMode = false;
        change({ ...current, [item.key]: control.value });
      }
      control.addEventListener("change", onFont);
      // The name is checked and saved when the field is left or Enter is pressed.
      function onCustomName() {
        const name = custom.value.trim();
        problem.hidden = !name || validFont(name);
        if (!problem.hidden) return;
        ownMode = false;
        change({ ...current, [item.key]: name });
      }
      custom.addEventListener("change", onCustomName);
      after = [custom, problem];
      function showFont(value) {
        const known = options.includes(value);
        const showOwn = ownMode || !known;
        control.value = showOwn ? own : value;
        custom.hidden = !showOwn;
        if (document.activeElement !== custom) custom.value = known ? "" : value;
      }
      show = showFont;
    } else {
      control = element("input");
      control.type = "number";
      control.min = item.min;
      control.max = item.max;
      if (item.step) control.step = item.step;
      function onNumber() {
        change({ ...current, [item.key]: control.value });
      }
      control.addEventListener("change", onNumber);
    }
    root.append(control, ...after);
  }
  control.id = id;
  return { item, root, control, show, reset, haystack: [t(`set_${item.key}`), description, words].join(" ").toLowerCase() };
}

// The values of the controls, and the marks of the settings that are changed.
function refresh() {
  if (!shown) return;
  for (const row of rows) {
    const value = current[row.item.key];
    if (row.show) row.show(value);
    else if (row.item.kind === "bool") row.control.checked = value;
    else row.control.value = value;
    const changed = value !== row.item.value;
    row.root.classList.toggle("changed", changed);
    row.reset.hidden = !changed;
  }
  const all = document.getElementById("settings-reset");
  if (all) all.disabled = allAreDefault();
}

function allAreDefault() {
  for (const row of rows) if (current[row.item.key] !== row.item.value) return false;
  return true;
}

// The words of a text, without the blanks between them.
function wordsOf(text) {
  const words = [];
  for (const word of text.split(/\s+/)) if (word) words.push(word);
  return words;
}

function hasAll(haystack, words) {
  for (const word of words) if (!haystack.includes(word)) return false;
  return true;
}

// Is a setting of the category shown?
function anyShown(cat) {
  for (const row of rows) if (row.item.cat === cat && !row.root.hidden) return true;
  return false;
}

// Only the settings that contain all the words of the search box are shown.
function filter() {
  const words = wordsOf(search.value.toLowerCase());
  let count = 0;
  for (const row of rows) {
    row.root.hidden = !hasAll(row.haystack, words);
    if (!row.root.hidden) count++;
  }
  for (const head of list.querySelectorAll(".settings-cat")) head.hidden = !anyShown(head.dataset.cat);
  empty.hidden = count > 0;
}

function onResetAll() {
  change({ ...defaults });
}

// The page is built anew, also after a change of the language.
function build() {
  const panel = document.getElementById("settings");
  const before = search ? search.value : "";
  const focused = panel.contains(document.activeElement) ? document.activeElement.id : "";

  const top = element("div", "settings-top");
  search = element("input");
  search.id = "settings-search";
  search.type = "search";
  search.spellcheck = false;
  search.placeholder = t("settingsSearch");
  search.setAttribute("aria-label", t("settingsSearch"));
  search.addEventListener("input", filter);
  const all = element("button", "", t("settingsResetAll"));
  all.id = "settings-reset";
  all.type = "button";
  all.addEventListener("click", onResetAll);
  top.append(search, all);

  rows = [];
  for (const item of schema) rows.push(buildRow(item));
  const inner = element("div", "settings-inner");
  const nav = element("nav", "settings-nav");
  for (const cat of categories) {
    const head = element("h2", "settings-cat", t(`cat_${cat}`));
    head.dataset.cat = cat;
    const roots = [];
    for (const row of rows) if (row.item.cat === cat) roots.push(row.root);
    inner.append(head, ...roots);
    const button = element("button", "", t(`cat_${cat}`));
    button.type = "button";
    function onNav() {
      head.scrollIntoView({ block: "start" });
    }
    button.addEventListener("click", onNav);
    nav.append(button);
  }
  empty = element("p", "settings-empty", t("settingsNoResults"));
  empty.hidden = true;
  inner.append(empty, element("p", "settings-note", t("settingsNote")));
  list = element("div", "settings-list");
  list.append(inner);
  const body = element("div", "settings-body");
  body.append(nav, list);
  panel.replaceChildren(top, body);
  panel.setAttribute("aria-label", t("settingsTitle"));
  search.value = before;
  refresh();
  filter();
  if (focused) document.getElementById(focused)?.focus();
}

// open shows the page (Ctrl+,). If it is shown already, the search box gets the focus.
export function open() {
  const panel = document.getElementById("settings");
  if (!shown) {
    shown = true;
    build();
    panel.hidden = false;
    visibleListener(true);
  }
  search.focus();
  search.select();
}

export function close() {
  if (!shown) return;
  shown = false;
  document.getElementById("settings").hidden = true;
  visibleListener(false);
}

// retranslate writes the page again after the language was changed.
export function retranslate() {
  if (shown) build();
}
