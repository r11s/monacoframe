// browser.js: a file or a page in the browser of the system (the web server of Go), the page for printing, the manual.

import * as backend from "../backend.js";
import { codePage } from "../preview/export.js";
import { stack as fontStack } from "../settings/fonts.js";
import { language, t } from "../i18n.js";
import { liveLinks, kindOf as previewKind } from "../preview/previewlib.js";
import * as preview from "../preview/preview.js";
import * as settings from "../settings/settings.js";
import * as view from "../editor/view.js";
import { wantsDark } from "./appearance.js";
import { clearError, showError, showInfo } from "./message.js";
import { previewColors, previewRequest } from "./previewglue.js";
import { canBrowse, kindOf, state } from "./state.js";
import { show } from "./tabs.js";

export async function openInBrowser(tab = state.active) {
  if (!canBrowse(tab)) return;
  await browse(tab.path, view.isDirty(tab.buffer));
}

// path: a file; unsaved: the text in the editor is not the file.
export async function browse(path, unsaved = false) {
  const result = await backend.openInBrowser(path);
  if (result.err) {
    showError(result.err, result.detail, result.name);
    return;
  }
  if (unsaved) showInfo(t("webSaved"));
  else if (result.started && result.root) showInfo(t("webStarted", result.root));
}

// View > Show as HTML: a page for the printer in the browser (print it or save it as PDF there). For a
// Markdown or HTML file it is the page as the preview shows it; for any other file the text with the
// colors of the editor and line numbers. The browser shows a copy: show it again after a change.
export async function showAsHtml(tab = state.active) {
  if (!tab || kindOf(tab) !== "editor") return;
  clearError();
  if (tab !== state.active) show(tab);
  const kind = previewKind(tab.name);
  const name = tab.name || t("untitled");
  let page = "";
  if (kind) {
    const request = { ...previewRequest(), line: 1, lineCount: 1 };
    ({ page } = await preview.makePage(request, { print: true, title: name }));
  } else {
    const { lines, colors } = await view.coloredLines(tab.buffer);
    const values = settings.get();
    page = codePage({ title: name, lines, colors, dark: wantsDark(values), fontSize: values.fontSize, fontFamily: fontStack(values.fontFamily), tabSize: values.tabSize });
  }
  const result = await backend.showPage(tab.path || `untitled:${name}`, name, liveLinks(page));
  if (result.err) showError(result.err, result.detail, result.name);
  else if (result.started && result.root) showInfo(t("webStarted", result.root));
}

// Help > Manual: the manual (frontend/manual/manual.<language>.md, in the language of the program) as a
// page in the browser, in the colors of the program. The page is made like the preview of a Markdown file.
export async function showManual() {
  clearError();
  let text = "";
  try {
    const response = await fetch(`manual/manual.${language}.md`);
    if (!response.ok) throw new Error(String(response.status));
    text = await response.text();
  } catch {
    showError("noManual");
    return;
  }
  const request = { kind: "markdown", text, path: "", folder: "", colors: previewColors(), fontSize: settings.get().fontSize, line: 1, lineCount: 1 };
  const { page } = await preview.makePage(request, { print: true, title: t("manualTitle") });
  const result = await backend.showPage(`manual:${language}`, `manual-${language}`, liveLinks(page));
  if (result.err) showError(result.err, result.detail, result.name);
  else if (result.started && result.root) showInfo(t("webStarted", result.root));
}
