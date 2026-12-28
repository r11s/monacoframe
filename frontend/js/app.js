// app.js: the controller of the user interface. It connects the editor (view.js)
// with the files (backend.js, that is Go), the tab bar and the keys.
//
// A tab is { path, name, bom, stamp, buffer }. stamp tells which content the file had
// when it was read or written last (Go checks it on saving). path is "" while the file has no name.
// There may be no tab: without a folder the start view is shown (index.html: #start), with a folder
// the place is empty.

import * as backend from "./backend.js";
import * as view from "./view.js";
import * as tree from "./tree.js";
import { ask, prompt } from "./dialog.js";
import * as settings from "./settings.js";
import * as colors from "./schemes.js";
import * as ownschemes from "./ownschemes.js";
import * as plugins from "./plugins.js";
import * as vimcolor from "./vimcolor.js";
import { copyOf, fileNameOf, stem as schemeStem } from "./schemeimport.js";
import * as quick from "./quickopen.js";
import * as picker from "./picker.js";
import * as imageview from "./imageview.js";
import * as hexview from "./hexview.js";
import * as preview from "./preview.js";
import * as datamanage from "./daten/manageui.js";
import { inDataFolder } from "./daten/manage.js";
import { create as createColumnSaver } from "./daten/columnsave.js";
import { codePage } from "./export.js";
import { stack as fontStack } from "./fonts.js";
import { kindOf as previewKind, liveLinks } from "./previewlib.js";
import { cleanSvg, dangers } from "./svgprofile.js";
import * as themepick from "./themepick.js";
import { derive, textOn } from "./contrast.js";
import * as menu from "./menu.js";
import * as help from "./help.js";
import * as popup from "./contextmenu.js";
import { copyText } from "./clipboard.js";
import { hints } from "./tablabels.js";
import { t, setLanguage, language } from "./i18n.js";

const $ = id => document.getElementById(id);
const isWindows = /Windows/i.test(navigator.userAgent);

let tabs = [];

// The file of a table (daten/columnsave.js): a rename made in the view of its columns is carried into the records and the files
// that name the column when the table is saved.
const columnSaver = createColumnSaver({
  io: {
    list: path => backend.listDir(path),
    read: path => backend.readDaten(path),
    save: (path, text, bom, stamp) => backend.save(path, text, bom, stamp),
  },
  text: (...args) => t(...args),
  ask: (message, choices) => ask(message, choices),
  openPaths: () => tabs.filter(tab => tab.path).map(tab => tab.path),
  sessions: preview.columnSessions,
  error: (code, detail, name) => showError(code, detail, name),
});
let active = null; // the tab that is shown
let shownTitle = "";

// --- Display ---
const label = tab => tab.name || t("untitled");

