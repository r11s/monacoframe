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

// What a click on a tab does that needs the modules above this one: start.js puts them here.
// close(tab) closes it (with the question), menu(tab) gives the entries of its context menu.
export const tabbar = { close: () => {}, menu: () => [] };

export function renderTabs() {
  const bar = $("tabs");
  bar.replaceChildren();
  const page = settings.visible(); // the settings page has a tab of its own, at the end
  const where = hints(state.tabs.map(tab => tab.path || "")); // the folder, for files of the same name
  for (const [index, tab] of state.tabs.entries()) {
    const item = document.createElement("div");
    const kinds = ["tab"];
    if (tab === state.active && !page) kinds.push("active");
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

    const close = document.createElement("button");
    close.type = "button";
    close.className = "tab-close";
    close.tabIndex = -1;
    close.setAttribute("aria-label", t("closeTab"));
    close.addEventListener("click", event => { event.stopPropagation(); tabbar.close(tab); });

    item.append(name);
    if (where[index]) {
      const hint = document.createElement("span");
      hint.className = "tab-hint";
      hint.textContent = where[index];
      item.append(hint);
    }
    item.append(close);
    item.addEventListener("click", () => show(tab));
    item.addEventListener("contextmenu", event => {
      event.preventDefault();
      event.stopPropagation();
      popup.show(event.clientX, event.clientY, tabbar.menu(tab));
    });
    // The middle button closes, as in browsers.
    item.addEventListener("auxclick", event => { if (event.button === 1) tabbar.close(tab); });
    item.addEventListener("mousedown", event => { if (event.button === 1) event.preventDefault(); });
    bar.append(item);
    if (tab === state.active && !page) item.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  if (page) {
    const item = document.createElement("div");
    item.className = "tab settings-tab active";
    item.setAttribute("role", "tab");
    const name = document.createElement("span");
    name.className = "tab-name";
    name.textContent = t("settingsTitle");
    const close = document.createElement("button");
    close.type = "button";
    close.className = "tab-close";
    close.tabIndex = -1;
    close.setAttribute("aria-label", t("closeTab"));
    close.addEventListener("click", event => { event.stopPropagation(); settings.close(); });
    item.append(name, close);
    item.addEventListener("auxclick", event => { if (event.button === 1) settings.close(); });
    item.addEventListener("contextmenu", event => {
      event.preventDefault();
      event.stopPropagation();
      popup.show(event.clientX, event.clientY, [{ label: t("cmClose"), keys: "Mod+W", run: () => settings.close() }]);
    });
    item.addEventListener("mousedown", event => { if (event.button === 1) event.preventDefault(); });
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
  $("position").textContent = `${t("line")} ${line}, ${t("column")} ${column}`;
  remember(CURSOR_DELAY); // the cursor moves all the time: save it calmly
}

export function show(tab) {
  clearError();
  settings.close(); // the page of the settings makes room
  state.active = tab;
  view.activate(tab.buffer);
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
function pictureLoaded(picture, ok) {
  const tab = state.tabs.find(x => x.picture === picture);
  if (!tab) return;
  if (!ok) {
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
  const index = state.tabs.indexOf(tab);
  state.tabs.splice(index, 1);
  if (tab === state.active) {
    state.active = null;
    if (state.tabs.length === 0) {
      tree.setActive("");
      layout();
      refresh();
    } else {
      show(state.tabs[Math.min(index, state.tabs.length - 1)]);
    }
  } else {
    renderTabs();
  }
  if (tab.picture) imageview.release(tab.picture);
  view.dispose(tab.buffer);
  remember();
}

// An item of the file tree has another path (renamed, moved): the tabs of the files in it follow.
export function pathChanged(from, to) {
  const prefix = from + (isWindows ? "\\" : "/");
  const startsWith = (path, start) => (isWindows ? path.toLowerCase().startsWith(start.toLowerCase()) : path.startsWith(start));
  for (const tab of state.tabs) {
    if (!tab.path) continue;
    let target = "";
    if (samePath(tab.path, from)) target = to;
    else if (startsWith(tab.path, prefix)) target = to + tab.path.slice(from.length);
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
  const startsWith = (p, start) => (isWindows ? p.toLowerCase().startsWith(start.toLowerCase()) : p.startsWith(start));
  const gone = state.tabs.filter(tab => tab.path && (samePath(tab.path, path) || startsWith(tab.path, prefix)));
  for (const tab of gone) {
    if (view.isDirty(tab.buffer)) {
      tab.path = "";
      tab.stamp = "";
      view.rename(tab.buffer, "");
    } else {
      discard(tab);
    }
  }
  tree.setActive(state.active ? state.active.path : "");
  refresh();
  remember();
}

// Next or previous tab, around the end.
export function step(direction) {
  if (state.tabs.length < 2) return;
  show(state.tabs[(state.tabs.indexOf(state.active) + direction + state.tabs.length) % state.tabs.length]);
}
