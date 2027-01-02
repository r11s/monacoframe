// picker.js: a short list to choose from, like Quick Open but for a fixed list (the color
// themes). Moving through the list is shown at once (preview), Enter keeps the choice, Esc or a
// click outside takes it back.

import { clamp } from "../clamp.js";
import { search } from "./fuzzy.js";

const dialog = document.getElementById("pick");
const input = document.getElementById("pick-input");
const list = document.getElementById("pick-list");
const hint = document.getElementById("pick-hint");

let items = [];     // [{ name, detail, value }]: detail is dimmed behind the name
let shown = [];     // [{ item, indexes }] in the list
let selected = 0;
let accepted = false;
let options = null;

// A line is searched as "detail/name": the name counts more, and "dark" finds all dark ones.
function text(item) {
  return `${item.detail}/${item.name}`;
}

// open(options): placeholder, hint, items [{ name, detail, value }], current (index of the item
// that is in use), preview(value) for every item that is moved to, accept(value, shift) (shift: Shift
// was held), cancel().
export function open(opts) {
  options = opts;
  items = opts.items;
  accepted = false;
  input.value = "";
  input.placeholder = opts.placeholder;
  hint.textContent = opts.hint;
  selected = Math.max(0, opts.current ?? 0);
  render();
  dialog.showModal();
  input.focus();
}

// The entries that match the query, best first; without a query all entries (the search gives 100 at most).
function compute() {
  const query = input.value;
  const all = [];
  if (!query.trim()) {
    for (const item of items) all.push({ item, indexes: [] });
    return all;
  }
  const byText = new Map();
  for (const item of items) byText.set(text(item), item);
  for (const hit of search(query, [...byText.keys()], 100)) all.push({ item: byText.get(hit.path), indexes: hit.indexes });
  return all;
}

function render() {
  list.replaceChildren();
  shown = compute();
  selected = clamp(selected, 0, shown.length - 1);
  for (let index = 0; index < shown.length; index++) list.append(row(shown[index], index));
  mark(false);
}

// One line of the list: the name, behind it the detail (dimmed), the letters that matched marked; a click chooses it.
function row(entry, index) {
  const listItem = document.createElement("li");
  const name = document.createElement("span");
  name.className = "quick-name";
  const detail = document.createElement("span");
  detail.className = "quick-folder";
  const offset = entry.item.detail.length + 1;
  fill(name, entry.item.name, entry.indexes, offset);
  fill(detail, entry.item.detail, entry.indexes, 0);
  listItem.append(name, detail);
  function onClick(event) {
    selected = index;
    accept(event.shiftKey);
  }
  listItem.addEventListener("click", onClick);
  return listItem;
}

// Writes `value` into `element`; letters whose position in the searched text (offset + position) is
// in `indexes` are marked.
function fill(element, value, indexes, offset) {
  const wanted = new Set(indexes);
  let plain = "";
  function flush() {
    if (plain) element.append(document.createTextNode(plain));
    plain = "";
  }
  for (let i = 0; i < value.length; i++) {
    if (wanted.has(offset + i)) {
      flush();
      const mark = document.createElement("mark");
      mark.textContent = value[i];
      element.append(mark);
    } else {
      plain += value[i];
    }
  }
  flush();
}

// Shows which line is chosen; `preview`: show what it does.
function mark(preview) {
  for (let index = 0; index < list.children.length; index++) list.children[index].classList.toggle("chosen", index === selected);
  list.children[selected]?.scrollIntoView({ block: "nearest" });
  if (preview && shown[selected]) options.preview(shown[selected].item.value);
}

function move(step) {
  if (shown.length === 0) return;
  selected = (selected + step + shown.length) % shown.length;
  mark(true);
}

// accept keeps the chosen line. other: Shift was held (accept(value, true)): the list may do something
// else with it, the recent folders open it in a new window.
function accept(other = false) {
  const entry = shown[selected];
  if (!entry) return;
  accepted = true;
  dialog.close();
  options.accept(entry.item.value, other === true);
}

function onInput() {
  selected = 0;
  render();
  if (shown.length) options.preview(shown[0].item.value);
}

function onKeydown(event) {
  if (event.key === "ArrowDown") { event.preventDefault(); move(1); }
  else if (event.key === "ArrowUp") { event.preventDefault(); move(-1); }
  else if (event.key === "PageDown") { event.preventDefault(); move(8); }
  else if (event.key === "PageUp") { event.preventDefault(); move(-8); }
  else if (event.key === "Home" && event.ctrlKey) { event.preventDefault(); selected = 0; mark(true); }
  else if (event.key === "End" && event.ctrlKey) { event.preventDefault(); selected = shown.length - 1; mark(true); }
  else if (event.key === "Enter") { event.preventDefault(); accept(event.shiftKey); }
}

// Closed without a choice (Esc, a click on the dark area): back to what it was.
function onClose() {
  if (!accepted) options.cancel();
}

function onDialogClick(event) {
  if (event.target === dialog) dialog.close();
}

input.addEventListener("input", onInput);
input.addEventListener("keydown", onKeydown);
dialog.addEventListener("close", onClose);
dialog.addEventListener("click", onDialogClick);
