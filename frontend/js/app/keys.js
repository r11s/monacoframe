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

// Sets up the handler (start.js calls it once).
export function initKeys() {
  document.addEventListener("keydown", event => {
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
    const actions = {
      "+": () => settings.update({ fontSize: size + 1 }),
      "=": () => settings.update({ fontSize: size + 1 }),
      "-": () => settings.update({ fontSize: size - 1 }),
      "0": () => settings.update({ fontSize: settings.defaults.fontSize }),
      ...(isLinux ? { q: quitAll } : {}),
      n: () => (event.shiftKey ? newWindow() : newTab()),
      o: open,
      w: () => (settings.visible() ? settings.close() : closeTab(state.active)),
      s: () => (event.shiftKey ? saveAs() : save()),
      b: toggleSide,
      p: quickOpen,
      ",": settings.open,
      tab: () => step(event.shiftKey ? -1 : 1),
      pagedown: () => step(1),
      pageup: () => step(-1),
    };
    const action = actions[key];
    if (!action) return;
    event.preventDefault();
    action();
  }, true);
}

