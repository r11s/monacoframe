// tree.js: the file tree in the side bar. It shows one folder (the root) with
// its subfolders, which are read when they are opened first. Go lists the
// folders and does the work on files (through the operations of init); the context menu (right click, or the menu key)
// makes, renames, copies, moves and deletes files and folders, as in VS Code.
//
// Keys when the tree has the focus: Up and Down move, Right opens a folder (or
// goes into it), Left closes it (or goes to its parent), Enter and Space open
// a file or toggle a folder. F2 renames, Delete deletes, Ctrl+X, Ctrl+C and Ctrl+V cut,
// copy and paste (Cmd on macOS), Shift+Alt+C copies the path, Shift+Alt+R shows the item in the
// file manager.

import { clamp } from "../clamp.js";
import { ask } from "./dialog.js";
import { copyText } from "./clipboard.js";
import * as popup from "./contextmenu.js";
import { isMac } from "./menu.js";
import { t } from "../i18n.js";

const isWindows = /Windows/i.test(navigator.userAgent);

// The same path? (Windows does not tell capitals apart.)
function same(first, second) {
  return isWindows ? first.toLowerCase() === second.toLowerCase() : first === second;
}

const sep = isWindows ? "\\" : "/";

let element = null;
let fileOps = null;         // what Go does with files, see init
// open(path): a file is chosen. error(code, detail, name): show an error. renamed(old, new): an item
// has another path (renamed or moved), so the tabs follow. deleted(path): an item is gone.
let listeners = { open() {}, error() {}, renamed() {}, deleted() {}, inspect() {} };
let root = null;            // { path, name } or null
const expanded = new Set(); // paths of folders that are open
const lists = new Map();    // path -> entries, as last read
let rows = [];              // what is shown: { entry, depth, input? }
let focusPath = "";         // the row of the keyboard
let activePath = "";        // the file that is shown in the editor
let clip = null;            // { path, cut } what Cut or Copy took
// A name that is being typed in a row: { kind: "rename" | "file" | "folder", path (rename), dir (new),
// value, error }. The row is made by render().
let edit = null;
let rendering = false;      // the rows are being made again (a name field going away is no reason to stop)
// Files that are marked (a * after the name): path -> true (marked), false (checked, fine). render() hands the
// files that were not asked about yet to listeners.inspect, which answers with mark().
const marks = new Map();
const asked = new Set();    // the files that were handed to inspect since the folders were read
const MAX_INSPECT = 200;    // at most so many files per drawing

function markKey(path) {
  return isWindows ? path.toLowerCase() : path;
}

// Files that can be checked (an SVG may hold a script).
function inspectable(entry) {
  return !entry.dir && /\.svg$/i.test(entry.name);
}

// init: operations = what Go does with files { listDir, rename, createFile, createFolder, move, copy, trash, remove, reveal }
// (app/start.js gives them from backend.js); listeners = { open(path), error(code, detail, name), renamed(old, new), deleted(path) }.
export function init(container, handlers, operations) {
  element = container;
  fileOps = operations;
  listeners = { ...listeners, ...handlers };
  element.addEventListener("keydown", onKey);
  element.addEventListener("contextmenu", onContext);
}

export function hasRoot() {
  return root !== null;
}

export function rootPath() {
  return root ? root.path : "";
}

// The label of "show in the file manager": every system calls it by its own name.
export function revealLabel() {
  if (isWindows) return t("cmRevealWindows");
  return t(isMac ? "cmRevealMac" : "cmRevealLinux");
}
export const revealKeys = isMac ? "Alt+Mod+R" : "Shift+Alt+R";

// The path of an item below the root, with the separator of the system; null if it is not below it.
export function relative(path) {
  if (!root || !path) return null;
  const prefix = root.path.replace(/[\\/]+$/, "") + sep;
  const at = isWindows ? path.toLowerCase().startsWith(prefix.toLowerCase()) : path.startsWith(prefix);
  return at ? path.slice(prefix.length) : null;
}

// setRoot shows another folder.
export async function setRoot(path, name) {
  root = { path, name };
  expanded.clear();
  lists.clear();
  focusPath = "";
  clip = null;
  edit = null;
  await load(path);
  render();
}

// clearRoot shows no folder at all (File > Close Folder).
export function clearRoot() {
  root = null;
  expanded.clear();
  lists.clear();
  focusPath = "";
  clip = null;
  edit = null;
  render();
}

