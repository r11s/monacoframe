// tree.js: the file tree in the side bar. It shows one folder (the root) with
// its subfolders, which are read when they are opened first. Go lists the
// folders (backend.js); nothing here changes files.
//
// Keys when the tree has the focus: Up and Down move, Right opens a folder (or
// goes into it), Left closes it (or goes to its parent), Enter and Space open
// a file or toggle a folder.

import * as backend from "./backend.js";
import { t } from "./i18n.js";

const isWindows = /Windows/i.test(navigator.userAgent);
const same = (a, b) => (isWindows ? a.toLowerCase() === b.toLowerCase() : a === b);

let element = null;
let listeners = { open() {}, error() {} };
let root = null;            // { path, name } or null
const expanded = new Set(); // paths of folders that are open
const lists = new Map();    // path -> entries, as last read
let rows = [];              // what is shown: { entry, depth }
let focusPath = "";         // the row of the keyboard
let activePath = "";        // the file that is shown in the editor

// init: listeners = { open(path), error(code, detail, name) }.
export function init(el, handlers) {
  element = el;
  listeners = handlers;
  element.addEventListener("keydown", onKey);
}

export const hasRoot = () => root !== null;
export const rootPath = () => (root ? root.path : "");

// setRoot shows another folder.
export async function setRoot(path, name) {
  root = { path, name };
  expanded.clear();
  lists.clear();
  focusPath = "";
  await load(path);
  render();
}

// setActive marks the file that is shown in the editor.
export function setActive(path) {
  activePath = path || "";
  if (!root) return;
  for (const row of element.children) {
    row.classList.toggle("current", !!activePath && same(row.dataset.path, activePath));
  }
}

// reload reads the open folders again (files may have changed outside).
export async function reload() {
  if (!root) return;
  const paths = [root.path, ...expanded];
  const results = await Promise.all(paths.map(path => backend.listDir(path)));
  results.forEach((result, i) => {
    if (result.err) {
      // The folder is gone or unreadable: close it (the root stays, empty).
      expanded.delete(paths[i]);
      lists.set(paths[i], []);
    } else {
      lists.set(paths[i], result.entries);
    }
  });
  render();
}

async function load(path) {
  const result = await backend.listDir(path);
  if (result.err) {
    listeners.error(result.err, result.detail, path);
    lists.set(path, []);
    return false;
  }
  lists.set(path, result.entries);
  return true;
}

// --- Display ---

function collect(path, depth) {
  for (const entry of lists.get(path) || []) {
    rows.push({ entry, depth });
    if (entry.dir && expanded.has(entry.path)) collect(entry.path, depth + 1);
  }
}

// render draws the rows. scroll: bring the row of the keyboard into view.
function render(scroll = false) {
  rows = [];
  if (root) collect(root.path, 0);
  element.replaceChildren();
  if (root && rows.length === 0) {
    const empty = document.createElement("div");
    empty.className = "row";
    empty.style.opacity = "0.6";
    empty.style.paddingLeft = "22px";
    empty.textContent = t("emptyFolder");
    element.append(empty);
    return;
  }
  for (const { entry, depth } of rows) {
    const row = document.createElement("div");
    row.className = "row" + (entry.dir ? " dir" : "") + (entry.dir && expanded.has(entry.path) ? " open" : "");
    if (same(entry.path, focusPath)) row.classList.add("focus");
    if (!entry.dir && activePath && same(entry.path, activePath)) row.classList.add("current");
    row.dataset.path = entry.path;
    row.style.paddingLeft = 4 + depth * 14 + "px";
    row.title = entry.path;
    row.setAttribute("role", "treeitem");
    const mark = document.createElement("span");
    mark.className = "row-mark";
    const name = document.createElement("span");
    name.className = "row-name";
    name.textContent = entry.name;
    row.append(mark, name);
    row.addEventListener("click", () => {
      focusPath = entry.path;
      activate(entry);
    });
    element.append(row);
  }
  if (scroll) element.querySelector(".focus")?.scrollIntoView({ block: "nearest" });
}

// --- Actions ---

async function toggle(entry) {
  if (expanded.has(entry.path)) {
    expanded.delete(entry.path);
  } else {
    expanded.add(entry.path);
    if (!lists.has(entry.path) && !(await load(entry.path))) expanded.delete(entry.path);
  }
  render();
}

function activate(entry) {
  if (entry.dir) toggle(entry);
  else {
    render();
    listeners.open(entry.path);
  }
}

function move(index) {
  if (rows.length === 0) return;
  focusPath = rows[Math.max(0, Math.min(rows.length - 1, index))].entry.path;
  render(true);
}

function onKey(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const index = rows.findIndex(row => same(row.entry.path, focusPath));
  const row = rows[index];
  let handled = true;
  switch (event.key) {
    case "ArrowDown": move(index < 0 ? 0 : index + 1); break;
    case "ArrowUp": move(index < 0 ? 0 : index - 1); break;
    case "Home": move(0); break;
    case "End": move(rows.length - 1); break;
    case "ArrowRight":
      if (row?.entry.dir) {
        if (!expanded.has(row.entry.path)) toggle(row.entry);
        else move(index + 1);
      }
      break;
    case "ArrowLeft":
      if (row?.entry.dir && expanded.has(row.entry.path)) toggle(row.entry);
      else if (row && row.depth > 0) {
        // The parent: the nearest row above that is less deep.
        for (let i = index - 1; i >= 0; i--) {
          if (rows[i].depth < row.depth) { move(i); break; }
        }
      }
      break;
    case "Enter":
    case " ":
      if (row) activate(row.entry);
      break;
    default: handled = false;
  }
  if (handled) event.preventDefault();
}
