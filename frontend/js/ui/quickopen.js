// quickopen.js: Quick Open (Ctrl+P). A small window with a text field: the
// files of the folder, found while typing (fuzzy.js). Enter opens the chosen file.

import { clamp } from "../clamp.js";
import { search } from "./fuzzy.js";
import { t } from "../i18n.js";

const MAX_SHOWN = 50;

const dialog = document.getElementById("quick");
const input = document.getElementById("quick-input");
const list = document.getElementById("quick-list");
const note = document.getElementById("quick-note");
const hint = document.getElementById("quick-hint");

let files = [];     // all paths, relative to the folder
let recent = [];    // paths to show first while the field is empty
let shown = [];     // [{ path, indexes }] in the list
let selected = 0;
// Before open: nothing is chosen.
function noChoice() {}

let choose = noChoice;
let message = "";   // shown instead of the list (loading, error)

// open(options): options.files is a promise for { files, cut, err, detail }
// (Go: ListFiles), options.recent a list of paths (the open tabs), options.choose(path)
// is called with the path of the chosen file.
export function open(options) {
  files = [];
  recent = options.recent;
  choose = options.choose;
  message = t("quickLoading");
  note.textContent = "";
  input.value = "";
  input.placeholder = t("quickPlaceholder");
  hint.textContent = t("quickHint");
  render();
  dialog.showModal();
  input.focus();

  waitForFiles(options.files);
}

// The list of files arrives (when the window is still open, it is shown).
async function waitForFiles(promise) {
  const result = await promise;
  if (!dialog.open) return;
  if (result.err) {
    message = t("quickError", result.detail || result.err);
  } else {
    files = result.files;
    message = "";
    if (result.cut) note.textContent = t("quickCut", files.length);
  }
  render();
}

// What the list shows: the search, or with an empty field the open files first.
function compute() {
  const query = input.value;
  if (query.trim()) return search(query, files, MAX_SHOWN);
  const inList = new Set(files);
  const first = [];
  for (const path of recent) {
    if (inList.has(path)) first.push(path);
  }
  const known = new Set(first);
  const room = MAX_SHOWN - first.length;
  const rest = [];
  for (const path of files) {
    if (rest.length >= room) break;
    if (!known.has(path)) rest.push(path);
  }
  const result = [];
  for (const path of [...first, ...rest]) {
    if (result.length >= MAX_SHOWN) break;
    result.push({ path, indexes: [] });
  }
  return result;
}

// Fills the list with the matches, or with one line that says why there is none, and marks the chosen line.
function render() {
  list.replaceChildren();
  shown = message ? [] : compute();
  selected = clamp(selected, 0, shown.length - 1);
  if (message || shown.length === 0) {
    const item = document.createElement("li");
    item.className = "quick-empty";
    item.textContent = message || t("quickNone");
    list.append(item);
    return;
  }
  for (let index = 0; index < shown.length; index++) list.append(row(shown[index], index));
  mark();
}

// One line: the name of the file, behind it its folder (dimmed). The letters
// that matched the query are marked.
function row(entry, index) {
  const item = document.createElement("li");
  const cut = entry.path.lastIndexOf("/") + 1;
  const name = document.createElement("span");
  name.className = "quick-name";
  const folder = document.createElement("span");
  folder.className = "quick-folder";
  fill(name, entry.path.slice(cut), entry.indexes, cut);
  fill(folder, entry.path.slice(0, Math.max(0, cut - 1)), entry.indexes, 0);
  item.append(name, folder);
  item.title = entry.path;
  function onClick() {
    pick(index);
  }
  item.addEventListener("click", onClick);
  return item;
}

// Writes `text` into `element`; letters whose position in the path (offset +
// position in the text) is in `indexes` are marked.
function fill(element, text, indexes, offset) {
  const wanted = new Set(indexes);
  let plain = "";
  function flush() {
    if (plain) element.append(document.createTextNode(plain));
    plain = "";
  }
  for (let i = 0; i < text.length; i++) {
    if (wanted.has(offset + i)) {
      flush();
      const mark = document.createElement("mark");
      mark.textContent = text[i];
      element.append(mark);
    } else {
      plain += text[i];
    }
  }
  flush();
}

// Shows which line is chosen.
function mark() {
  for (let index = 0; index < list.children.length; index++) list.children[index].classList.toggle("chosen", index === selected);
  list.children[selected]?.scrollIntoView({ block: "nearest" });
}

function pick(index) {
  const entry = shown[index];
  if (!entry) return;
  dialog.close();
  choose(entry.path);
}

function move(step) {
  if (shown.length === 0) return;
  selected = (selected + step + shown.length) % shown.length;
  mark();
}

function onInput() {
  selected = 0;
  render();
}

function onKeydown(event) {
  if (event.key === "ArrowDown") { event.preventDefault(); move(1); }
  else if (event.key === "ArrowUp") { event.preventDefault(); move(-1); }
  else if (event.key === "PageDown") { event.preventDefault(); move(8); }
  else if (event.key === "PageUp") { event.preventDefault(); move(-8); }
  else if (event.key === "Enter") { event.preventDefault(); pick(selected); }
}

// A click on the dark area around the window closes it.
function onDialogClick(event) {
  if (event.target === dialog) dialog.close();
}

input.addEventListener("input", onInput);
input.addEventListener("keydown", onKeydown);
dialog.addEventListener("click", onDialogClick);