// setActive marks the file that is shown in the editor.
export function setActive(path) {
  activePath = path || "";
  if (!root) return;
  for (const row of element.children) {
    row.classList.toggle("current", Boolean(activePath) && same(row.dataset.path || "", activePath));
  }
}

// mark(path, marked): the answer of listeners.inspect (or a change of a file that is open): the row gets or loses its *.
export function mark(path, marked) {
  const key = markKey(path);
  if (marks.get(key) === marked) return;
  marks.set(key, marked);
  for (const row of element.querySelectorAll(".row")) {
    if (row.dataset.path && same(row.dataset.path, path)) {
      row.classList.toggle("unsafe", marked);
      return;
    }
  }
}
// reload reads the open folders again (files may have changed outside). Not while a name is typed.
export async function reload() {
  if (!root || edit) return;
  const paths = [root.path, ...expanded];
  const pending = [];
  for (const path of paths) pending.push(fileOps.listDir(path));
  const results = await Promise.all(pending);
  if (edit) return;
  let changed = false;
  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    if (result.err) {
      // The folder is gone or unreadable: close it (the root stays, empty).
      changed = changed || expanded.has(paths[i]) || (lists.get(paths[i]) || []).length > 0;
      expanded.delete(paths[i]);
      lists.set(paths[i], []);
    } else {
      changed = changed || JSON.stringify(lists.get(paths[i])) !== JSON.stringify(result.entries);
      lists.set(paths[i], result.entries);
    }
  }
  // Nothing changed (the usual case when the window gets the focus): leave the rows alone. A new
  // drawing between the press and the release of the mouse button would swallow the click.
  if (changed) render();
  else {
    asked.clear(); // the files may have another content now: they are checked again (the * stays until the answer is there)
    inspectSoon();
  }
}

// reveal opens the folders above a path and selects it (a file or folder below the root).
export async function reveal(path) {
  if (!root || relative(path) === null) return;
  const parts = relative(path).split(sep);
  let folder = root.path.replace(/[\\/]+$/, "");
  for (const part of parts.slice(0, -1)) {
    folder += sep + part;
    expanded.add(folder);
    if (!lists.has(folder)) await load(folder);
  }
  focusPath = path;
  render(true);
  element.focus();
}

// Reads the entries of a folder into `lists`. On an error the listener is told and the folder stays empty; the answer says
// if it worked.
async function load(path) {
  const result = await fileOps.listDir(path);
  if (result.err) {
    listeners.error(result.err, result.detail, path);
    lists.set(path, []);
    return false;
  }
  lists.set(path, result.entries);
  return true;
}

// --- Display ---

// Puts the entries of a folder, and of the folders that are open in it, into `rows`, depth first; the field for a new name
// comes first in its folder.
function collect(path, depth) {
  // The row for the name of a new item comes first in its folder.
  if (edit && edit.kind !== "rename" && same(edit.dir, path)) {
    rows.push({ entry: { name: "", path: "", dir: edit.kind === "folder" }, depth, input: true });
  }
  for (const entry of lists.get(path) || []) {
    rows.push({ entry, depth });
    if (entry.dir && expanded.has(entry.path)) collect(entry.path, depth + 1);
  }
}

// A field for the name in a row. Enter takes it, Esc and leaving the field stop.
function nameField() {
  const input = document.createElement("input");
  input.type = "text";
  input.className = "row-input";
  input.value = edit.value;
  input.spellcheck = false;
  input.autocomplete = "off";
  input.setAttribute("aria-label", t(edit.kind === "rename" ? "cmRename" : edit.kind === "file" ? "cmNewFile" : "cmNewFolder"));
  const state = edit;
  function onInput() {
    state.value = input.value;
    if (state.error) {
      state.error = "";
      input.classList.remove("invalid");
      const note = input.parentElement?.nextElementSibling;
      if (note?.classList.contains("row-note")) note.remove();
    }
  }
  // Enter takes the name, Escape stops.
  function onKeydown(event) {
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      commit(state);
    } else if (event.key === "Escape") {
      event.preventDefault();
      cancel(state);
    }
  }
  function onBlur() {
    if (!rendering) cancel(state);
  }
  function onClick(event) {
    event.stopPropagation();
  }
  input.addEventListener("input", onInput);
  input.addEventListener("keydown", onKeydown);
  input.addEventListener("blur", onBlur);
  input.addEventListener("click", onClick);
  return input;
}

