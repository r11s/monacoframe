// keys.js: the keys that are not Monaco's: tabs, files, side bar, font size.

import * as menu from "../ui/menu.js";
import * as settings from "../settings/settings.js";
import { closeTab, quitAll } from "./closing.js";
import { newTab, open, save, saveAs } from "./files.js";
import { newWindow, quickOpen, toggleSide } from "./folder.js";
import { isWindows, state } from "./state.js";
import { step } from "./tabs.js";
import { pickTheme } from "./themes.js";
import { togglePreview } from "./viewmode.js";

// Cmd on macOS, Ctrl elsewhere. Monaco handles all keys of editing itself.
const isLinux = !isWindows && !menu.isMac;

let chordAt = 0;   // when Ctrl+K was pressed last

// A key with Ctrl or Cmd: the keys of the window are done here, the others are left to the editor.
function onKeydown(event) {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key === "v" && event.shiftKey) { // Ctrl/Cmd+Shift+V: the preview
    event.preventDefault();
    togglePreview();
    return;
  }
  // Ctrl+K Ctrl+T: in the editor Monaco does it (view.chord); anywhere else it is done here.
  if (key === "k") chordAt = Date.now();
  else if (key === "t" && Date.now() - chordAt < 3000 && !event.target.closest?.(".monaco-editor")) {
    chordAt = 0;
    event.preventDefault();
    pickTheme();
    return;
  }
  const size = settings.get().fontSize;
  function bigger() {
    settings.update({ fontSize: size + 1 });
  }
  function smaller() {
    settings.update({ fontSize: size - 1 });
  }
  function standardSize() {
    settings.update({ fontSize: settings.defaults.fontSize });
  }
  function newWindowOrTab() {
    if (event.shiftKey) newWindow();
    else newTab();
  }
  function closeSettingsOrTab() {
    if (settings.visible()) settings.close();
    else closeTab(state.active);
  }
  function saveOrSaveAs() {
    if (event.shiftKey) saveAs();
    else save();
  }
  function nextOrPreviousTab() {
    step(event.shiftKey ? -1 : 1);
  }
  function nextTab() {
    step(1);
  }
  function previousTab() {
    step(-1);
  }
  const actions = {
    "+": bigger,
    "=": bigger,
    "-": smaller,
    "0": standardSize,
    ...(isLinux ? { q: quitAll } : {}),
    n: newWindowOrTab,
    o: open,
    w: closeSettingsOrTab,
    s: saveOrSaveAs,
    b: toggleSide,
    p: quickOpen,
    ",": settings.open,
    tab: nextOrPreviousTab,
    pagedown: nextTab,
    pageup: previousTab,
  };
  const action = actions[key];
  if (!action) return;
  event.preventDefault();
  action();
}

// Sets up the handler (start.js calls it once).
export function initKeys() {
  document.addEventListener("keydown", onKeydown, true);
}

