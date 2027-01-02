// closing.js: closing tabs and the window, with the question about unsaved changes.

import { ask } from "../ui/dialog.js";
import * as backend from "../backend.js";
import { t } from "../i18n.js";
import * as view from "../editor/view.js";
import { dirtyTabs, save } from "./files.js";
import { focusContent } from "./previewglue.js";
import { saveNow } from "./session.js";
import { $, label, state } from "./state.js";
import { discard, discardMany, show } from "./tabs.js";

// Asks about unsaved changes of a tab. true: go on, false: the user cancelled.
async function confirmDiscard(tab) {
  if (!view.isDirty(tab.buffer)) return true;
  if (tab !== state.active) show(tab); // so the user sees which one it is
  const choice = await ask(t("askSave", label(tab)), [
    { id: "yes", label: t("yes") },
    { id: "no", label: t("no") },
    { id: "cancel", label: t("cancel") },
  ]);
  if (choice === "cancel") return false;
  if (choice === "no") return true;
  return save(tab);
}

export async function closeTab(tab) {
  if (!tab) return; // File > Close File without a file
  if (!(await confirmDiscard(tab))) return;
  discard(tab);
  if (state.active) focusContent();
}

// closeMany closes tabs one after the other, asking about unsaved changes of each; it stops when the
// user cancels one. Tabs without a question are closed together, in one go; the ones before a question
// are closed when it is asked.
export async function closeMany(list) {
  let batch = [];
  for (const tab of list) {
    if (!state.tabs.includes(tab)) continue;
    if (view.isDirty(tab.buffer)) {
      discardMany(batch);
      batch = [];
    }
    if (!(await confirmDiscard(tab))) break;
    batch.push(tab);
  }
  discardMany(batch);
  if (state.active) focusContent();
}

let quitting = false;

// unsavedChoice asks once about all files with unsaved changes, in one dialog that names them:
// "yes" (Save All), "no" (Don't Save) or "cancel".
function unsavedChoice(changed) {
  const shown = [];
  for (const tab of changed.slice(0, 8)) {
    const name = label(tab);
    shown.push(`• ${name}`);
  }
  if (changed.length > shown.length) shown.push(t("moreFiles", changed.length - shown.length));
  return ask(t("unsavedAsk", shown.join("\n")), [
    { id: "yes", label: t("saveAll") },
    { id: "no", label: t("no") },
    { id: "cancel", label: t("cancel") },
  ]);
}

// closeAllTabs closes every tab, after one question about the unsaved files. false: the user
// cancelled (or a save failed) and nothing was closed.
export async function closeAllTabs() {
  const changed = dirtyTabs();
  if (changed.length > 0) {
    const choice = await unsavedChoice(changed);
    if (choice === "cancel") return false;
    if (choice === "yes") {
      for (const tab of changed) {
        show(tab); // so the user sees which one it is (a file without a name asks for one)
        if (!(await save(tab))) return false;
      }
    }
  }
  discardMany([...state.tabs]);
  return true;
}

// closeWindow is called when Go wants this window to close: its close button, File > Quit and Cmd+Q (the
// last one for every window in turn). It always asks once, in one dialog that names the files with
// unsaved changes, if there are any; without any it asks whether to close, except for the later windows
// of a quit that was confirmed already. The last window ends the program.
export async function closeWindow() {
  if (quitting || $("ask").open) return; // already asking
  quitting = true;
  let done = false;
  try {
    const before = state.active;
    const info = await backend.closeInfo();
    const changed = dirtyTabs();
    const onlyThis = info.windows > 1 && !info.quitting; // this window closes, the program goes on
    let choice;
    if (changed.length === 0) {
      choice = info.later ? "no" : await ask(t(onlyThis ? "closeWindowAsk" : "quitAsk"), [
        { id: "no", label: t(onlyThis ? "closeWindow" : "quit") },
        { id: "cancel", label: t("cancel") },
      ]);
    } else {
      choice = await unsavedChoice(changed);
    }
    if (choice === "cancel") return;
    if (choice === "yes") {
      for (const tab of changed) {
        show(tab); // so the user sees which one it is (a file without a name asks for one)
        if (!(await save(tab))) return;
      }
    }
    if (before && state.tabs.includes(before)) show(before); // the tab that was shown
    await saveNow();
    done = true;
    await backend.closeNow();
  } finally {
    if (!done) backend.cancelClose(); // a quit that was under way ends
    quitting = false;
  }
}

// File > Quit: Go asks every window, one after the other, this one first.
export function quitAll() {
  return backend.quitAll();
}