// render draws the rows. scroll: bring the row of the keyboard into view.
function render(scroll = false) {
  rows = [];
  if (root) collect(root.path, 0);
  rendering = true;
  element.replaceChildren();
  rendering = false;
  if (root && rows.length === 0) {
    const empty = document.createElement("div");
    empty.className = "row";
    empty.style.opacity = "0.6";
    empty.style.paddingLeft = "22px";
    empty.textContent = t("emptyFolder");
    element.append(empty);
    return;
  }
  let field = null;
  for (const { entry, depth, input } of rows) {
    const row = document.createElement("div");
    const kinds = ["row"];
    if (entry.dir) kinds.push("dir");
    if (entry.dir && expanded.has(entry.path)) kinds.push("open");
    row.className = kinds.join(" ");
    if (same(entry.path, focusPath)) row.classList.add("focus");
    if (!entry.dir && activePath && same(entry.path, activePath)) row.classList.add("current");
    if (clip?.cut && same(entry.path, clip.path)) row.classList.add("cut");
    row.dataset.path = entry.path;
    const indentPx = 4 + depth * 14;
    row.style.paddingLeft = `${indentPx}px`;
    row.title = entry.path;
    row.setAttribute("role", "treeitem");
    const mark = document.createElement("span");
    mark.className = "row-mark";
    row.append(mark);
    const renaming = edit && edit.kind === "rename" && same(entry.path, edit.path);
    if (input || renaming) {
      field = nameField();
      row.append(field);
      if (edit.error) field.classList.add("invalid");
      element.append(row);
      if (edit.error) {
        const note = document.createElement("div");
        note.className = "row-note";
        note.textContent = edit.error;
        element.append(note);
      }
      continue;
    }
    const name = document.createElement("span");
    name.className = "row-name";
    name.textContent = entry.name;
    row.append(name);
    if (inspectable(entry) && marks.get(markKey(entry.path)) === true) row.classList.add("unsafe");
    function onRowClick() {
      focusPath = entry.path;
      activate(entry);
    }
    row.addEventListener("click", onRowClick);
    element.append(row);
  }
  if (field) {
    field.focus();
    // A rename selects the name without the extension, as VS Code does.
    const dot = edit.kind === "rename" ? edit.value.lastIndexOf(".") : -1;
    field.setSelectionRange(0, dot > 0 ? dot : field.value.length);
    field.scrollIntoView({ block: "nearest" });
  } else if (scroll) {
    element.querySelector(".focus")?.scrollIntoView({ block: "nearest" });
  }
  inspectSoon();
}

// The files that are shown and not checked yet are handed to folder.js and svg.js (inspect(path) answers with mark()).
let inspectTimer = 0;

// Hands the files that were not asked about yet to inspect (at most MAX_INSPECT at a time).
function askAboutFiles() {
  const todo = [];
  for (const row of rows) {
    if (todo.length >= MAX_INSPECT) break;
    if (inspectable(row.entry) && !asked.has(markKey(row.entry.path))) todo.push(row.entry);
  }
  for (const entry of todo) {
    asked.add(markKey(entry.path));
    listeners.inspect(entry.path);
  }
}

function inspectSoon() {
  clearTimeout(inspectTimer);
  inspectTimer = setTimeout(askAboutFiles, 150);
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
  const at = clamp(index, 0, rows.length - 1);
  focusPath = rows[at].entry.path;
  render(true);
}

// The number of the row of this path, or -1 (the row of a name that is typed has no path).
function rowIndex(path) {
  for (let i = 0; i < rows.length; i++) {
    if (!rows[i].input && same(rows[i].entry.path, path)) return i;
  }
  return -1;
}

// The folder that something is put into when the row is chosen: a folder itself, the folder of a file.
function folderFor(index) {
  const row = rows[index];
  if (!row) return root.path;
  if (row.entry.dir) return row.entry.path;
  for (let i = index - 1; i >= 0; i--) {
    if (rows[i].depth < row.depth) return rows[i].entry.path;
  }
  return root.path;
}

// Is path the folder `from` itself or below it? Gives the part of path that follows `from` (or null).
function below(path, from) {
  if (same(path, from)) return "";
  if (path.length > from.length && same(path.slice(0, from.length + 1), from + sep)) return path.slice(from.length);
  return null;
}

