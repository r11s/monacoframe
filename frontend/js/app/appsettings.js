// appsettings.js: the settings are used when they change here or in another window, and kept.

import * as backend from "../backend.js";
import * as hexview from "../editor/hexview.js";
import * as menu from "../ui/menu.js";
import { setLanguage, t } from "../i18n.js";
import * as settings from "../settings/settings.js";
import * as view from "../editor/view.js";
import { applyAppearance } from "./appearance.js";
import { editorMenuActions } from "./menubar.js";
import { focusContent } from "./previewglue.js";
import { $, kindOf, state } from "./state.js";
import { layout, refresh, renderTabs, showPosition } from "./tabs.js";

let settingsTimer = 0;

// Keeps the settings of the window (called after a short pause).
function keepSettings() {
  backend.saveSettings(JSON.stringify(settings.get()));
}

// The texts that are written once (buttons ...). The others, like the tabs and
// the status line, are made again from t() when they are drawn.
export function applyTexts() {
  $("side-empty-text").textContent = t("noFolder");
  $("side-folder").textContent = t("openFolder");
  $("refresh").title = t("refresh");
  $("start-hint").textContent = t("startHint");
  $("start-folder").textContent = t("mOpenFolder");
  $("start-open").textContent = t("mOpen");
  $("start-new").textContent = t("mNew");
  $("start-recent").textContent = t("mRecentFolders");
  menu.render();
  hexview.redraw();
  if (state.active) {
    refresh();
    showPosition(view.position());
  }
}

// Puts the settings to use: the language and its texts, the look of the window, and the editor.
function applySettings(values) {
  setLanguage(values.language);
  applyTexts();
  if (values.language !== state.shownLanguage) {
    state.shownLanguage = values.language;
    settings.retranslate();
  }
  applyAppearance(values);
  view.applySettings(values);
  view.setMenuActions(editorMenuActions()); // the entry for the word wrap names the other state
}

// A setting was changed here: use it at once and keep it (the other windows take it over).
export function settingsChanged(values) {
  applySettings(values);
  clearTimeout(settingsTimer);
  settingsTimer = setTimeout(keepSettings, 500);
}

// Another window kept settings: use them too, without keeping them again.
export async function settingsKeptElsewhere() {
  const text = await backend.loadSettings();
  if (text && settings.adopt(text)) applySettings(settings.get());
}

// The page of the settings was shown or hidden: it covers the editor and has a tab.
export function settingsShown(shown) {
  layout(shown);
  renderTabs();
  if (!shown && state.active && kindOf(state.active) === "editor") focusContent();
}
