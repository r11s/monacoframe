// session.js: what is remembered between two runs: the folder of the tree, the side bar and the tabs that have a file, with their cursors.
// Go keeps it as it is (JSON) and puts the place of the window with it. Texts that were not saved are not
// remembered: the program asks about them when it is closed.

import * as backend from "../backend.js";
import * as view from "../editor/view.js";
import { $, state } from "./state.js";

// noteRecent tells Go that a folder or file was opened by the user (not while the last session is built
// again), for File > Open Recent.
export function noteRecent(kind, path) {
  if (state.restoring || !path) return;
  backend.noteRecent(kind, path).catch(() => {});
}

let saveTimer = 0;

let saveDue = 0;      // when the planned save is due (ms, Date.now)

let lastSaved = "";   // the text that was saved last

// How long after a change the session is saved. Tabs, folder and side bar are
// rare changes; the cursor moves all the time, so it may wait longer.
const SAVE_DELAY = 1000;

export const CURSOR_DELAY = 5000;

function sessionState() {
  return {
    version: 1,
    folder: state.folderPath,
    side: { visible: !$("side").hidden, width: state.currentSideWidth },
    tabs: state.tabs.filter(tab => tab.path).map(tab => ({ path: tab.path, ...view.cursorOf(tab.buffer), ...(tab.source === true ? { source: true } : {}) })),
    active: state.active && state.active.path ? state.active.path : "",
  };
}

// remember plans a save. Many changes in a row make one write: the one that
// is due first stays, a later one does not push it back.
export function remember(delay = SAVE_DELAY) {
  if (state.restoring) return;
  const due = Date.now() + delay;
  if (saveTimer && due >= saveDue) return;
  clearTimeout(saveTimer);
  saveDue = due;
  saveTimer = setTimeout(saveNow, delay);
}

// saveNow writes the session, unless it is the same as the last one.
export function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  if (state.restoring) return Promise.resolve();
  const json = JSON.stringify(sessionState());
  if (json === lastSaved) return Promise.resolve();
  lastSaved = json;
  return backend.saveSession(json);
}
