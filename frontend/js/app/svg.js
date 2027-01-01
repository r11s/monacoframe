// svg.js: SVG: what a picture may contain (svgprofile.js). The warnings, the mark after the name and Edit > Clean SVG.

import * as backend from "../backend.js";
import { cleanSvg, dangers } from "../preview/svgprofile.js";
import { t } from "../i18n.js";
import * as tree from "../ui/tree.js";
import * as view from "../editor/view.js";
import { showError, showInfo } from "./message.js";
import { previewSoon } from "./previewglue.js";
import { state, tabOfPath, viewKindOf } from "./state.js";
import { renderTabs } from "./tabs.js";

// The names of what was found in an SVG, for a message: "scripts, event attributes".
function svgWords(found) {
  const words = [];
  for (const [kind] of dangers(found)) words.push(t(`svg_${kind}`));
  return words.join(", ");
}

// A message when the text of an SVG contains what is not shown or not run (script, event attributes, HTML, addresses).
// Nothing is changed: Edit > Clean SVG does that.
export function svgNotice(tab) {
  if (viewKindOf(tab) !== "svg" || tab !== state.active) return;
  const result = cleanSvg(view.text(tab.buffer));
  if (result.ok && result.dangerous) showInfo(t("svgFound", svgWords(result.found)));
}

// The * after the name of an SVG (tab and file tree) when its text contains what svgNotice names. tab.unsafe is the
// text of the kinds (or "" for none); it is made again a moment after the last change.
let unsafeTimer = 0;

export function markUnsafe(tab) {
  const result = viewKindOf(tab) === "svg" ? cleanSvg(view.text(tab.buffer)) : null;
  const words = result?.ok && result.dangerous ? svgWords(result.found) : "";
  if (words !== (tab.unsafe || "")) {
    tab.unsafe = words;
    renderTabs();
  }
  if (tab.path && result) tree.mark(tab.path, words !== "");
}

export function markUnsafeSoon() {
  if (!state.active || viewKindOf(state.active) !== "svg") return;
  clearTimeout(unsafeTimer);
  const tab = state.active;
  function markLater() {
    if (state.tabs.includes(tab)) markUnsafe(tab);
  }
  unsafeTimer = setTimeout(markLater, 300);
}

// The file tree asks about an SVG that it shows: a file that is open is known; any other is read (not when it is big).
const SVG_LOOKED_AT = 2 * 1024 * 1024;

export async function inspectSvg(path) {
  const open = tabOfPath(path);
  if (open) { markUnsafe(open); return; }
  const result = await backend.readFile(path);
  if (result.err || typeof result.text !== "string" || result.text.length > SVG_LOOKED_AT) return;
  const found = cleanSvg(result.text);
  tree.mark(path, found.ok && found.dangerous);
}

// Edit > Clean SVG: the text is replaced by the cleaned one (one step for undo); the message says what was removed.
export function cleanSvgTab() {
  if (viewKindOf(state.active) !== "svg") return;
  const result = cleanSvg(view.text(state.active.buffer));
  if (!result.ok) {
    showError("svgBroken");
    return;
  }
  if (!result.changed) {
    showInfo(t("svgNothing"));
    return;
  }
  view.replaceAll(state.active.buffer, result.text);
  previewSoon();
  markUnsafe(state.active);
  const words = svgWords(result.found);
  showInfo(words ? t("svgCleaned", words) : t("svgCleanedPlain"));
}
