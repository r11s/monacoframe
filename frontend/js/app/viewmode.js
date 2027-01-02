// viewmode.js: View > Source / Rendered View (Ctrl/Cmd+Shift+V, the button in the status line), the bytes of a file, the word wrap.
//
// A tab of a Markdown or SVG file shows either the source (the editor) or the rendered view (preview.js), never both.
// A file that is opened starts in the view; a tab without a file starts in the source (tab.source === true).

import * as preview from "../preview/preview.js";
import * as settings from "../settings/settings.js";
import * as view from "../editor/view.js";
import { afterLayout, focusContent } from "./previewglue.js";
import { remember } from "./session.js";
import { previewing, state, viewKindOf } from "./state.js";
import { layout, refresh, show } from "./tabs.js";

// View > Source / Rendered View (Ctrl/Cmd+Shift+V, the button in the status line): a Markdown or SVG file shows its
// source or its rendered view. The place in the text stays.
export function togglePreview(tab = state.active) {
  if (!viewKindOf(tab)) return;
  if (tab !== state.active) show(tab);
  const line = previewing() && state.viewTab === state.active ? preview.topLine() : 0;
  state.active.source = previewing();
  layout();
  refresh();
  if (state.active.source) {
    afterLayout(function showLine() {
      if (line > 1 && state.active) view.scrollToLine(line);
      focusContent();
    });
  } else {
    focusContent();
  }
  remember();
}

// A double click in the view of a Markdown file: the source, with the cursor at that line.
export function editAt(line) {
  if (!state.active || !previewing()) return;
  state.active.source = true;
  layout();
  refresh();
  afterLayout(function goToLine() {
    view.goToLine(line);
  });
  remember();
}

export function toggleWrap() {
  const values = settings.get();
  settings.update({ wordWrap: values.wordWrap === "on" ? "off" : "on" });
}

// View > Hex View: the bytes of the file on the disk instead of the text or the picture, and back.
export function toggleHex() {
  if (!state.active || state.active.binary || !state.active.path) return;
  state.active.hexMode = !state.active.hexMode;
  layout();
  refresh();
  if (!state.active.hexMode && !state.active.picture) focusContent();
}
