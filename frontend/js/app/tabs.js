// tabs.js: the tab bar and what the tab that is shown fills: the editor, a picture, the bytes or the page of the settings.

import * as backend from "../backend.js";
import * as hexview from "../editor/hexview.js";
import { hints } from "../ui/tablabels.js";
import * as imageview from "../editor/imageview.js";
import * as popup from "../ui/contextmenu.js";
import * as preview from "../preview/preview.js";
import { kindOf as previewKind } from "../preview/previewlib.js";
import * as settings from "../settings/settings.js";
import { t } from "../i18n.js";
import * as tree from "../ui/tree.js";
import * as view from "../editor/view.js";
import { clearError, showError } from "./message.js";
import { previewRequest, showViewMode } from "./previewglue.js";
import { CURSOR_DELAY, remember } from "./session.js";
import { $, canBrowse, folderName, isWindows, kindOf, label, previewing, samePath, state } from "./state.js";

let shownTitle = "";

// Before start.js puts its functions here: a tab cannot be closed and has no menu.
function noClose() {}

function noMenu() {
  return [];
}

// What a click on a tab does that needs the modules above this one: start.js puts them here.
// close(tab) closes it (with the question), menu(tab) gives the entries of its context menu.
export const tabbar = { close: noClose, menu: noMenu };

// The middle button closes a tab, as in browsers: it must not start the scrolling of the browser.
function noMiddleMouseDown(event) {
  if (event.button === 1) event.preventDefault();
}

function closeSettings() {
  settings.close();
}

// The button with the cross of a tab.
function closeButton(onClick) {
  const close = document.createElement("button");
  close.type = "button";
  close.className = "tab-close";
  close.tabIndex = -1;
  close.setAttribute("aria-label", t("closeTab"));
  close.addEventListener("click", onClick);
  return close;
}

// The tab of a file. hintText: the folder, for files of the same name. active: it is the one that is shown.
function tabItem(tab, hintText, active) {
  const item = document.createElement("div");
  const kinds = ["tab"];
  if (active) kinds.push("active");
  if (view.isDirty(tab.buffer)) kinds.push("dirty");
  if (tab.unsafe) kinds.push("unsafe");
  item.className = kinds.join(" ");
  const fullName = tab.path || label(tab);
  const warning = tab.unsafe ? t("svgUnsafeTitle", tab.unsafe) : null;
  item.title = warning === null ? fullName : `${fullName}\n${warning}`;
  item.setAttribute("role", "tab");

  const name = document.createElement("span");
  name.className = "tab-name";
  name.textContent = label(tab);

  function onCloseClick(event) {
    event.stopPropagation();
    tabbar.close(tab);
  }
  function onItemClick() {
    show(tab);
  }
  function onContextMenu(event) {
    event.preventDefault();
    event.stopPropagation();
    popup.show(event.clientX, event.clientY, tabbar.menu(tab));
  }
  function onAuxClick(event) {
    if (event.button === 1) tabbar.close(tab);
  }
  const close = closeButton(onCloseClick);

  item.append(name);
  if (hintText) {
    const hint = document.createElement("span");
    hint.className = "tab-hint";
    hint.textContent = hintText;
    item.append(hint);
  }
  item.append(close);
  item.addEventListener("click", onItemClick);
  item.addEventListener("contextmenu", onContextMenu);
  // The middle button closes, as in browsers.
  item.addEventListener("auxclick", onAuxClick);
  item.addEventListener("mousedown", noMiddleMouseDown);
  return item;
}

// The tab of the settings page, at the end.
function settingsItem() {
  const item = document.createElement("div");
  item.className = "tab settings-tab active";
  item.setAttribute("role", "tab");
  const name = document.createElement("span");
  name.className = "tab-name";
  name.textContent = t("settingsTitle");
  function onCloseClick(event) {
    event.stopPropagation();
    settings.close();
  }
  function onAuxClick(event) {
    if (event.button === 1) settings.close();
  }
  function onContextMenu(event) {
    event.preventDefault();
    event.stopPropagation();
    popup.show(event.clientX, event.clientY, [{ label: t("cmClose"), keys: "Mod+W", run: closeSettings }]);
  }
  item.append(name, closeButton(onCloseClick));
  item.addEventListener("auxclick", onAuxClick);
  item.addEventListener("contextmenu", onContextMenu);
  item.addEventListener("mousedown", noMiddleMouseDown);
  return item;
}