// An item has another path (rename, move): the open folders below it follow.
function rebase(from, target) {
  for (const path of [...expanded]) {
    const rest = below(path, from);
    if (rest !== null) { expanded.delete(path); expanded.add(target + rest); }
  }
  for (const path of [...lists.keys()]) if (below(path, from) !== null) lists.delete(path);
  if (clip) { const rest = below(clip.path, from); if (rest !== null) clip.path = target + rest; }
}

// An item is gone: its folders are forgotten.
function forget(path) {
  for (const known of [...expanded]) if (below(known, path) !== null) expanded.delete(known);
  for (const known of [...lists.keys()]) if (below(known, path) !== null) lists.delete(known);
  if (clip && below(clip.path, path) !== null) clip = null;
}

function fail(result) {
  listeners.error(result.err, result.detail, result.name);
}

// newItem asks for the name of a new file or folder in a folder (the row appears at its top).
async function newItem(dir, kind) {
  if (!root) return;
  if (!same(dir, root.path)) {
    expanded.add(dir);
    if (!lists.has(dir)) await load(dir);
  }
  edit = { kind, dir, value: "", error: "" };
  render();
}

// startRename asks for the new name of an item.
function startRename(entry) {
  edit = { kind: "rename", path: entry.path, value: entry.name, error: "" };
  focusPath = entry.path;
  render();
}

function cancel(state) {
  if (edit !== state) return;
  edit = null;
  render();
  element.focus();
}

// The last part of a path (the path itself when it has none).
function basename(path) {
  const parts = path.split(/[\\/]/);
  for (let i = parts.length - 1; i >= 0; i--) {
    if (parts[i]) return parts[i];
  }
  return path;
}

// commit takes the name that was typed. A failure stays in the row, so the name can be changed.
async function commit(state) {
  if (edit !== state) return;
  const name = state.value.trim();
  if (!name || (state.kind === "rename" && name === basename(state.path))) {
    cancel(state);
    return;
  }
  let result;
  if (state.kind === "rename") result = await fileOps.rename(state.path, name);
  else result = await (state.kind === "file" ? fileOps.createFile : fileOps.createFolder)(state.dir, name);
  if (edit !== state) return;
  if (result.err) {
    state.error = t(`err_${result.err}`, result.detail || name);
    render();
    return;
  }
  edit = null;
  if (state.kind === "rename") rebase(state.path, result.path);
  focusPath = result.path;
  await reload();
  element.focus();
  render(true);
  if (state.kind === "rename") listeners.renamed(state.path, result.path);
  else if (state.kind === "file") listeners.open(result.path);
}

function cut(entry) { clip = { path: entry.path, cut: true }; render(); }
function copy(entry) { clip = { path: entry.path, cut: false }; render(); }

// paste puts what Cut or Copy took into a folder.
async function paste(dir) {
  if (!clip) return;
  const { path, cut: moving } = clip;
  const result = moving ? await fileOps.move(path, dir) : await fileOps.copy(path, dir);
  if (result.err) {
    fail(result);
    return;
  }
  if (!same(dir, root.path)) expanded.add(dir);
  const moved = moving && !same(path, result.path);
  if (moving) {
    clip = null;
    if (moved) rebase(path, result.path);
  }
  focusPath = result.path;
  await reload();
  render(true);
  if (moved) listeners.renamed(path, result.path);
}

// remove asks, then moves the item to the trash; if the system cannot, the user may delete it for good.
async function remove(entry) {
  const trash = await ask(t(entry.dir ? "askTrashFolder" : "askTrash", entry.name), [
    { id: "trash", label: t(isWindows ? "trashWindows" : "trash") },
    { id: "cancel", label: t("cancel") },
  ]);
  if (trash !== "trash") {
    element.focus();
    return;
  }
  let result = await fileOps.trash(entry.path);
  if (result.err === "noTrash") {
    const choice = await ask(t("askDeleteForGood", entry.name), [
      { id: "delete", label: t("deleteForGood") },
      { id: "cancel", label: t("cancel") },
    ]);
    if (choice !== "delete") {
      element.focus();
      return;
    }
    result = await fileOps.remove(entry.path);
  }
  if (result.err) {
    fail(result);
    return;
  }
  forget(entry.path);
  await reload();
  element.focus();
  listeners.deleted(entry.path);
}

async function showInManager(path) {
  const result = await fileOps.reveal(path);
  if (result.err) fail(result);
}

