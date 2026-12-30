// state.js: what all parts of the window share: the open tabs, the one that is shown, the folder, and the small
// helpers that read them.
//
// A tab is { path, name, bom, stamp, buffer }. stamp tells which content the file had
// when it was read or written last (Go checks it on saving). path is "" while the file has no name.
// There may be no tab: without a folder the start view is shown (index.html: #start), with a folder
// the place is empty.

import { kindOf as previewKind } from "../preview/previewlib.js";
import { t } from "../i18n.js";
import * as tree from "../ui/tree.js";

export const state = {
  tabs: [],
  active: null,
  folderPath: "",
  viewTab: null,
  restoring: true,
  currentSideWidth: 260,
  shownLanguage: "",
};

export const $ = id => document.getElementById(id);

export const isWindows = /Windows/i.test(navigator.userAgent);

export const label = tab => tab.name || t("untitled");

// What a tab shows: "hex" (a file that is no text, or any file when the user asked for the bytes), "image"
// or "editor".
export function kindOf(tab) {
  if (tab.binary || tab.hexMode) return "hex";
  return tab.picture ? "image" : "editor";
}

// "markdown", "svg" or "" for a tab (by the ending of its name, previewlib.js).
export const viewKindOf = tab => (tab && kindOf(tab) === "editor" ? previewKind(tab.name) : "");

export const previewKindOfTab = () => viewKindOf(state.active);

export const previewing = () => !!state.active && previewKindOfTab() !== "" && state.active.source !== true;

// View > Open in Browser: a saved file in the browser of the system, at its address on the web server
// (the opened folder is the site). Scripts run there, web pictures load, and it can be printed. The
// browser shows the file on the disk, so unsaved changes are not in it.
export const canBrowse = tab => !!tab && !!tab.path && !tab.binary && kindOf(tab) !== "hex";

// The label of the switch: it says what a click shows.
export const switchLabel = tab => t(tab && tab.source !== true ? "mViewSource" : "mViewRendered");

export const samePath = (a, b) => (isWindows ? a.toLowerCase() === b.toLowerCase() : a === b);

// The path of a file relative to the folder of the file tree (the separators of the system), or null.
export const relativePath = path => tree.relative(path);

export const sameFolder = (a, b) => {
  const clean = path => path.replace(/[\\/]+$/, "");
  return isWindows ? clean(a).toLowerCase() === clean(b).toLowerCase() : clean(a) === clean(b);
};

// The last part of a path, for the title of the side bar.
export const folderName = path => path.split(/[\\/]/).filter(Boolean).pop() || path;