// Builds the tab bar: a tab for each file (with its folder when two files have the same name), and at the end the tab
// of the settings page when that is shown.
export function renderTabs() {
  const bar = $("tabs");
  bar.replaceChildren();
  const page = settings.visible(); // the settings page has a tab of its own, at the end
  const paths = [];
  for (const tab of state.tabs) paths.push(tab.path || "");
  const where = hints(paths); // the folder, for files of the same name
  for (const [index, tab] of state.tabs.entries()) {
    const active = tab === state.active && !page;
    const item = tabItem(tab, where[index], active);
    bar.append(item);
    if (active) item.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  if (page) {
    const item = settingsItem();
    bar.append(item);
    item.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

// refresh shows everything that depends on the tab that is shown.
export function refresh() {
  renderTabs();
  if (!state.active) {
    // No file: the folder, or the name of the program if there is none, and nothing in the status line.
    document.title = state.folderPath ? folderName(state.folderPath) : "MonacoFrame";
    if (document.title !== shownTitle) {
      shownTitle = document.title;
      backend.setTitle(shownTitle);
    }
    for (const id of ["language", "encoding", "eol", "position"]) $(id).textContent = "";
    showViewMode();
    return;
  }
  const dirtyMark = view.isDirty(state.active.buffer) ? "● " : "";
  const tabName = label(state.active);
  const text = `${dirtyMark}${tabName}`;
  const folder = state.folderPath ? folderName(state.folderPath) : null;
  document.title = folder === null ? text : `${text} - ${folder}`;
  if (document.title !== shownTitle) {
    shownTitle = document.title;
    backend.setTitle(shownTitle);
  }
  if (kindOf(state.active) === "hex") {
    // The bytes of the file: only its size is known here (hexview.js shows the rest).
    $("language").textContent = t("mHex");
    $("encoding").textContent = "";
    $("eol").textContent = "";
    $("position").textContent = "";
    showViewMode();
    return;
  }
  if (state.active.picture) {
    // A picture: its type, size in pixels and size of the file instead of the text details.
    const info = imageview.info(state.active.picture);
    $("language").textContent = info.type;
    $("encoding").textContent = info.dimensions;
    $("eol").textContent = info.size;
    $("position").textContent = "";
    showViewMode();
    return;
  }
  showViewMode();
  $("language").textContent = view.language(state.active.buffer);
  $("eol").textContent = view.eol(state.active.buffer);
  $("encoding").textContent = state.active.bom ? "UTF-8 BOM" : "UTF-8";
}

export function showPosition({ line, column }) {
  if (state.active && kindOf(state.active) !== "editor") return; // a picture or the bytes have no cursor
  if (previewing()) return; // the rendered view has no cursor
  const lineWord = t("line");
  const columnWord = t("column");
  $("position").textContent = `${lineWord} ${line}, ${columnWord} ${column}`;
  remember(CURSOR_DELAY); // the cursor moves all the time: save it calmly
}

// Makes the tab the active one and shows it. While a session is restored only the editor switches: the bar, the page and
// the title are made once at the end.
export function show(tab) {
  clearError();
  settings.close(); // the page of the settings makes room
  state.active = tab;
  view.activate(tab.buffer);
  if (state.quiet) return; // the session is built: the bar, the page and the title are made once at the end
  layout();
  tree.setActive(tab.path);
  refresh();
  showPosition(view.position());
  remember();
}

// What fills the place under the tabs: the editor, a picture, the bytes or the page of the settings.
export function layout(page = settings.visible()) {
  const kind = state.active ? kindOf(state.active) : "";
  $("edit-area").hidden = page || kind !== "editor";
  const looking = previewing() && !page;
  const request = looking ? previewRequest() : null; // before the editor is hidden: it knows its first line
  $("edit-area").classList.toggle("viewing", looking);
  $("start").hidden = page || !!state.active || !!state.folderPath; // without a file and a folder: where to begin
  imageview.show(kind === "image" && !page ? state.active.picture : null);
  hexview.show(kind === "hex" && !page ? state.active : null, !!state.active && !state.active.binary && view.isDirty(state.active.buffer));
  if (request) preview.show(request);
  else preview.hide();
  state.viewTab = looking ? state.active : null;
  setEditorConditions();
}

function setEditorConditions() {
  view.setCondition("mfAlways", true);
  const name = state.active && kindOf(state.active) === "editor" ? previewKind(state.active.name) : "";
  view.setCondition("mfPreviewable", name !== "");
  view.setCondition("mfSvg", name === "svg");
  view.setCondition("mfBrowse", canBrowse(state.active));
  view.setCondition("mfShowHtml", !!state.active && kindOf(state.active) === "editor");
  view.setCondition("mfFormat", !!state.active && kindOf(state.active) === "editor" && view.canFormat(state.active.buffer));
}

// A picture is decoded (or cannot be): its size is known now.
function pictureLoaded(picture, decoded) {
  let tab = null;
  for (const candidate of state.tabs) {
    if (candidate.picture === picture) {
      tab = candidate;
      break;
    }
  }
  if (!tab) return;
  if (!decoded) {
    // Not a picture after all (damaged, or the ending lies): no tab with nothing in it.
    discard(tab);
    showError("badImage", picture.name);
  } else if (state.active === tab) {
    refresh();
  }
}

// addTab opens a text, or a picture ({ image, mime }: bytes as base64), in a new tab and shows it. A picture
// has an empty text for the tab, which is never shown: all the rest (tabs, closing, the session) is the same.
export function addTab({ path, name, text, bom, stamp = "", image, mime, binary = false }) {
  const picture = image ? imageview.make({ image, mime, name }, pictureLoaded) : null;
  const shownAsText = !picture && !binary;
  const tab = { path, name, bom, stamp, picture, binary, hexMode: false, hexOffset: 0, buffer: view.createBuffer(shownAsText ? text : "", shownAsText ? path : undefined) };
  state.tabs.push(tab);
  show(tab);
  return tab;
}

// discard takes a tab away without asking. After the last one there is no tab (the start view, or
// an empty place with a folder).
export function discard(tab) {
  discardMany([tab]);
}

// Closes the tabs of the list in one go: nothing is shown on the way, the bar, the title and the page are made once.
// A shown tab that stays is not touched. If the shown tab goes, the first one after it that stays is shown (or the last one).
export function discardMany(list) {
  const gone = [];
  for (const tab of list) {
    if (state.tabs.includes(tab) && !gone.includes(tab)) gone.push(tab);
  }
  if (gone.length === 0) return;
  const shownIndex = state.tabs.indexOf(state.active);
  const shownGone = gone.includes(state.active);
  const kept = [];
  let next = null;
  for (const [index, tab] of state.tabs.entries()) {
    if (gone.includes(tab)) continue;
    kept.push(tab);
    if (index > shownIndex && next === null) next = tab;
  }
  if (next === null && kept.length > 0) next = kept[kept.length - 1];
  state.tabs.splice(0, state.tabs.length, ...kept);
  if (shownGone) {
    state.active = null;
    if (next === null) {
      tree.setActive("");
      layout();
      refresh();
    } else {
      show(next);
    }
  } else {
    renderTabs();
  }
  for (const tab of gone) {
    if (tab.picture) imageview.release(tab.picture);
    view.dispose(tab.buffer);
  }
  remember();
}

// Does the path start with this? (Windows does not tell capitals apart.)
function startsWith(path, start) {
  return isWindows ? path.toLowerCase().startsWith(start.toLowerCase()) : path.startsWith(start);
}

// An item of the file tree has another path (renamed, moved): the tabs of the files in it follow.
export function pathChanged(from, destination) {
  const prefix = from + (isWindows ? "\\" : "/");
  for (const tab of state.tabs) {
    if (!tab.path) continue;
    let target = "";
    if (samePath(tab.path, from)) target = destination;
    else if (startsWith(tab.path, prefix)) target = destination + tab.path.slice(from.length);
    if (!target) continue;
    tab.path = target;
    tab.name = target.split(/[\\/]/).pop();
    view.rename(tab.buffer, target);
  }
  tree.setActive(state.active ? state.active.path : "");
  layout();
  refresh();
  remember();
}

// An item of the file tree is gone: tabs of its files without changes are closed. A tab with changes
// stays, without a path: its text is not lost, and saving asks for a name.
export function pathGone(path) {
  const prefix = path + (isWindows ? "\\" : "/");
  const gone = [];
  for (const tab of state.tabs) {
    if (tab.path && (samePath(tab.path, path) || startsWith(tab.path, prefix))) gone.push(tab);
  }
  const clean = [];
  for (const tab of gone) {
    if (view.isDirty(tab.buffer)) {
      tab.path = "";
      tab.stamp = "";
      view.rename(tab.buffer, "");
    } else {
      clean.push(tab);
    }
  }
  discardMany(clean);
  tree.setActive(state.active ? state.active.path : "");
  refresh();
  remember();
}

// Next or previous tab, around the end.
export function step(direction) {
  if (state.tabs.length < 2) return;
  show(state.tabs[(state.tabs.indexOf(state.active) + direction + state.tabs.length) % state.tabs.length]);
}
