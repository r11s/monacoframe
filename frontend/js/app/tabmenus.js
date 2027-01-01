// tabmenus.js: the context menus of a tab and of the rendered view.

import * as backend from "../backend.js";
import { copyText } from "../ui/clipboard.js";
import * as popup from "../ui/contextmenu.js";
import { t } from "../i18n.js";
import * as tree from "../ui/tree.js";
import * as view from "../editor/view.js";
import { openInBrowser, showAsHtml } from "./browser.js";
import { closeMany, closeTab } from "./closing.js";
import { revealInTree } from "./folder.js";
import { showError } from "./message.js";
import { canBrowse, kindOf, state, switchLabel, viewKindOf } from "./state.js";
import { cleanSvgTab } from "./svg.js";
import { show } from "./tabs.js";
import { togglePreview } from "./viewmode.js";

// The entries for showing a file (view, browser, page for printing) in the context menus.
function previewEntries(tab) {
  const entries = [];
  if (viewKindOf(tab)) {
    entries.push({ label: switchLabel(tab), keys: "Mod+Shift+V", run() { togglePreview(tab); } });
  }
  if (viewKindOf(tab) === "svg") {
    entries.push({ label: t("mSvgClean"), run() {
      if (tab !== state.active) show(tab);
      cleanSvgTab();
    } });
  }
  if (canBrowse(tab)) entries.push({ label: t("mOpenBrowser"), run() { openInBrowser(tab); } });
  if (kindOf(tab) === "editor") entries.push({ label: t("mShowHtml"), run() { showAsHtml(tab); } });
  return entries;
}

// The right click in the preview.
export function previewMenu(x, y) {
  if (!state.active) return;
  popup.show(x, y, previewEntries(state.active));
}

// All tabs but this one.
function tabsExcept(tab) {
  const others = [];
  for (const other of state.tabs) {
    if (other !== tab) others.push(other);
  }
  return others;
}

// The tabs without unsaved changes.
function savedTabs() {
  const saved = [];
  for (const tab of state.tabs) {
    if (!view.isDirty(tab.buffer)) saved.push(tab);
  }
  return saved;
}

// The context menu of a tab (right click), as in VS Code.
export function tabMenu(tab) {
  const index = state.tabs.indexOf(tab);
  const named = Boolean(tab.path);
  const inFolder = named && tree.relative(tab.path) !== null;
  const showing = previewEntries(tab);
  return [
    { label: t("cmClose"), keys: "Mod+W", run() { closeTab(tab); } },
    { label: t("cmCloseOthers"), disabled: state.tabs.length < 2, run() { closeMany(tabsExcept(tab)); } },
    { label: t("cmCloseRight"), disabled: index === state.tabs.length - 1, run() { closeMany(state.tabs.slice(index + 1)); } },
    { label: t("cmCloseSaved"), run() { closeMany(savedTabs()); } },
    { label: t("cmCloseAll"), run() { closeMany([...state.tabs]); } },
    "-",
    { label: t("cmCopyPath"), keys: "Shift+Alt+C", disabled: !named, run() { copyText(tab.path); } },
    { label: t("cmCopyRelative"), disabled: !inFolder, run() { copyText(tree.relative(tab.path)); } },
    "-",
    { label: tree.revealLabel(), keys: tree.revealKeys, disabled: !named, async run() {
      const result = await backend.reveal(tab.path);
      if (result.err) showError(result.err, result.detail, result.name);
    } },
    { label: t("cmRevealTree"), disabled: !inFolder, run() { revealInTree(tab.path); } },
    ...(showing.length ? ["-", ...showing] : []),
  ];
}
