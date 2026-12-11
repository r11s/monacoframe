// app.js: the controller of the user interface. It connects the editor (view.js)
// with the files (backend.js, that is Go), the tab bar and the keys.
//
// A tab is { path, name, bom, buffer }. path is "" while the file has no name.
// There is always at least one tab.

import * as backend from "./backend.js";
import * as view from "./view.js";
import * as tree from "./tree.js";
import { ask } from "./dialog.js";
import { t } from "./i18n.js";

const $ = id => document.getElementById(id);
const isWindows = /Windows/i.test(navigator.userAgent);

let tabs = [];
let active = null; // the tab that is shown
let shownTitle = "";

// --- Display ---
const label = tab => tab.name || t("untitled");

function renderTabs() {
  const bar = $("tabs");
  bar.replaceChildren();
  for (const tab of tabs) {
    const item = document.createElement("div");
    item.className = "tab" + (tab === active ? " active" : "") + (view.isDirty(tab.buffer) ? " dirty" : "");
    item.title = tab.path || label(tab);
    item.setAttribute("role", "tab");

    const name = document.createElement("span");
    name.className = "tab-name";
    name.textContent = label(tab);

    const close = document.createElement("button");
    close.type = "button";
    close.className = "tab-close";
    close.tabIndex = -1;
    close.setAttribute("aria-label", t("closeTab"));
    close.addEventListener("click", event => { event.stopPropagation(); closeTab(tab); });

    item.append(name, close);
    item.addEventListener("click", () => show(tab));
    // The middle button closes, as in browsers.
    item.addEventListener("auxclick", event => { if (event.button === 1) closeTab(tab); });
    item.addEventListener("mousedown", event => { if (event.button === 1) event.preventDefault(); });
    bar.append(item);
    if (tab === active) item.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

// refresh shows everything that depends on the tab that is shown.
function refresh() {
  renderTabs();
  if (!active) return;
  const text = (view.isDirty(active.buffer) ? "● " : "") + label(active);
  document.title = text + " - MonacoFrame";
  if (document.title !== shownTitle) {
    shownTitle = document.title;
    backend.setTitle(shownTitle);
  }
  $("language").textContent = view.language(active.buffer);
  $("eol").textContent = view.eol(active.buffer);
  $("encoding").textContent = active.bom ? "UTF-8 BOM" : "UTF-8";
}

function showPosition({ line, column }) {
  $("position").textContent = `${t("line")} ${line}, ${t("column")} ${column}`;
}

function showError(code, detail, name) {
  $("message").textContent = t("err_" + code, detail || name);
  $("message").hidden = false;
}
const clearError = () => { $("message").hidden = true; };

// --- Tabs ---

function show(tab) {
  clearError();
  active = tab;
  view.activate(tab.buffer);
  tree.setActive(tab.path);
  refresh();
  showPosition(view.position());
}

// addTab opens a text in a new tab and shows it.
function addTab({ path, name, text, bom }) {
  const tab = { path, name, bom, buffer: view.createBuffer(text, path) };
  tabs.push(tab);
  show(tab);
  return tab;
}

const samePath = (a, b) => (isWindows ? a.toLowerCase() === b.toLowerCase() : a === b);

// openResult shows a file that Go has read. The answer is { err, detail, ... }.
// A file that is open already is only shown. A lone empty tab without a name
// is replaced.
function openResult(result) {
  if (result.err) {
    showError(result.err, result.detail, result.name);
    return false;
  }
  clearError();
  const open = tabs.find(tab => tab.path && samePath(tab.path, result.path));
  if (open) {
    show(open);
    return true;
  }
  const lone = tabs.length === 1 ? tabs[0] : null;
  const replace = lone && !lone.path && !view.isDirty(lone.buffer) && view.isEmpty(lone.buffer);
  addTab(result);
  if (replace) discard(lone);
  return true;
}

// discard takes a tab away without asking. If it was the last one, an empty tab
// takes its place.
function discard(tab) {
  const index = tabs.indexOf(tab);
  tabs.splice(index, 1);
  if (tab === active) {
    active = null;
    if (tabs.length === 0) {
      newTab();
    } else {
      show(tabs[Math.min(index, tabs.length - 1)]);
    }
  } else {
    renderTabs();
  }
  view.dispose(tab.buffer);
}

// Asks about unsaved changes of a tab. true: go on, false: the user cancelled.
async function confirmDiscard(tab) {
  if (!view.isDirty(tab.buffer)) return true;
  if (tab !== active) show(tab); // so the user sees which one it is
  const choice = await ask(t("askSave", label(tab)), [
    { id: "yes", label: t("yes") },
    { id: "no", label: t("no") },
    { id: "cancel", label: t("cancel") },
  ]);
  if (choice === "cancel") return false;
  if (choice === "no") return true;
  return save(tab);
}

async function closeTab(tab) {
  if (!(await confirmDiscard(tab))) return;
  discard(tab);
  view.focus();
}

// Next or previous tab, around the end.
function step(direction) {
  if (tabs.length < 2) return;
  show(tabs[(tabs.indexOf(active) + direction + tabs.length) % tabs.length]);
}

// --- Files ---

function newTab() {
  clearError();
  addTab({ path: "", name: "", text: "", bom: false });
}

async function open() {
  const result = await backend.openDialog();
  if (!result.cancelled) openResult(result);
  view.focus();
}

// true: saved, false: not saved (error or cancelled).
async function save(tab = active) {
  if (!tab.path) return saveAs(tab);
  const result = await backend.save(tab.path, view.text(tab.buffer), tab.bom);
  if (result.err) {
    showError(result.err, result.detail, tab.name);
    return false;
  }
  clearError();
  view.markSaved(tab.buffer);
  refresh();
  return true;
}

async function saveAs(tab = active) {
  const result = await backend.saveAs(tab.name, view.text(tab.buffer), tab.bom);
  if (result.cancelled) return false;
  if (result.err) {
    showError(result.err, result.detail, result.name);
    return false;
  }
  clearError();
  // The file may be open in another tab already: that one is replaced by this.
  const other = tabs.find(x => x !== tab && x.path && samePath(x.path, result.path));
  tab.path = result.path;
  tab.name = result.name;
  view.rename(tab.buffer, result.path);
  view.markSaved(tab.buffer);
  if (other) discard(other);
  tree.setActive(active.path);
  refresh();
  return true;
}

// --- Folder and side bar ---

// showFolder fills the side bar with a folder.
async function showFolder({ path, name }) {
  await tree.setRoot(path, name);
  $("side").classList.add("has-root");
  $("side-title").textContent = name;
  $("refresh").hidden = false;
  tree.setActive(active ? active.path : "");
}

async function openFolder() {
  const result = await backend.openFolderDialog();
  if (result.cancelled) return;
  if (result.err) {
    showError(result.err, result.detail, result.name);
    return;
  }
  clearError();
  $("side").hidden = false;
  $("splitter").hidden = false;
  await showFolder(result);
}

function toggleSide() {
  const hide = !$("side").hidden;
  $("side").hidden = hide;
  $("splitter").hidden = hide;
  if (!hide) $("tree").focus();
  else view.focus();
}

// The splitter between side bar and editor: drag to change the width.
function setupSplitter() {
  const splitter = $("splitter");
  splitter.addEventListener("pointerdown", event => {
    splitter.setPointerCapture(event.pointerId);
    splitter.classList.add("drag");
  });
  splitter.addEventListener("pointermove", event => {
    if (!splitter.hasPointerCapture(event.pointerId)) return;
    const width = Math.max(140, Math.min(window.innerWidth - 200, event.clientX));
    document.documentElement.style.setProperty("--side-w", width + "px");
  });
  splitter.addEventListener("pointerup", event => {
    splitter.releasePointerCapture(event.pointerId);
    splitter.classList.remove("drag");
  });
}

// --- Keys ---
// Cmd on macOS, Ctrl elsewhere. Monaco handles all keys of editing itself.
document.addEventListener("keydown", event => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
  const key = event.key.toLowerCase();
  const actions = {
    n: newTab,
    o: open,
    w: () => closeTab(active),
    s: () => (event.shiftKey ? saveAs() : save()),
    b: toggleSide,
    tab: () => step(event.shiftKey ? -1 : 1),
    pagedown: () => step(1),
    pageup: () => step(-1),
  };
  const action = actions[key];
  if (!action) return;
  event.preventDefault();
  action();
}, true);

// --- Start ---
async function main() {
  $("new").textContent = t("new");
  $("open").textContent = t("open");
  $("folder").textContent = t("openFolder");
  $("side-empty-text").textContent = t("noFolder");
  $("side-folder").textContent = t("openFolder");
  $("refresh").title = t("refresh");
  $("save").textContent = t("save");
  $("saveas").textContent = t("saveAs");
  $("new").addEventListener("click", newTab);
  $("open").addEventListener("click", open);
  $("folder").addEventListener("click", openFolder);
  $("side-folder").addEventListener("click", openFolder);
  $("refresh").addEventListener("click", () => tree.reload());
  $("save").addEventListener("click", () => save());
  $("saveas").addEventListener("click", () => saveAs());

  view.start($("editor"), { change: refresh, cursor: showPosition });
  setupSplitter();
  tree.init($("tree"), {
    open: async path => openResult(await backend.readFile(path)),
    error: (code, detail, path) => showError(code, detail, path),
  });
  // The files may have changed while another program was in front.
  window.addEventListener("focus", () => tree.reload());
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const setTheme = () => { document.documentElement.dataset.theme = dark.matches ? "dark" : "light"; };
  setTheme();
  dark.addEventListener("change", setTheme);

  // Closing the window: Go keeps it open and asks us first. Every tab with
  // changes is asked about, one after the other; Cancel stops it all.
  backend.onClosing(async () => {
    for (const tab of [...tabs]) {
      if (!(await confirmDiscard(tab))) return;
    }
    await backend.closeNow();
  });

  // A folder named on the command line fills the file tree.
  const folder = await backend.startFolder();
  if (folder.path) await showFolder(folder);

  // Files named on the command line, each in its own tab.
  for (const result of await backend.startFiles()) openResult(result);
  if (tabs.length === 0) newTab();
  await backend.ready();
}

main();