function renderTabs() {
  const bar = $("tabs");
  bar.replaceChildren();
  const page = settings.visible(); // the settings page has a tab of its own, at the end
  const where = hints(tabs.map(tab => tab.path || "")); // the folder, for files of the same name
  for (const [index, tab] of tabs.entries()) {
    const item = document.createElement("div");
    item.className = "tab" + (tab === active && !page ? " active" : "") + (view.isDirty(tab.buffer) ? " dirty" : "") + (tab.unsafe ? " unsafe" : "");
    item.title = (tab.path || label(tab)) + (tab.unsafe ? "\n" + t("svgUnsafeTitle", tab.unsafe) : "");
    item.setAttribute("role", "tab");

    const name = document.createElement("span");
    name.className = "tab-name";
    name.textContent = label(tab);

    const close = document.createElement("button");
    close.type = "button";
    close.className = "tab-close";
    close.tabIndex = -1;
    close.setAttribute("aria-label", t("closeTab"));
    close.addEventListener("click", event => { event.stopPropagation(); closeTab(tab); });

    item.append(name);
    if (where[index]) {
      const hint = document.createElement("span");
      hint.className = "tab-hint";
      hint.textContent = where[index];
      item.append(hint);
    }
    item.append(close);
    item.addEventListener("click", () => show(tab));
    item.addEventListener("contextmenu", event => {
      event.preventDefault();
      event.stopPropagation();
      popup.show(event.clientX, event.clientY, tabMenu(tab));
    });
    // The middle button closes, as in browsers.
    item.addEventListener("auxclick", event => { if (event.button === 1) closeTab(tab); });
    item.addEventListener("mousedown", event => { if (event.button === 1) event.preventDefault(); });
    bar.append(item);
    if (tab === active && !page) item.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  if (page) {
    const item = document.createElement("div");
    item.className = "tab settings-tab active";
    item.setAttribute("role", "tab");
    const name = document.createElement("span");
    name.className = "tab-name";
    name.textContent = t("settingsTitle");
    const close = document.createElement("button");
    close.type = "button";
    close.className = "tab-close";
    close.tabIndex = -1;
    close.setAttribute("aria-label", t("closeTab"));
    close.addEventListener("click", event => { event.stopPropagation(); settings.close(); });
    item.append(name, close);
    item.addEventListener("auxclick", event => { if (event.button === 1) settings.close(); });
    item.addEventListener("contextmenu", event => {
      event.preventDefault();
      event.stopPropagation();
      popup.show(event.clientX, event.clientY, [{ label: t("cmClose"), keys: "Mod+W", run: () => settings.close() }]);
    });
    item.addEventListener("mousedown", event => { if (event.button === 1) event.preventDefault(); });
    bar.append(item);
    item.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

// refresh shows everything that depends on the tab that is shown.
function refresh() {
  renderTabs();
  if (!active) {
    // No file: the folder, or the name of the program if there is none, and nothing in the status line.
    document.title = folderPath ? folderName(folderPath) : "MonacoFrame";
    if (document.title !== shownTitle) {
      shownTitle = document.title;
      backend.setTitle(shownTitle);
    }
    for (const id of ["language", "encoding", "eol", "position"]) $(id).textContent = "";
    showViewMode();
    return;
  }
  const text = (view.isDirty(active.buffer) ? "● " : "") + label(active);
  document.title = text + (folderPath ? " - " + folderName(folderPath) : "");
  if (document.title !== shownTitle) {
    shownTitle = document.title;
    backend.setTitle(shownTitle);
  }
  if (kindOf(active) === "hex") {
    // The bytes of the file: only its size is known here (hexview.js shows the rest).
    $("language").textContent = t("mHex");
    $("encoding").textContent = "";
    $("eol").textContent = "";
    $("position").textContent = "";
    showViewMode();
    return;
  }
  if (active.picture) {
    // A picture: its type, size in pixels and size of the file instead of the text details.
    const info = imageview.info(active.picture);
    $("language").textContent = info.type;
    $("encoding").textContent = info.dimensions;
    $("eol").textContent = info.size;
    $("position").textContent = "";
    showViewMode();
    return;
  }
  showViewMode();
  $("language").textContent = view.language(active.buffer);
  $("eol").textContent = view.eol(active.buffer);
  $("encoding").textContent = active.bom ? "UTF-8 BOM" : "UTF-8";
}

// The button in the status line: "View" or "Source" for a Markdown or SVG file or a table (a click switches), else nothing.
function showViewMode() {
  const button = $("viewmode");
  const name = previewKindOfTab();
  button.hidden = name === "";
  if (name === "") return;
  button.textContent = previewing() ? t("modeView") : t("modeSource");
  button.title = t("modeTitle");
  if (previewing()) $("position").textContent = "";
}

function showPosition({ line, column }) {
  if (active && kindOf(active) !== "editor") return; // a picture or the bytes have no cursor
  if (previewing()) return; // the rendered view has no cursor
  $("position").textContent = `${t("line")} ${line}, ${t("column")} ${column}`;
  remember(CURSOR_DELAY); // the cursor moves all the time: save it calmly
}

function showError(code, detail, name) {
  $("message").textContent = t("err_" + code, detail || name);
  $("message").classList.remove("info");
  $("message").hidden = false;
}
const clearError = () => {
  $("message").hidden = true;
  $("message").classList.remove("info");
};

// --- Tabs ---

function show(tab) {
  clearError();
  settings.close(); // the page of the settings makes room
  active = tab;
  view.activate(tab.buffer);
  layout();
  tree.setActive(tab.path);
  refresh();
  showPosition(view.position());
  remember();
}

// What a tab shows: "hex" (a file that is no text, or any file when the user asked for the bytes), "image"
// or "editor".
function kindOf(tab) {
  if (tab.binary || tab.hexMode) return "hex";
  return tab.picture ? "image" : "editor";
}

// What fills the place under the tabs: the editor, a picture, the bytes or the page of the settings.
function layout(page = settings.visible()) {
  const kind = active ? kindOf(active) : "";
  $("edit-area").hidden = page || kind !== "editor";
  const looking = previewing() && !page;
  const request = looking ? previewRequest() : null; // before the editor is hidden: it knows its first line
  $("edit-area").classList.toggle("viewing", looking);
  $("start").hidden = page || !!active || !!folderPath; // without a file and a folder: where to begin
  imageview.show(kind === "image" && !page ? active.picture : null);
  hexview.show(kind === "hex" && !page ? active : null, !!active && !active.binary && view.isDirty(active.buffer));
  if (request) preview.show(request);
  else preview.hide();
  viewTab = looking ? active : null;
  setEditorConditions();
}

// --- Rendered view of Markdown and SVG ---

// A tab of a Markdown or SVG file shows either the source (the editor) or the rendered view (preview.js), never both.
// A file that is opened starts in the view; a tab without a file starts in the source (tab.source === true).

// "markdown", "svg", "table" or "" for a tab (by the ending of its name; a table also by its place, previewlib.js).
const viewKindOf = tab => (tab && kindOf(tab) === "editor" ? previewKind(tab.name, tab.path) : "");
const previewKindOfTab = () => viewKindOf(active);
const previewing = () => !!active && previewKindOfTab() !== "" && active.source !== true;
let viewTab = null; // the tab whose view is in the frame now

// What preview.js needs to make the page of the tab that is shown.
function previewColors() {
  const css = getComputedStyle(document.documentElement);
  const read = name => css.getPropertyValue(name).trim();
  const colors = { bg: read("--bg"), fg: read("--fg"), bar: read("--bar"), line: read("--line") };
  colors.link = textOn(colors.bg, [read("--accent"), colors.fg]);
  return colors;
}

function previewRequest() {
  return {
    kind: previewKindOfTab(),
    text: view.text(active.buffer),
    path: active.path,
    folder: folderPath || "",
    colors: previewColors(),
    fontSize: settings.get().fontSize,
    // The place in the text: the view keeps its own, the editor tells where it is.
    line: viewTab === active && preview.visible() ? preview.topLine() || 1 : view.topLine(),
    lineCount: view.lineCount(active.buffer),
    alt: active.name,
  };
}

// The focus goes to what the tab shows: the editor or the rendered view (so that the arrow keys scroll it).
function focusContent() {
  if (previewing() && !settings.visible()) preview.focus();
  else view.focus();
}

// The editor has a new size after it was hidden: Monaco needs a moment before a line can be put at its top.
const afterLayout = run => requestAnimationFrame(() => requestAnimationFrame(run));

// The text, the colors or the name changed: the page is made again (after a short pause).
function previewSoon() {
  if (previewing() && !settings.visible()) preview.update(previewRequest());
}

// View > Source / Rendered View (Ctrl/Cmd+Shift+V, the button in the status line): a Markdown or SVG file shows its
// source or its rendered view. The place in the text stays.
function togglePreview(tab = active) {
  if (!viewKindOf(tab)) return;
  if (tab !== active) show(tab);
  const line = previewing() && viewTab === active ? preview.topLine() : 0;
  active.source = previewing();
  layout();
  refresh();
  if (active.source) {
    afterLayout(() => {
      if (line > 1 && active) view.scrollToLine(line);
      focusContent();
    });
  } else {
    focusContent();
  }
  remember();
}

// The form of a record changed the data file: the new text is written (the same way as Ctrl+S: the check for a change
// from outside, the question if there is one) and then the tab has it (a step that undo takes back). Not saved (an error,
// or the person said no): the tab is as it was. The text is in the writing style of daten/FORMAT.md: LF, no BOM.
async function changeTable(text) {
  const tab = active;
  if (!tab || !previewing()) return false;
  return save(tab, { text, bom: false });
}

// The columns of the table file were changed in the view: the new text goes into the tab (a step that undo takes back) and is
// not saved; Ctrl+S saves it and carries renames along (columnsave.js).
function changeColumns(text) {
  const tab = active;
  if (!tab || !previewing()) return;
  view.replaceAll(tab.buffer, text, { lf: true });
}

// A double click in the view of a Markdown file: the source, with the cursor at that line.
function editAt(line) {
  if (!active || !previewing()) return;
  active.source = true;
  layout();
  refresh();
  afterLayout(() => view.goToLine(line));
  remember();
}

// --- SVG: what a picture may contain (svgprofile.js) ---

// The names of what was found in an SVG, for a message: "scripts, event attributes".
const svgWords = found => dangers(found).map(([kind]) => t("svg_" + kind)).join(", ");

// A message when the text of an SVG contains what is not shown or not run (script, event attributes, HTML, addresses).
// Nothing is changed: Edit > Clean SVG does that.
function svgNotice(tab) {
  if (viewKindOf(tab) !== "svg" || tab !== active) return;
  const result = cleanSvg(view.text(tab.buffer));
  if (result.ok && result.dangerous) showInfo(t("svgFound", svgWords(result.found)));
}

// The * after the name of an SVG (tab and file tree) when its text contains what svgNotice names. tab.unsafe is the
// text of the kinds (or "" for none); it is made again a moment after the last change.
let unsafeTimer = 0;
function markUnsafe(tab) {
  const result = viewKindOf(tab) === "svg" ? cleanSvg(view.text(tab.buffer)) : null;
  const words = result && result.ok && result.dangerous ? svgWords(result.found) : "";
  if (words !== (tab.unsafe || "")) {
    tab.unsafe = words;
    renderTabs();
  }
  if (tab.path && result) tree.mark(tab.path, words !== "");
}
function markUnsafeSoon() {
  if (!active || viewKindOf(active) !== "svg") return;
  clearTimeout(unsafeTimer);
  const tab = active;
  unsafeTimer = setTimeout(() => { if (tabs.includes(tab)) markUnsafe(tab); }, 300);
}

// The file tree asks about an SVG that it shows: a file that is open is known; any other is read (not when it is big).
const SVG_LOOKED_AT = 2 * 1024 * 1024;
async function inspectSvg(path) {
  const open = tabs.find(tab => tab.path && samePath(tab.path, path));
  if (open) { markUnsafe(open); return; }
  const result = await backend.readFile(path);
  if (result.err || typeof result.text !== "string" || result.text.length > SVG_LOOKED_AT) return;
  const found = cleanSvg(result.text);
  tree.mark(path, found.ok && found.dangerous);
}

// Edit > Clean SVG: the text is replaced by the cleaned one (one step for undo); the message says what was removed.
function cleanSvgTab() {
  if (viewKindOf(active) !== "svg") return;
  const result = cleanSvg(view.text(active.buffer));
  if (!result.ok) {
    showError("svgBroken");
    return;
  }
  if (!result.changed) {
    showInfo(t("svgNothing"));
    return;
  }
  view.replaceAll(active.buffer, result.text);
  previewSoon();
  markUnsafe(active);
  const words = svgWords(result.found);
  showInfo(words ? t("svgCleaned", words) : t("svgCleanedPlain"));
}

// Shows a message that is no error (the bar of the errors, in the colors of the bar).
function showInfo(text) {
  $("message").textContent = text;
  $("message").classList.add("info");
  $("message").hidden = false;
}

// View > Open in Browser: a saved file in the browser of the system, at its address on the web server
// (the opened folder is the site). Scripts run there, web pictures load, and it can be printed. The
// browser shows the file on the disk, so unsaved changes are not in it.
const canBrowse = tab => !!tab && !!tab.path && !tab.binary && kindOf(tab) !== "hex" && !inDataFolder(tab.path);
async function openInBrowser(tab = active) {
  if (!canBrowse(tab)) return;
  await browse(tab.path, view.isDirty(tab.buffer));
}
// path: a file; unsaved: the text in the editor is not the file.
async function browse(path, unsaved = false) {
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
async function showAsHtml(tab = active) {
  if (!tab || kindOf(tab) !== "editor") return;
  clearError();
  if (tab !== active) show(tab);
  const kind = previewKind(tab.name, tab.path);
  const name = tab.name || t("untitled");
  let page = "";
  if (kind) {
    const request = { ...previewRequest(), line: 1, lineCount: 1 };
    ({ page } = await preview.makePage(request, { print: true, title: name }));
  } else {
    const { lines, colors } = await view.coloredLines(tab.buffer);
    const s = settings.get();
    page = codePage({ title: name, lines, colors, dark: wantsDark(s), fontSize: s.fontSize, fontFamily: fontStack(s.fontFamily), tabSize: s.tabSize });
  }
  const result = await backend.showPage(tab.path || "untitled:" + name, name, liveLinks(page));
  if (result.err) showError(result.err, result.detail, result.name);
  else if (result.started && result.root) showInfo(t("webStarted", result.root));
}

// Help > Manual: the manual (frontend/manual/manual.<language>.md, in the language of the program) as a
// page in the browser, in the colors of the program. The page is made like the preview of a Markdown file.
async function showManual() {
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
  const result = await backend.showPage("manual:" + language, "manual-" + language, liveLinks(page));
  if (result.err) showError(result.err, result.detail, result.name);
  else if (result.started && result.root) showInfo(t("webStarted", result.root));
}

// The label of the switch: it says what a click shows.
const switchLabel = tab => t(tab && tab.source !== true ? "mViewSource" : "mViewRendered");

// The entries for showing a file (view, browser, page for printing) in the context menus.
function previewEntries(tab) {
  const entries = [];
  if (viewKindOf(tab)) entries.push({ label: switchLabel(tab), keys: "Mod+Shift+V", run: () => togglePreview(tab) });
  if (viewKindOf(tab) === "svg") entries.push({ label: t("mSvgClean"), run: () => { if (tab !== active) show(tab); cleanSvgTab(); } });
  if (canBrowse(tab)) entries.push({ label: t("mOpenBrowser"), run: () => openInBrowser(tab) });
  if (kindOf(tab) === "editor") entries.push({ label: t("mShowHtml"), run: () => showAsHtml(tab) });
  return entries;
}

// The right click in the preview.
function previewMenu(x, y) {
  if (!active) return;
  popup.show(x, y, previewEntries(active));
}

// The entries of the context menu of the editor (Monaco shows them where the conditions hold).
function editorMenuActions() {
  return [
    { id: "preview", label: t("mViewRendered"), when: "mfPreviewable", run: () => togglePreview() },
    { id: "svgclean", label: t("mSvgClean"), when: "mfSvg", run: cleanSvgTab },
    { id: "browser", label: t("mOpenBrowser"), when: "mfBrowse", run: () => openInBrowser() },
    { id: "showhtml", label: t("mShowHtml"), when: "mfShowHtml", run: () => showAsHtml() },
    { id: "format", label: t("mFormat"), when: "mfFormat", run: formatDocument },
    // The word wrap: the entry says what a click does (a menu of Monaco has no check marks).
    { id: "wrap", label: t(settings.get().wordWrap === "on" ? "cmWrapOff" : "cmWrapOn"), when: "mfAlways", run: toggleWrap },
  ];
}
function toggleWrap() {
  const s = settings.get();
  settings.update({ wordWrap: s.wordWrap === "on" ? "off" : "on" });
}
function setEditorConditions() {
  view.setCondition("mfAlways", true);
  const name = active && kindOf(active) === "editor" ? previewKind(active.name, active.path) : "";
  view.setCondition("mfPreviewable", name !== "");
  view.setCondition("mfSvg", name === "svg");
  view.setCondition("mfBrowse", canBrowse(active));
  view.setCondition("mfShowHtml", !!active && kindOf(active) === "editor");
  view.setCondition("mfFormat", !!active && kindOf(active) === "editor" && view.canFormat(active.buffer));
}

// View > Hex View: the bytes of the file on the disk instead of the text or the picture, and back.
function toggleHex() {
  if (!active || active.binary || !active.path) return;
  active.hexMode = !active.hexMode;
  layout();
  refresh();
  if (!active.hexMode && !active.picture) focusContent();
}

// A picture is decoded (or cannot be): its size is known now.
function pictureLoaded(picture, ok) {
  const tab = tabs.find(x => x.picture === picture);
  if (!tab) return;
  if (!ok) {
    // Not a picture after all (damaged, or the ending lies): no tab with nothing in it.
    discard(tab);
    showError("badImage", picture.name);
  } else if (active === tab) {
    refresh();
  }
}

// addTab opens a text, or a picture ({ image, mime }: bytes as base64), in a new tab and shows it. A picture
// has an empty text for the tab, which is never shown: all the rest (tabs, closing, the session) is the same.
function addTab({ path, name, text, bom, stamp = "", image, mime, binary = false }) {
  const picture = image ? imageview.make({ image, mime, name }, pictureLoaded) : null;
  const shownAsText = !picture && !binary;
  const tab = { path, name, bom, stamp, picture, binary, hexMode: false, hexOffset: 0, buffer: view.createBuffer(shownAsText ? text : "", shownAsText ? path : undefined) };
  tabs.push(tab);
  show(tab);
  return tab;
}

const samePath = (a, b) => (isWindows ? a.toLowerCase() === b.toLowerCase() : a === b);

// openResult shows a file that Go has read. The answer is { err, detail, ... }.
// A file that is open already is only shown. A lone empty tab without a name
// is replaced.
function openResult(result) {
  if (result.err) {
    showError(result.err, result.detail, result.name);
    return false;
  }
  clearError();
  noteRecent("file", result.path);
  const open = tabs.find(tab => tab.path && samePath(tab.path, result.path));
  if (open) {
    show(open);
    return true;
  }
  const lone = tabs.length === 1 ? tabs[0] : null;
  const replace = lone && !lone.path && !view.isDirty(lone.buffer) && view.isEmpty(lone.buffer);
  const added = addTab(result);
  if (replace) discard(lone);
  svgNotice(added);
  markUnsafe(added);
  return true;
}

// discard takes a tab away without asking. After the last one there is no tab (the start view, or
// an empty place with a folder).
function discard(tab) {
  const index = tabs.indexOf(tab);
  tabs.splice(index, 1);
  if (tab === active) {
    active = null;
    if (tabs.length === 0) {
      tree.setActive("");
      layout();
      refresh();
    } else {
      show(tabs[Math.min(index, tabs.length - 1)]);
    }
  } else {
    renderTabs();
  }
  if (tab.picture) imageview.release(tab.picture);
  if (tab.path) preview.columnSessions.forget(tab.path);
  view.dispose(tab.buffer);
  remember();
}

// Asks about unsaved changes of a tab. true: go on, false: the user cancelled.
async function confirmDiscard(tab) {
  if (!view.isDirty(tab.buffer)) return true;
  if (tab !== active) show(tab); // so the user sees which one it is
  const choice = await ask(t("askSave", label(tab)), [
    { id: "yes", label: t("yes") },
    { id: "no", label: t("no") },
    { id: "cancel", label: t("cancel") },
  ]);
  if (choice === "cancel") return false;
  if (choice === "no") return true;
  return save(tab);
}

async function closeTab(tab) {
  if (!tab) return; // File > Close File without a file
  if (!(await confirmDiscard(tab))) return;
  discard(tab);
  if (active) focusContent();
}

// closeMany closes tabs one after the other, asking about unsaved changes of each; it stops when the
// user cancels one.
async function closeMany(list) {
  for (const tab of list) {
    if (!tabs.includes(tab)) continue;
    if (!(await confirmDiscard(tab))) break;
    discard(tab);
  }
  if (active) focusContent();
}

// The path of a file relative to the folder of the file tree (the separators of the system), or null.
const relativePath = path => tree.relative(path);

// The context menu of a tab (right click), as in VS Code.
function tabMenu(tab) {
  const index = tabs.indexOf(tab);
  const named = !!tab.path;
  const inFolder = named && relativePath(tab.path) !== null;
  return [
    { label: t("cmClose"), keys: "Mod+W", run: () => closeTab(tab) },
    { label: t("cmCloseOthers"), disabled: tabs.length < 2, run: () => closeMany(tabs.filter(x => x !== tab)) },
    { label: t("cmCloseRight"), disabled: index === tabs.length - 1, run: () => closeMany(tabs.slice(index + 1)) },
    { label: t("cmCloseSaved"), run: () => closeMany(tabs.filter(x => !view.isDirty(x.buffer))) },
    { label: t("cmCloseAll"), run: () => closeMany([...tabs]) },
    "-",
    { label: t("cmCopyPath"), keys: "Shift+Alt+C", disabled: !named, run: () => copyText(tab.path) },
    { label: t("cmCopyRelative"), disabled: !inFolder, run: () => copyText(relativePath(tab.path)) },
    "-",
    { label: tree.revealLabel(), keys: tree.revealKeys, disabled: !named, run: async () => {
      const result = await backend.reveal(tab.path);
      if (result.err) showError(result.err, result.detail, result.name);
    } },
    { label: t("cmRevealTree"), disabled: !inFolder, run: () => revealInTree(tab.path) },
    ...(previewEntries(tab).length ? ["-", ...previewEntries(tab)] : []),
  ];
}

// Shows a file in the file tree: opens the side bar and the folders above it.
function revealInTree(path) {
  $("side").hidden = false;
  $("splitter").hidden = false;
  tree.reveal(path);
  remember();
}

// An item of the file tree has another path (renamed, moved): the tabs of the files in it follow.
function pathChanged(from, to) {
  const prefix = from + (isWindows ? "\\" : "/");
  const startsWith = (path, start) => (isWindows ? path.toLowerCase().startsWith(start.toLowerCase()) : path.startsWith(start));
  for (const tab of tabs) {
    if (!tab.path) continue;
    let target = "";
    if (samePath(tab.path, from)) target = to;
    else if (startsWith(tab.path, prefix)) target = to + tab.path.slice(from.length);
    if (!target) continue;
    tab.path = target;
    tab.name = target.split(/[\\/]/).pop();
    view.rename(tab.buffer, target);
  }
  tree.setActive(active ? active.path : "");
  layout();
  refresh();
  remember();
}

// An item of the file tree is gone: tabs of its files without changes are closed. A tab with changes
// stays, without a path: its text is not lost, and saving asks for a name.
function pathGone(path) {
  const prefix = path + (isWindows ? "\\" : "/");
  const startsWith = (p, start) => (isWindows ? p.toLowerCase().startsWith(start.toLowerCase()) : p.startsWith(start));
  const gone = tabs.filter(tab => tab.path && (samePath(tab.path, path) || startsWith(tab.path, prefix)));
  for (const tab of gone) {
    if (view.isDirty(tab.buffer)) {
      tab.path = "";
      tab.stamp = "";
      view.rename(tab.buffer, "");
    } else {
      discard(tab);
    }
  }
  tree.setActive(active ? active.path : "");
  refresh();
  remember();
}

// Next or previous tab, around the end.
function step(direction) {
  if (tabs.length < 2) return;
  show(tabs[(tabs.indexOf(active) + direction + tabs.length) % tabs.length]);
}

// --- Files ---

function newTab() {
  clearError();
  addTab({ path: "", name: "", text: "", bom: false }).source = true; // without a file: the source
}

async function open() {
  const result = await backend.openDialog();
  if (!result.cancelled) openResult(result);
  focusContent();
}

// true: saved, false: not saved (error or cancelled). instead: { text, bom } write this text (the form of a table made
// it) instead of the text of the tab; only when it is written does the tab get it, so a failure leaves the tab as it was.
async function save(tab = active, instead = null) {
  if (!tab) return false; // no file: nothing to save
  if (tab.picture || tab.binary) return true; // a picture or a binary file is only shown
  if (!tab.path) return saveAs(tab);
  const text = instead ? instead.text : view.text(tab.buffer);
  const bom = instead ? instead.bom : tab.bom;
  // The file of a table: the columns that were renamed in the view are carried along into the other files first.
  const carried = instead ? null : await columnSaver.prepare(tab.path, text);
  if (carried && !carried.ok) return false;
  const stop = async () => { if (carried) await carried.undo(); };
  let result = await backend.save(tab.path, text, bom, tab.stamp);
  if (result.err === "changed") {
    // Someone else changed the file since it was read here.
    if (tab !== active) show(tab);
    const choice = await ask(t("changedAsk", label(tab)), [
      { id: "overwrite", label: t("overwrite") },
      ...(instead ? [] : [{ id: "saveas", label: t("saveAsDots") }]),
      { id: "cancel", label: t("cancel") },
    ]);
    if (choice === "cancel") { await stop(); return false; }
    if (choice === "saveas") { await stop(); return saveAs(tab); }
    result = await backend.save(tab.path, text, bom, ""); // no check
  }
  if (result.err) {
    await stop();
    showError(result.err, result.detail, tab.name);
    return false;
  }
  if (carried) carried.done();
  clearError();
  if (instead) {
    view.replaceAll(tab.buffer, text, { lf: true }); // the text of the file is the text of the tab
    tab.bom = bom;
  }
  tab.stamp = result.stamp;
  view.markSaved(tab.buffer);
  refresh();
  if (tab === active && tab.hexMode) layout(); // the bytes are the new ones
  schemeFileSaved(tab.path);
  svgNotice(tab);
  return true;
}

async function saveAs(tab = active) {
  if (!tab || tab.picture || tab.binary) return false;
  const result = await backend.saveAs(tab.name, view.text(tab.buffer), tab.bom);
  if (result.cancelled) return false;
  if (result.err) {
    showError(result.err, result.detail, result.name);
    return false;
  }
  clearError();
  // The file may be open in another tab already: that one is replaced by this.
  const other = tabs.find(x => x !== tab && x.path && samePath(x.path, result.path));
  tab.path = result.path;
  tab.name = result.name;
  tab.stamp = result.stamp;
  view.rename(tab.buffer, result.path);
  view.markSaved(tab.buffer);
  if (other) discard(other);
  tree.setActive(active ? active.path : "");
  layout(); // the new name may be one that has a preview
  refresh();
  remember();
  return true;
}

// --- Quitting ---

let quitting = false;

// unsavedChoice asks once about all files with unsaved changes, in one dialog that names them:
// "yes" (Save All), "no" (Don't Save) or "cancel".
function unsavedChoice(changed) {
  const shown = changed.slice(0, 8).map(tab => "• " + label(tab));
  if (changed.length > shown.length) shown.push(t("moreFiles", changed.length - shown.length));
  return ask(t("unsavedAsk", shown.join("\n")), [
    { id: "yes", label: t("saveAll") },
    { id: "no", label: t("no") },
    { id: "cancel", label: t("cancel") },
  ]);
}

// closeAllTabs closes every tab, after one question about the unsaved files. false: the user
// cancelled (or a save failed) and nothing was closed.
async function closeAllTabs() {
  const changed = tabs.filter(tab => view.isDirty(tab.buffer));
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
  for (const tab of [...tabs]) discard(tab);
  return true;
}

// closeWindow is called when Go wants this window to close: its close button, File > Quit and Cmd+Q (the
// last one for every window in turn). It always asks once, in one dialog that names the files with
// unsaved changes, if there are any; without any it asks whether to close, except for the later windows
// of a quit that was confirmed already. The last window ends the program.
async function closeWindow() {
  if (quitting || $("ask").open) return; // already asking
  quitting = true;
  let done = false;
  try {
    const before = active;
    const info = await backend.closeInfo();
    const changed = tabs.filter(tab => view.isDirty(tab.buffer));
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
    if (before && tabs.includes(before)) show(before); // the tab that was shown
    await saveNow();
    done = true;
    await backend.closeNow();
  } finally {
    if (!done) backend.cancelClose(); // a quit that was under way ends
    quitting = false;
  }
}

// File > Quit: Go asks every window, one after the other, this one first.
const quitAll = () => backend.quitAll();

// --- Folder and side bar ---

// showFolder fills the side bar with a folder.
async function showFolder({ path, name }) {
  await tree.setRoot(path, name);
  $("side").classList.add("has-root");
  $("side-title").textContent = name;
  $("refresh").hidden = false;
  tree.setActive(active ? active.path : "");
  folderPath = path;
  noteRecent("folder", path);
  backend.setFolder(path);
  layout(); // with a folder the start view is gone
  refresh(); // the title names the folder
  remember();
}

// File > Close Folder: all files are closed (one question about unsaved changes) and the file tree is
// empty again. Nothing happens if the user cancels.
async function closeFolder() {
  if (!folderPath) return;
  if (!(await closeAllTabs())) return;
  clearError();
  tree.clearRoot();
  folderPath = "";
  $("side").classList.remove("has-root");
  $("side-title").textContent = "";
  $("refresh").hidden = true;
  backend.setFolder("");
  layout(); // no file and no folder: the start view
  refresh();
  remember();
}

// File > New Window: another window without a folder, next to this one.
async function newWindow() {
  const result = await backend.newWindow();
  if (result.err) showError(result.err, result.detail, result.name);
}

// File > Open Folder in New Window: a window of its own for a folder. If another window shows the folder
// already, that one comes to the front.
async function openFolderInNewWindow() {
  const result = await backend.openFolderInNewWindow();
  if (result.cancelled) return;
  if (result.err) showError(result.err, result.detail, result.name);
  else clearError();
}

async function openFolder() {
  const result = await backend.openFolderDialog();
  if (result.cancelled) return;
  if (result.err) {
    showError(result.err, result.detail, result.name);
    return;
  }
  await switchFolder(result);
}

// switchFolder shows a folder that was chosen ({ path, name }), by the dialog or from the list of the
// folders opened last.
async function switchFolder(result) {
  clearError();
  // Another folder replaces the work: its files are closed, after one question about unsaved changes
  // (as in VS Code). The same folder again, or the first folder, leaves the open files alone.
  if (folderPath && !sameFolder(result.path, folderPath) && !(await closeAllTabs())) return;
  $("side").hidden = false;
  $("splitter").hidden = false;
  schemeFileSaved(result.path);
  await showFolder(result);
}

// File > Recent Folders / Recent Files: the folders or the files opened last, newest first, in a list to
// search in (picker.js). What is open already is left out. The last line empties both lists.
async function openRecent(kind) {
  const folders = kind === "folder";
  const list = (await backend.recent()) || [];
  const wanted = list.filter(item => item.kind === kind && (folders
    ? !(folderPath && sameFolder(item.path, folderPath))
    : !tabs.some(tab => tab.path && samePath(tab.path, item.path))));
  if (wanted.length === 0) {
    showInfo(t(folders ? "recentNoneFolders" : "recentNoneFiles"));
    return;
  }
  const items = wanted.map(item => {
    const name = folderName(item.path);
    const parent = item.path.slice(0, item.path.length - name.length).replace(/[\\/]+$/, "");
    return { name, detail: parent, value: item };
  });
  items.push({ name: t("recentClear"), detail: "", value: null });
  picker.open({
    placeholder: t(folders ? "recentPlaceholderFolders" : "recentPlaceholderFiles"),
    hint: t(folders ? "recentHintFolders" : "recentHint"),
    items,
    current: 0,
    preview: () => {},
    accept: async (item, shift) => {
      if (!item) await backend.clearRecent();
      else if (folders && shift) {
        const result = await backend.openFolderWindow(item.path);
        if (result.err) showError(result.err, result.detail, result.name);
      } else if (folders) await switchFolder({ path: item.path, name: folderName(item.path) });
      else openResult(await backend.readFile(item.path));
      focusContent();
    },
    cancel: () => focusContent(),
  });
}

// noteRecent tells Go that a folder or file was opened by the user (not while the last session is built
// again), for File > Open Recent.
function noteRecent(kind, path) {
  if (restoring || !path) return;
  backend.noteRecent(kind, path).catch(() => {});
}

const sameFolder = (a, b) => {
  const clean = path => path.replace(/[\\/]+$/, "");
  return isWindows ? clean(a).toLowerCase() === clean(b).toLowerCase() : clean(a) === clean(b);
};

// quickOpen (Ctrl+P): search a file of the folder by a few letters of its name.
// Without a folder it first asks for one.
async function quickOpen() {
  if (!folderPath) {
    await openFolder();
    if (!folderPath) return;
  }
  const root = folderPath;
  const sep = isWindows ? "\\" : "/";
  const prefix = root.replace(/[\\/]+$/, "") + sep;
  const inside = path => path && (isWindows ? path.toLowerCase().startsWith(prefix.toLowerCase()) : path.startsWith(prefix));
  // The files of the open tabs come first, the newest tab first.
  const recent = tabs.map(tab => tab.path).filter(inside).reverse()
    .map(path => path.slice(prefix.length).replaceAll("\\", "/"));
  quick.open({
    files: backend.listFiles(root),
    recent,
    choose: async relative => openResult(await backend.readFile(prefix + (isWindows ? relative.replaceAll("/", "\\") : relative))),
  });
}

// --- Color schemes of the user (~/.monacoframe/themes) ---

// The first problem of the files, with the place (vim/name.json) and how many more there are.
function showSchemeProblems(problems) {
  const first = problems[0];
  const more = problems.length > 1 ? ` (+${problems.length - 1})` : "";
  showError("badTheme", `${first.kind}/${first.file}: ${first.message}${more}`);
}

// reloadSchemes reads the files again and uses them: what a changed file looks like, a scheme that
// is gone is replaced by the standard colors. The page of the settings lists the new names.
async function reloadSchemes() {
  const { problems } = await ownschemes.reload();
  const s = settings.get();
  const gone = {};
  if (s.schemeLight !== colors.standard && !colors.find(s.schemeLight)) gone.schemeLight = colors.standard;
  if (s.schemeDark !== colors.standard && !colors.find(s.schemeDark)) gone.schemeDark = colors.standard;
  if (Object.keys(gone).length) settings.update(gone);
  else applyAppearance(s);
  settings.retranslate();
  if (problems.length) showSchemeProblems(problems);
}

// Edit > Format Document (Shift+Alt+F): JSON gets the usual layout. Text that is no JSON stays as it is, and the
// message says where the mistake is.
function formatDocument() {
  if (!active || kindOf(active) !== "editor") return;
  const result = view.formatDocument(active.buffer);
  if (result.error) showError("badJson", `${result.error}, ${t("atLine", result.line, result.column)}`);
  else if (result.done || result.same) clearError();
  focusContent();
}

// --- Plugins (Help > Plugins …) ---

// Plugins were installed, removed, switched on or off, here or in another window: read them again, use what they
// give (a scheme that is gone is replaced by the standard colors) and show the new list if the window is open.
async function pluginsChanged() {
  await plugins.load();
  await useColorizer();
  await reloadSchemes();
  help.updatePlugins(plugins.all(), plugins.folder());
}

// The plugin that colors text (vimcolor.js) is loaded, changed or let go. The colors of the editor are set again by the
// caller (reloadSchemes, the settings), because they depend on whether there is such a plugin.
async function useColorizer() {
  const { id, url } = plugins.colorizer();
  const problem = await vimcolor.use(url);
  if (problem) plugins.fail(id, problem);
}

const pluginError = result => t("err_" + result.err, result.detail || result.name);

// What the buttons of the window do. Each answers with the line for the top of the window.
const pluginActions = {
  toggle: async plugin => {
    const result = await backend.setPluginEnabled(plugin.id, plugin.disabled);
    return result.err ? pluginError(result) : "";
  },
  remove: async plugin => {
    const answer = await ask(t("pluginRemoveAsk", plugin.name), [{ id: "yes", label: t("pluginRemoveYes") }, { id: "no", label: t("cancel") }]);
    if (answer !== "yes") return "";
    const result = await backend.removePlugin(plugin.id);
    return result.err ? pluginError(result) : t("pluginRemoved", plugin.name);
  },
  install: async kind => {
    let result = await backend.installPlugin(kind);
    if (result.cancelled) return "";
    // A plugin with code runs in the window with the rights of the program: the user says yes first.
    if (result.err === "pluginCode") {
      const answer = await ask(t("pluginCodeAsk", result.name), [{ id: "yes", label: t("pluginCodeYes") }, { id: "no", label: t("cancel") }]);
      if (answer !== "yes") return "";
      result = await backend.installPluginAt(result.path);
    }
    return result.err ? pluginError(result) : t("pluginInstalled", result.name);
  },
};

// A file of the color schemes of the user was saved: the scheme is read again and shows at once.
const schemeFileSaved = path => {
  if (ownschemes.isThemeFile(path, isWindows)) reloadSchemes();
};

// File > New Color Scheme from the Current One: copies the scheme that is shown as a file into
// ~/.monacoframe/themes/vim (a scheme of Vim) or /monaco (the standard colors; a scheme of the user
// stays what it is), uses it and opens the file to edit it.
async function newColorScheme() {
  await ownschemes.reload();
  const s = settings.get();
  const dark = wantsDark(s);
  const scheme = colors.find(dark ? s.schemeDark : s.schemeLight) || null; // null: the standard colors
  const kind = scheme ? (scheme.own ? scheme.own.kind : "vim") : "monaco";
  // The user names it: the name is shown in the lists and is the name of the file.
  const taken = new Set(ownschemes.names(kind).map(file => schemeStem(file).toLowerCase()));
  const name = await prompt(t("schemeNameAsk", scheme ? scheme.name : "MonacoFrame"), {
    ok: t("schemeNameCreate"),
    cancel: t("cancel"),
    placeholder: t("schemeNamePlaceholder"),
    check: value => {
      const file = fileNameOf(value);
      if (!file) return { ok: false };
      return taken.has(schemeStem(file).toLowerCase()) ? { ok: false, error: t("schemeNameTaken") } : { ok: true };
    },
  });
  if (name === null) {
    focusContent();
    return;
  }
  const file = fileNameOf(name);
  // The standard colors are the ones of style.css: asked from the page.
  const computed = getComputedStyle(document.documentElement);
  const read = variable => computed.getPropertyValue(variable).trim();
  const ui = { bg: read("--bg"), fg: read("--fg"), bar: read("--bar"), line: read("--line"), accent: read("--accent"),
    errorBg: read("--error-bg"), errorFg: read("--error-fg") };
  const copy = copyOf(scheme, dark, ui, name);
  const created = await backend.createTheme(copy.kind, file, copy.text);
  if (created.err) {
    showError(created.err, created.detail, file);
    return;
  }
  await reloadSchemes();
  const id = `own:${copy.kind}/${schemeStem(file)}`;
  if (colors.find(id)) settings.update({ [dark ? "schemeDark" : "schemeLight"]: id });
  openResult(await backend.readFile(created.path));
}

// pickTheme (File > Color Theme Light / Dark, Ctrl+K Ctrl+T): the color themes of one look in a list, by
// name. Moving through it shows each theme at once; Enter keeps the one that is shown, Esc brings back the
// old one. A theme of the look that is not shown changes the look too (themepick.js). Without a look: the
// one that is shown.
async function pickTheme(type) {
  await reloadSchemes(); // files that were made or changed outside
  const s = settings.get();
  const dark = type ? type === "dark" : wantsDark(s);
  const list = themepick.items(dark ? "dark" : "light");
  const now = themepick.current(s, dark);
  const look = theme => ({ ...settings.get(), ...themepick.patch(theme, settings.get(), darkQuery.matches) });
  picker.open({
    placeholder: t(dark ? "themePlaceholderDark" : "themePlaceholderLight"),
    hint: t("themeHint"),
    items: list.map(theme => ({ name: theme.name, detail: theme.kind ? t("themeOwn", theme.kind) : "", value: theme })),
    current: list.findIndex(theme => theme.id === now.id),
    preview: theme => applyAppearance(look(theme)),
    accept: theme => settings.update(themepick.patch(theme, settings.get(), darkQuery.matches)),
    cancel: () => applyAppearance(settings.get()),
  });
}

function toggleSide() {
  const hide = !$("side").hidden;
  $("side").hidden = hide;
  $("splitter").hidden = hide;
  if (!hide) $("tree").focus();
  else focusContent();
  remember();
}

// sideWidth sets the width of the side bar.
let currentSideWidth = 260;
function sideWidth(width) {
  currentSideWidth = Math.round(width);
  document.documentElement.style.setProperty("--side-w", width + "px");
}

// The splitter between side bar and editor: drag to change the width.
function setupSplitter() {
  const splitter = $("splitter");
  splitter.addEventListener("pointerdown", event => {
    splitter.setPointerCapture(event.pointerId);
    splitter.classList.add("drag");
  });
  splitter.addEventListener("pointermove", event => {
    if (!splitter.hasPointerCapture(event.pointerId)) return;
    const width = Math.max(140, Math.min(window.innerWidth - 200, event.clientX));
    sideWidth(width);
  });
  splitter.addEventListener("pointerup", event => {
    splitter.releasePointerCapture(event.pointerId);
    splitter.classList.remove("drag");
    remember();
  });
}

// --- Session ---
//
// What is remembered between two runs: the folder of the tree, the side bar and
// the tabs that have a file, with their cursors. Go keeps it as it is (JSON)
// and puts the place of the window with it. Texts that were not saved are not
// remembered: the program asks about them when it is closed.

let folderPath = "";
let restoring = true; // nothing is saved while the last session is built again
let saveTimer = 0;
let saveDue = 0;      // when the planned save is due (ms, Date.now)
let lastSaved = "";   // the text that was saved last

// How long after a change the session is saved. Tabs, folder and side bar are
// rare changes; the cursor moves all the time, so it may wait longer.
const SAVE_DELAY = 1000;
const CURSOR_DELAY = 5000;

function sessionState() {
  return {
    version: 1,
    folder: folderPath,
    side: { visible: !$("side").hidden, width: currentSideWidth },
    tabs: tabs.filter(tab => tab.path).map(tab => ({ path: tab.path, ...view.cursorOf(tab.buffer), ...(tab.source === true ? { source: true } : {}) })),
    active: active && active.path ? active.path : "",
  };
}

// remember plans a save. Many changes in a row make one write: the one that
// is due first stays, a later one does not push it back.
function remember(delay = SAVE_DELAY) {
  if (restoring) return;
  const due = Date.now() + delay;
  if (saveTimer && due >= saveDue) return;
  clearTimeout(saveTimer);
  saveDue = due;
  saveTimer = setTimeout(saveNow, delay);
}

// saveNow writes the session, unless it is the same as the last one.
function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  if (restoring) return Promise.resolve();
  const json = JSON.stringify(sessionState());
  if (json === lastSaved) return Promise.resolve();
  lastSaved = json;
  return backend.saveSession(json);
}

// restore builds the last session again. Files and folders that are gone are
// left out without a message.
async function restore(json) {
  let saved = null;
  try { saved = json ? JSON.parse(json) : null; } catch { /* damaged: start empty */ }
  if (!saved || typeof saved !== "object") return;

  if (saved.side && saved.side.visible === false) {
    $("side").hidden = true;
    $("splitter").hidden = true;
  }
  if (saved.side && saved.side.width >= 140) sideWidth(Math.min(saved.side.width, window.innerWidth - 200));

  if (typeof saved.folder === "string" && saved.folder) {
    const listing = await backend.listDir(saved.folder);
    if (!listing.err) await showFolder({ path: saved.folder, name: folderName(saved.folder) });
  }
  for (const item of Array.isArray(saved.tabs) ? saved.tabs : []) {
    if (!item || typeof item.path !== "string") continue;
    const result = await backend.readFile(item.path);
    if (result.err || !openResult(result)) continue;
    view.setCursor({ line: item.line, column: item.column });
    if (item.source === true && active && viewKindOf(active)) { // the source was shown, not the view
      active.source = true;
      layout();
      refresh();
    }
  }
  const wanted = tabs.find(tab => tab.path && saved.active && samePath(tab.path, saved.active));
  if (wanted) show(wanted);
  clearError();
}

// The last part of a path, for the title of the side bar.
const folderName = path => path.split(/[\\/]/).filter(Boolean).pop() || path;

// --- Keys ---
// Cmd on macOS, Ctrl elsewhere. Monaco handles all keys of editing itself.
const isLinux = !isWindows && !menu.isMac;
let chordAt = 0;   // when Ctrl+K was pressed last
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
  // Ctrl+S in the form of a record saves the record (daten/formpanel.js), not the tab.
  if (key === "s" && !event.shiftKey && event.target.closest?.("#daten-form")) return;
  const size = settings.get().fontSize;
  const actions = {
    "+": () => settings.update({ fontSize: size + 1 }),
    "=": () => settings.update({ fontSize: size + 1 }),
    "-": () => settings.update({ fontSize: size - 1 }),
    "0": () => settings.update({ fontSize: settings.defaults.fontSize }),
    ...(isLinux ? { q: quitAll } : {}),
    n: () => (event.shiftKey ? newWindow() : newTab()),
    o: open,
    w: () => (settings.visible() ? settings.close() : closeTab(active)),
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

// --- Start ---
// --- Menus ---

const quitKeys = isWindows ? "Alt+F4" : "Mod+Q";

// saveAll saves every tab with changes; stops at the first that is not saved.
async function saveAll() {
  for (const tab of tabs.filter(x => view.isDirty(x.buffer))) {
    if (!(await save(tab))) return false;
  }
  return true;
}

// The menus. Asked again every time a menu opens, so that the checks are right.
// Only the keys of the menu are shown here; Ctrl+Z and the like are Monaco's own.
function buildMenus() {
  const s = settings.get();
  const edit = command => () => view.run(command);
  const font = size => () => settings.update({ fontSize: size });
  return [
    { id: "file", label: t("menuFile"), items: [
      { id: "new", label: t("mNew"), keys: "Mod+N", run: newTab },
      { id: "newWindow", label: t("mNewWindow"), keys: "Mod+Shift+N", run: newWindow },
      { id: "open", label: t("mOpen"), keys: "Mod+O", run: open },
      { id: "openFolder", label: t("mOpenFolder"), run: openFolder },
      { id: "openFolderWindow", label: t("mOpenFolderWindow"), run: openFolderInNewWindow },
      { id: "recentFolders", label: t("mRecentFolders"), run: () => openRecent("folder") },
      { id: "recentFiles", label: t("mRecentFiles"), run: () => openRecent("file") },
      { id: "quick", label: t("mQuick"), keys: "Mod+P", run: quickOpen },
      "-",
      { id: "save", label: t("mSave"), keys: "Mod+S", disabled: !active, run: () => save() },
      { id: "saveAs", label: t("mSaveAs"), keys: "Mod+Shift+S", disabled: !active, run: () => saveAs() },
      { id: "saveAll", label: t("mSaveAll"), disabled: !tabs.some(tab => view.isDirty(tab.buffer)), run: saveAll },
      "-",
      { id: "closeFile", label: t("mCloseFile"), keys: "Mod+W", disabled: !active, run: () => closeTab(active) },
      { id: "closeFolder", label: t("mCloseFolder"), disabled: !folderPath, run: closeFolder },
      { id: "settings", label: t("mSettings"), keys: "Mod+,", run: settings.open },
      // Ctrl+K Ctrl+T opens the list of the look that is shown: the key is on its entry.
      { id: "themeLight", label: t("mThemeLight"), keys: wantsDark(s) ? undefined : "Mod+K Mod+T", run: () => pickTheme("light") },
      { id: "themeDark", label: t("mThemeDark"), keys: wantsDark(s) ? "Mod+K Mod+T" : undefined, run: () => pickTheme("dark") },
      { id: "newScheme", label: t("mNewScheme"), run: newColorScheme },
      "-",
      { id: "quit", label: t("mQuit"), keys: quitKeys, run: quitAll },
    ] },
    { id: "edit", label: t("menuEdit"), items: [
      { id: "undo", label: t("mUndo"), keys: "Mod+Z", run: edit("undo") },
      { id: "redo", label: t("mRedo"), keys: menu.isMac ? "Mod+Shift+Z" : "Mod+Y", run: edit("redo") },
      "-",
      { id: "cut", label: t("mCut"), keys: "Mod+X", run: edit("editor.action.clipboardCutAction") },
      { id: "copy", label: t("mCopy"), keys: "Mod+C", run: edit("editor.action.clipboardCopyAction") },
      { id: "paste", label: t("mPaste"), keys: "Mod+V", run: edit("editor.action.clipboardPasteAction") },
      { id: "selectAll", label: t("mSelectAll"), keys: "Mod+A", run: edit("editor.action.selectAll") },
      "-",
      { id: "find", label: t("mFind"), keys: "Mod+F", run: edit("actions.find") },
      { id: "replace", label: t("mReplace"), keys: menu.isMac ? "Alt+Mod+F" : "Mod+H", run: edit("editor.action.startFindReplaceAction") },
      "-",
      { id: "comment", label: t("mComment"), run: edit("editor.action.commentLine") },
      { id: "duplicate", label: t("mDuplicate"), keys: "Shift+Alt+Down", run: edit("editor.action.copyLinesDownAction") },
      { id: "moveUp", label: t("mMoveUp"), keys: "Alt+Up", run: edit("editor.action.moveLinesUpAction") },
      { id: "moveDown", label: t("mMoveDown"), keys: "Alt+Down", run: edit("editor.action.moveLinesDownAction") },
      "-",
      { id: "format", label: t("mFormat"), keys: "Shift+Alt+F", disabled: !active || kindOf(active) !== "editor" || !view.canFormat(active.buffer), run: formatDocument },
      { id: "svgclean", label: t("mSvgClean"), disabled: viewKindOf(active) !== "svg", run: cleanSvgTab },
    ] },
    { id: "view", label: t("menuView"), items: [
      { id: "side", label: t("mSide"), keys: "Mod+B", checked: !$("side").hidden, run: toggleSide },
      { id: "minimap", label: t("mMinimap"), checked: s.minimap, run: () => settings.update({ minimap: !s.minimap }) },
      { id: "wrap", label: t("mWrap"), checked: s.wordWrap === "on", run: toggleWrap },
      { id: "scrollbar", label: t("mScrollbar"), checked: s.scrollbar, run: () => settings.update({ scrollbar: !s.scrollbar }) },
      { id: "preview", label: previewKindOfTab() ? switchLabel(active) : t("mPreview"), keys: "Mod+Shift+V", disabled: !previewKindOfTab(), run: () => togglePreview() },
      { id: "browser", label: t("mOpenBrowser"), disabled: !canBrowse(active), run: () => openInBrowser() },
      { id: "showhtml", label: t("mShowHtml"), disabled: !active || kindOf(active) !== "editor", run: () => showAsHtml() },
      { id: "hex", label: t("mHex"), checked: !!active && kindOf(active) === "hex", disabled: !active || active.binary || !active.path, run: toggleHex },
      { id: "whitespace", label: t("mWhitespace"), checked: s.renderWhitespace === "all", run: () => settings.update({ renderWhitespace: s.renderWhitespace === "all" ? "none" : "all" }) },
      "-",
      { id: "zoomIn", label: t("mZoomIn"), keys: "Mod+Plus", run: font(s.fontSize + 1) },
      { id: "zoomOut", label: t("mZoomOut"), keys: "Mod+-", run: font(s.fontSize - 1) },
      { id: "zoomReset", label: t("mZoomReset"), keys: "Mod+0", run: font(settings.defaults.fontSize) },
    ] },
    { id: "go", label: t("menuGo"), items: [
      { id: "goFile", label: t("mGoFile"), keys: "Mod+P", run: quickOpen },
      { id: "goLine", label: t("mGoLine"), keys: "Mod+G", run: edit("editor.action.gotoLine") },
      "-",
      { id: "nextTab", label: t("mNextTab"), keys: "Ctrl+Tab", run: () => step(1) },
      { id: "prevTab", label: t("mPrevTab"), keys: "Ctrl+Shift+Tab", run: () => step(-1) },
    ] },
    { id: "help", label: t("menuHelp"), items: [
      { id: "manual", label: t("mManual"), run: showManual },
      { id: "plugins", label: t("mPlugins"), run: () => help.showPlugins(plugins.all(), plugins.folder(), pluginActions) },
      { id: "keys", label: t("mKeys"), run: () => help.showKeys(buildMenus()) },
      { id: "about", label: t("mAbout"), run: async () => help.showAbout(await backend.version()) },
    ] },
  ];
}

// --- Settings ---

const darkQuery = matchMedia("(prefers-color-scheme: dark)");
let settingsTimer = 0;

// Dark colors? The setting, or the system if the setting says so.
const wantsDark = s => s.theme === "dark" || (s.theme === "system" && darkQuery.matches);

// The variables of style.css that a color scheme sets (schemes.js: ui).
const colorVariables = { bg: "--bg", fg: "--fg", bar: "--bar", line: "--line", accent: "--accent", errorBg: "--error-bg", errorFg: "--error-fg" };

// Light or dark, and the color scheme of that look. The standard scheme is the colors of style.css.
function applyAppearance(s) {
  const dark = wantsDark(s);
  const scheme = colors.find(dark ? s.schemeDark : s.schemeLight);
  const root = document.documentElement;
  root.dataset.theme = dark ? "dark" : "light";
  root.style.setProperty("--editor-font-size", s.fontSize + "px"); // the hex view has the size and the font of the editor
  root.style.setProperty("--editor-font-family", fontStack(s.fontFamily));
  root.style.setProperty("--editor-line-height", String(s.lineHeight / 100));
  for (const [key, variable] of Object.entries(colorVariables)) {
    if (scheme) root.style.setProperty(variable, scheme.ui[key]);
    else root.style.removeProperty(variable);
  }
  // The letters that are readable on these colors (contrast.js): a scheme of Vim does not care for our window.
  const computed = getComputedStyle(root);
  const read = name => computed.getPropertyValue(name).trim();
  const safe = derive({ bg: read("--bg"), fg: read("--fg"), bar: read("--bar"), accent: read("--accent"),
    errorBg: read("--error-bg"), errorFg: read("--error-fg") });
  for (const [key, variable] of Object.entries({ accentFg: "--accent-fg", errorText: "--error-text", dim: "--dim", hexLo: "--hex-lo", hexHi: "--hex-hi" })) {
    if (key in safe) root.style.setProperty(variable, String(safe[key]));
    else root.style.removeProperty(variable);
  }
  view.setColors(dark, scheme, s.vimColoring);
  previewSoon();
}

// The texts that are written once (buttons ...). The others, like the tabs and
// the status line, are made again from t() when they are drawn.
function applyTexts() {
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
  if (active) {
    refresh();
    showPosition(view.position());
  }
}

// Use the settings (they were changed here or in another window).
let shownLanguage = "";
function applySettings(s) {
  setLanguage(s.language);
  applyTexts();
  if (s.language !== shownLanguage) {
    shownLanguage = s.language;
    settings.retranslate();
  }
  applyAppearance(s);
  view.applySettings(s);
  view.setMenuActions(editorMenuActions()); // the entry for the word wrap names the other state
}

// A setting was changed here: use it at once and keep it (the other windows take it over).
function settingsChanged(s) {
  applySettings(s);
  clearTimeout(settingsTimer);
  settingsTimer = setTimeout(() => backend.saveSettings(JSON.stringify(settings.get())), 500);
}

// Another window kept settings: use them too, without keeping them again.
async function settingsKeptElsewhere() {
  const text = await backend.loadSettings();
  if (text && settings.adopt(text)) applySettings(settings.get());
}

// The page of the settings was shown or hidden: it covers the editor and has a tab.
function settingsShown(shown) {
  layout(shown);
  renderTabs();
  if (!shown && active && kindOf(active) === "editor") focusContent();
}

// --- Start ---
async function main() {
  await backend.windowKey(); // before the events: they name the window they are for
  await plugins.load(); // before the settings: they may name a scheme of a plugin
  await useColorizer(); // and the colors of the editor may need the plugin that colors text
  const schemeProblems = (await ownschemes.reload()).problems; // before the settings: they may name one of them
  settings.load(await backend.loadSettings());
  setLanguage(settings.get().language);
  applyTexts();
  $("side-folder").addEventListener("click", openFolder);
  $("start-folder").addEventListener("click", openFolder);
  $("start-open").addEventListener("click", open);
  $("start-new").addEventListener("click", newTab);
  $("start-recent").addEventListener("click", () => openRecent("folder"));
  $("refresh").addEventListener("click", () => tree.reload());
  $("quick").addEventListener("close", () => focusContent());
  $("help").addEventListener("close", () => focusContent());
  settings.init(settingsChanged, settingsShown);
  menu.init($("menubar"), buildMenus, () => focusContent());
  shownLanguage = settings.get().language;

  view.start($("editor"), { change: () => { refresh(); previewSoon(); markUnsafeSoon(); }, cursor: showPosition }, settings.get(), wantsDark(settings.get()));
  preview.init({ openFile: async path => openResult(await backend.readFile(path)), openWeb: async url => {
      const result = await backend.openURL(url);
      if (result.err) showError(result.err, result.detail, result.name);
    }, contextMenu: previewMenu,
    edit: editAt,
    tableText: () => (active ? view.text(active.buffer) : ""),
    changeTable,
    changeColumns,
    ask,
    prompt,
  });
  $("viewmode").addEventListener("click", () => togglePreview());
  view.setMenuActions(editorMenuActions());
  view.chord(() => pickTheme());
  view.formatKey(formatDocument);
  hexview.init((code, detail, name) => showError(code, detail, name));
  applyAppearance(settings.get());
  darkQuery.addEventListener("change", () => {
    if (settings.get().theme === "system") applyAppearance(settings.get());
  });
  setupSplitter();
  tree.init($("tree"), {
    open: async path => openResult(await backend.readFile(path)),
    error: (code, detail, path) => showError(code, detail, path),
    renamed: pathChanged,
    deleted: pathGone,
    browse: path => browse(path),
    inspect: inspectSvg,
    manage: datamanage.itemsFor,
  });
  datamanage.init({
    rootPath: tree.rootPath,
    reload: tree.reload,
    reveal: tree.reveal,
    open: async path => openResult(await backend.readFile(path)),
    renamed: pathChanged,
    deleted: pathGone,
    openPaths: () => tabs.filter(tab => tab.path).map(tab => tab.path),
    error: (code, detail, path) => showError(code, detail, path),
  });
  // The web view's own menu never opens over the tabs, and a right click leaves the focus where it is.
  $("tabs").addEventListener("contextmenu", event => event.preventDefault());
  $("tabs").addEventListener("mousedown", event => { if (event.button === 2) event.preventDefault(); });
  // The files may have changed while another program was in front.
  window.addEventListener("focus", () => tree.reload());
  // Closing the window, Cmd+Q: Go keeps the program open and asks us first.
  backend.onClosing(closeWindow);
  backend.onAbout(async () => help.showAbout(await backend.version()));
  backend.onSettingsChanged(settingsKeptElsewhere);
  backend.onPluginsChanged(pluginsChanged);

  // The last session first, then what the command line says on top of it.
  await restore(await backend.loadSession());

  // A folder named on the command line fills the file tree.
  const folder = await backend.startFolder();
  if (folder.path) await showFolder(folder);

  // Files named on the command line, each in its own tab. The last one is shown.
  const started = await backend.startFiles();
  for (const result of started) openResult(result);
  restoring = false;
  if (tabs.length === 0) {
    layout(); // no file: the start view, or an empty place with a folder
    refresh();
  }
  // What the command line named counts as opened by the user (the session does not).
  if (folder.path) noteRecent("folder", folder.path);
  for (const result of started) if (!result.err) noteRecent("file", result.path);
  remember();
  // after the tabs: showing a tab clears the message
  if (plugins.summary()) showError("badPlugin", plugins.summary());
  else if (schemeProblems.length) showSchemeProblems(schemeProblems);
  await backend.ready();
}

main();
