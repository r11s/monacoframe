// state.js: what all parts of the window share: the open tabs, the one that is shown, the folder, and the small
// helpers that read them.
//
// A tab is { path, name, bom, stamp, buffer }. stamp tells which content the file had
// when it was read or written last (Go checks it on saving). path is "" while the file has no name.
// There may be no tab: without a folder the start view is shown (index.html: #start), with a folder
// the place is empty.

import { kindOf as previewKind } from "../preview/previewlib.js";
import { t } from "../i18n.js";

export const state = {
  tabs: [],
  active: null,
  folderPath: "",
  viewTab: null,
  restoring: true,
  quiet: false, // tabs are opened one after the other and only the last one is shown
  currentSideWidth: 260,
  shownLanguage: "",
};

export function $(id) {
  return document.getElementById(id);
}

export const isWindows = /Windows/i.test(navigator.userAgent);

export function label(tab) {
  return tab.name || t("untitled");
}

// What a tab shows: "hex" (a file that is no text, or any file when the user asked for the bytes), "image"
// or "editor".
export function kindOf(tab) {
  if (tab.binary || tab.hexMode) return "hex";
  return tab.picture ? "image" : "editor";
}

// "markdown", "svg" or "" for a tab (by the ending of its name, previewlib.js).
export function viewKindOf(tab) {
  return tab && kindOf(tab) === "editor" ? previewKind(tab.name) : "";
}

export function previewKindOfTab() {
  return viewKindOf(state.active);
}

export function previewing() {
  return Boolean(state.active) && previewKindOfTab() !== "" && state.active.source !== true;
}

// View > Open in Browser: a saved file in the browser of the system, at its address on the web server
// (the opened folder is the site). Scripts run there, web pictures load, and it can be printed. The
// browser shows the file on the disk, so unsaved changes are not in it.
export function canBrowse(tab) {
  return Boolean(tab) && Boolean(tab.path) && !tab.binary && kindOf(tab) !== "hex";
}

// The label of the switch: it says what a click shows.
export function switchLabel(tab) {
  return t(tab && tab.source !== true ? "mViewSource" : "mViewRendered");
}

export function samePath(first, second) {
  return isWindows ? first.toLowerCase() === second.toLowerCase() : first === second;
}

// The tab of the file with this path (not `except`), or undefined.
export function tabOfPath(path, except = null) {
  for (const tab of state.tabs) {
    if (tab !== except && tab.path && samePath(tab.path, path)) return tab;
  }
  return undefined;
}

export function sameFolder(first, second) {
  function clean(path) {
    return path.replace(/[\\/]+$/, "");
  }
  return isWindows ? clean(first).toLowerCase() === clean(second).toLowerCase() : clean(first) === clean(second);
}

// The last part of a path, for the title of the side bar.
export function folderName(path) {
  const parts = path.split(/[\\/]/);
  for (let i = parts.length - 1; i >= 0; i--) {
    if (parts[i]) return parts[i];
  }
  return path;
}
