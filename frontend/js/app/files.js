// files.js: opening, making and saving files.

import { ask } from "../ui/dialog.js";
import * as backend from "../backend.js";
import { t } from "../i18n.js";
import * as tree from "../ui/tree.js";
import * as view from "../editor/view.js";
import { clearError, showError } from "./message.js";
import { focusContent } from "./previewglue.js";
import { schemeFileSaved } from "./schemefiles.js";
import { noteRecent, remember } from "./session.js";
import { kindOf, label, state, tabOfPath } from "./state.js";
import { markUnsafe, svgNotice } from "./svg.js";
import { addTab, discard, layout, refresh, show } from "./tabs.js";

// openResult shows a file that Go has read. The answer is { err, detail, ... }.
// A file that is open already is only shown. A lone empty tab without a name
// is replaced.
export function openResult(result) {
  if (result.err) {
    showError(result.err, result.detail, result.name);
    return false;
  }
  clearError();
  noteRecent("file", result.path);
  const open = tabOfPath(result.path);
  if (open) {
    show(open);
    return true;
  }
  const lone = state.tabs.length === 1 ? state.tabs[0] : null;
  const replace = lone && !lone.path && !view.isDirty(lone.buffer) && view.isEmpty(lone.buffer);
  const added = addTab(result);
  if (replace) discard(lone);
  svgNotice(added);
  markUnsafe(added);
  return true;
}

export function newTab() {
  clearError();
  addTab({ path: "", name: "", text: "", bom: false }).source = true; // without a file: the source
}

export async function open() {
  const result = await backend.openDialog();
  if (!result.cancelled) openResult(result);
  focusContent();
}

// true: saved, false: not saved (error or cancelled).
export async function save(tab = state.active) {
  if (!tab) return false; // no file: nothing to save
  if (tab.picture || tab.binary) return true; // a picture or a binary file is only shown
  if (!tab.path) return saveAs(tab);
  const text = view.text(tab.buffer);
  const bom = tab.bom;
  let result = await backend.save(tab.path, text, bom, tab.stamp);
  if (result.err === "changed") {
    // Someone else changed the file since it was read here.
    if (tab !== state.active) show(tab);
    const choice = await ask(t("changedAsk", label(tab)), [
      { id: "overwrite", label: t("overwrite") },
      { id: "saveas", label: t("saveAsDots") },
      { id: "cancel", label: t("cancel") },
    ]);
    if (choice === "cancel") return false;
    if (choice === "saveas") return saveAs(tab);
    result = await backend.save(tab.path, text, bom, ""); // no check
  }
  if (result.err) {
    showError(result.err, result.detail, tab.name);
    return false;
  }
  clearError();
  tab.stamp = result.stamp;
  view.markSaved(tab.buffer);
  refresh();
  if (tab === state.active && tab.hexMode) layout(); // the bytes are the new ones
  schemeFileSaved(tab.path);
  svgNotice(tab);
  return true;
}

// Asks for a file name and writes the tab there. A tab that already shows that file is closed: this one replaces it.
export async function saveAs(tab = state.active) {
  if (!tab || tab.picture || tab.binary) return false;
  const result = await backend.saveAs(tab.name, view.text(tab.buffer), tab.bom);
  if (result.cancelled) return false;
  if (result.err) {
    showError(result.err, result.detail, result.name);
    return false;
  }
  clearError();
  // The file may be open in another tab already: that one is replaced by this.
  const other = tabOfPath(result.path, tab);
  tab.path = result.path;
  tab.name = result.name;
  tab.stamp = result.stamp;
  view.rename(tab.buffer, result.path);
  view.markSaved(tab.buffer);
  if (other) discard(other);
  tree.setActive(state.active ? state.active.path : "");
  layout(); // the new name may be one that has a preview
  refresh();
  remember();
  return true;
}

// Edit > Format Document (Shift+Alt+F): JSON gets the usual layout. Text that is no JSON stays as it is, and the
// message says where the mistake is.
export function formatDocument() {
  if (!state.active || kindOf(state.active) !== "editor") return;
  const result = view.formatDocument(state.active.buffer);
  if (result.error) {
    const place = t("atLine", result.line, result.column);
    showError("badJson", `${result.error}, ${place}`);
  } else if (result.done || result.same) clearError();
  focusContent();
}

// The tabs with changes that are not saved.
export function dirtyTabs() {
  const list = [];
  for (const tab of state.tabs) {
    if (view.isDirty(tab.buffer)) list.push(tab);
  }
  return list;
}

// saveAll saves every tab with changes; stops at the first that is not saved.
export async function saveAll() {
  for (const tab of dirtyTabs()) {
    if (!(await save(tab))) return false;
  }
  return true;
}
