// folder.js: the folder of the file tree, the side bar, the other windows, Quick Open.

import * as backend from "../backend.js";
import { clamp } from "../clamp.js";
import * as picker from "../ui/picker.js";
import * as quick from "../ui/quickopen.js";
import { t } from "../i18n.js";
import * as tree from "../ui/tree.js";
import { closeAllTabs } from "./closing.js";
import { openResult } from "./files.js";
import { clearError, showError, showInfo } from "./message.js";
import { focusContent } from "./previewglue.js";
import { schemeFileSaved } from "./schemefiles.js";
import { noteRecent, remember } from "./session.js";
import { $, folderName, isWindows, sameFolder, samePath, state } from "./state.js";
import { layout, refresh } from "./tabs.js";

// Shows a file in the file tree: opens the side bar and the folders above it.
export function revealInTree(path) {
  $("side").hidden = false;
  $("splitter").hidden = false;
  tree.reveal(path);
  remember();
}

// showFolder fills the side bar with a folder.
export async function showFolder({ path, name }) {
  await tree.setRoot(path, name);
  $("side").classList.add("has-root");
  $("side-title").textContent = name;
  $("refresh").hidden = false;
  tree.setActive(state.active ? state.active.path : "");
  state.folderPath = path;
  noteRecent("folder", path);
  backend.setFolder(path);
  layout(); // with a folder the start view is gone
  refresh(); // the title names the folder
  remember();
}

// File > Close Folder: all files are closed (one question about unsaved changes) and the file tree is
// empty again. Nothing happens if the user cancels.
export async function closeFolder() {
  if (!state.folderPath) return;
  if (!(await closeAllTabs())) return;
  clearError();
  tree.clearRoot();
  state.folderPath = "";
  $("side").classList.remove("has-root");
  $("side-title").textContent = "";
  $("refresh").hidden = true;
  backend.setFolder("");
  layout(); // no file and no folder: the start view
  refresh();
  remember();
}

// File > New Window: another window without a folder, next to this one.
export async function newWindow() {
  const result = await backend.newWindow();
  if (result.err) showError(result.err, result.detail, result.name);
}

// File > Open Folder in New Window: a window of its own for a folder. If another window shows the folder
// already, that one comes to the front.
export async function openFolderInNewWindow() {
  const result = await backend.openFolderInNewWindow();
  if (result.cancelled) return;
  if (result.err) showError(result.err, result.detail, result.name);
  else clearError();
}

export async function openFolder() {
  const result = await backend.openFolderDialog();
  if (result.cancelled) return;
  if (result.err) {
    showError(result.err, result.detail, result.name);
    return;
  }
  await switchFolder(result);
}

// switchFolder shows a folder that was chosen ({ path, name }), by the dialog or from the list of the
// folders opened last.
async function switchFolder(result) {
  clearError();
  // Another folder replaces the work: its files are closed, after one question about unsaved changes
  // (as in VS Code). The same folder again, or the first folder, leaves the open files alone.
  if (state.folderPath && !sameFolder(result.path, state.folderPath) && !(await closeAllTabs())) return;
  $("side").hidden = false;
  $("splitter").hidden = false;
  schemeFileSaved(result.path);
  await showFolder(result);
}

// File > Recent Folders / Recent Files: the folders or the files opened last, newest first, in a list to
// search in (picker.js). What is open already is left out. The last line empties both lists.
export async function openRecent(kind) {
  const folders = kind === "folder";
  const list = (await backend.recent()) || [];
  const wanted = list.filter(item => item.kind === kind && (folders
    ? !(state.folderPath && sameFolder(item.path, state.folderPath))
    : !state.tabs.some(tab => tab.path && samePath(tab.path, item.path))));
  if (wanted.length === 0) {
    showInfo(t(folders ? "recentNoneFolders" : "recentNoneFiles"));
    return;
  }
  const items = wanted.map(item => {
    const name = folderName(item.path);
    const parent = item.path.slice(0, item.path.length - name.length).replace(/[\\/]+$/, "");
    return { name, detail: parent, value: item };
  });
  items.push({ name: t("recentClear"), detail: "", value: null });
  picker.open({
    placeholder: t(folders ? "recentPlaceholderFolders" : "recentPlaceholderFiles"),
    hint: t(folders ? "recentHintFolders" : "recentHint"),
    items,
    current: 0,
    preview: () => {},
    accept: async (item, shift) => {
      if (!item) await backend.clearRecent();
      else if (folders && shift) {
        const result = await backend.openFolderWindow(item.path);
        if (result.err) showError(result.err, result.detail, result.name);
      } else if (folders) await switchFolder({ path: item.path, name: folderName(item.path) });
      else openResult(await backend.readFile(item.path));
      focusContent();
    },
    cancel: () => focusContent(),
  });
}

// quickOpen (Ctrl+P): search a file of the folder by a few letters of its name.
// Without a folder it first asks for one.
export async function quickOpen() {
  if (!state.folderPath) {
    await openFolder();
    if (!state.folderPath) return;
  }
  const root = state.folderPath;
  const sep = isWindows ? "\\" : "/";
  const prefix = root.replace(/[\\/]+$/, "") + sep;
  const inside = path => path && (isWindows ? path.toLowerCase().startsWith(prefix.toLowerCase()) : path.startsWith(prefix));
  // The files of the open tabs come first, the newest tab first.
  const recent = state.tabs.map(tab => tab.path).filter(inside).reverse()
    .map(path => path.slice(prefix.length).replaceAll("\\", "/"));
  quick.open({
    files: backend.listFiles(root),
    recent,
    choose: async relative => openResult(await backend.readFile(prefix + (isWindows ? relative.replaceAll("/", "\\") : relative))),
  });
}

export function toggleSide() {
  const hide = !$("side").hidden;
  $("side").hidden = hide;
  $("splitter").hidden = hide;
  if (!hide) $("tree").focus();
  else focusContent();
  remember();
}

export function sideWidth(width) {
  state.currentSideWidth = Math.round(width);
  document.documentElement.style.setProperty("--side-w", `${width}px`);
}

// The splitter between side bar and editor: drag to change the width.
export function setupSplitter() {
  const splitter = $("splitter");
  splitter.addEventListener("pointerdown", event => {
    splitter.setPointerCapture(event.pointerId);
    splitter.classList.add("drag");
  });
  splitter.addEventListener("pointermove", event => {
    if (!splitter.hasPointerCapture(event.pointerId)) return;
    const width = clamp(event.clientX, 140, window.innerWidth - 200);
    sideWidth(width);
  });
  splitter.addEventListener("pointerup", event => {
    splitter.releasePointerCapture(event.pointerId);
    splitter.classList.remove("drag");
    remember();
  });
}
