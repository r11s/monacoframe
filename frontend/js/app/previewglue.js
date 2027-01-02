// previewglue.js: what preview.js needs to make the page of the tab that is shown, and where the focus goes.

import * as preview from "../preview/preview.js";
import * as settings from "../settings/settings.js";
import { t } from "../i18n.js";
import { textOn } from "../ui/contrast.js";
import * as view from "../editor/view.js";
import { $, previewKindOfTab, previewing, state } from "./state.js";

// The button in the status line: "View" or "Source" for a Markdown or SVG file or a table (a click switches), else nothing.
export function showViewMode() {
  const button = $("viewmode");
  const name = previewKindOfTab();
  button.hidden = name === "";
  if (name === "") return;
  button.textContent = previewing() ? t("modeView") : t("modeSource");
  button.title = t("modeTitle");
  if (previewing()) $("position").textContent = "";
}

// What preview.js needs to make the page of the tab that is shown.
export function previewColors() {
  const css = getComputedStyle(document.documentElement);
  function read(name) {
    return css.getPropertyValue(name).trim();
  }
  const colors = { bg: read("--bg"), fg: read("--fg"), bar: read("--bar"), line: read("--line") };
  colors.link = textOn(colors.bg, [read("--accent"), colors.fg]);
  return colors;
}

// What the preview needs to show the active tab: kind, text, colors, font size and the place in the text.
export function previewRequest() {
  return {
    kind: previewKindOfTab(),
    text: view.text(state.active.buffer),
    path: state.active.path,
    folder: state.folderPath || "",
    colors: previewColors(),
    fontSize: settings.get().fontSize,
    // The place in the text: the view keeps its own, the editor tells where it is.
    line: state.viewTab === state.active && preview.visible() ? preview.topLine() || 1 : view.topLine(),
    lineCount: view.lineCount(state.active.buffer),
    alt: state.active.name,
  };
}

// The focus goes to what the tab shows: the editor or the rendered view (so that the arrow keys scroll it).
export function focusContent() {
  if (previewing() && !settings.visible()) preview.focus();
  else view.focus();
}

// The editor has a new size after it was hidden: Monaco needs a moment before a line can be put at its top.
export function afterLayout(run) {
  function again() {
    requestAnimationFrame(run);
  }
  requestAnimationFrame(again);
}

// The text, the colors or the name changed: the page is made again (after a short pause).
export function previewSoon() {
  if (previewing() && !settings.visible()) preview.update(previewRequest());
}