function copyPath(path) {
  return copyText(path);
}

function copyRelative(path) {
  const rel = relative(path);
  if (rel !== null) copyText(rel);
}

// --- Context menu ---

// The items for a row (index), or for the empty space (index -1).
function menuFor(index) {
  const row = index >= 0 ? rows[index] : null;
  const entry = row ? row.entry : null;
  const dir = row ? folderFor(index) : root.path;
  const items = [];
  if (!entry || entry.dir) {
    items.push({ label: t("cmNewFile"), run() { newItem(dir, "file"); } });
    items.push({ label: t("cmNewFolder"), run() { newItem(dir, "folder"); } });
    items.push("-");
  }
  items.push({ label: revealLabel(), keys: revealKeys, run() { showInManager(entry ? entry.path : root.path); } });
  if (entry && !entry.dir) items.push({ label: t("mOpenBrowser"), run() { listeners.browse(entry.path); } });
  items.push("-");
  if (entry) {
    items.push({ label: t("mCut"), keys: "Mod+X", run() { cut(entry); } });
    items.push({ label: t("mCopy"), keys: "Mod+C", run() { copy(entry); } });
  }
  if (!entry || entry.dir) items.push({ label: t("mPaste"), keys: "Mod+V", disabled: !clip, run() { paste(dir); } });
  if (entry) {
    items.push("-");
    items.push({ label: t("cmCopyPath"), keys: "Shift+Alt+C", run() { copyPath(entry.path); } });
    items.push({ label: t("cmCopyRelative"), run() { copyRelative(entry.path); } });
    items.push("-");
    items.push({ label: t("cmRename"), keys: "F2", run() { startRename(entry); } });
    items.push({ label: t("cmDelete"), keys: isMac ? "Mod+⌫" : "Delete", run() { remove(entry); } });
  }
  return items;
}

// The context menu of a row: at the mouse, or (from the keyboard) at the row that has the focus.
function onContext(event) {
  event.preventDefault();
  event.stopPropagation();
  if (!root || edit) return;
  const rowElement = event.target.closest ? event.target.closest(".row") : null;
  let index = rowElement?.dataset.path ? rowIndex(rowElement.dataset.path) : -1;
  let x = event.clientX;
  let y = event.clientY;
  if (x === 0 && y === 0) {
    // From the keyboard: at the row of the keyboard.
    index = rowIndex(focusPath);
    const box = (element.querySelector(".focus") || element).getBoundingClientRect();
    x = box.left + 24;
    y = box.bottom;
  }
  if (index >= 0) {
    focusPath = rows[index].entry.path;
    render();
  }
  popup.show(x, y, menuFor(index));
}

// --- Keys ---

// Keys of the tree: Ctrl or Cmd with C, X and V for files, the shortcuts for the path and the file manager, and the
// movement with the arrows, Home, End, Enter, F2 and Delete.
function onKey(event) {
  if (edit) return;
  const index = rowIndex(focusPath);
  const row = rows[index];
  const mod = isMac ? event.metaKey : event.ctrlKey;
  const key = event.key.toLowerCase();

  // Commands of files (Cmd on macOS, Ctrl elsewhere).
  if (mod && !event.altKey && !event.shiftKey && (key === "c" || key === "x" || key === "v")) {
    if (key === "v") {
      if (clip && root) paste(folderFor(index));
    } else if (row) {
      (key === "x" ? cut : copy)(row.entry);
    }
    event.preventDefault();
    return;
  }
  // Shift+Alt+C: copy the path; Shift+Alt+R (Alt+Cmd+R on macOS): show in the file manager.
  if (row && event.altKey && event.code === "KeyC" && event.shiftKey && !mod) {
    copyPath(row.entry.path);
    event.preventDefault();
    return;
  }
  if (row && event.altKey && event.code === "KeyR" && (isMac ? event.metaKey && !event.shiftKey : event.shiftKey && !event.ctrlKey)) {
    showInManager(row.entry.path);
    event.preventDefault();
    return;
  }
  if (row && isMac && event.metaKey && !event.altKey && !event.shiftKey && event.key === "Backspace") {
    event.preventDefault();
    remove(row.entry);
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return;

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
    case "F2":
      if (row) startRename(row.entry);
      break;
    case "Delete":
      if (row) remove(row.entry);
      break;
    default: handled = false;
  }
  if (handled) event.preventDefault();
}
