// preview.js: the rendered view of a Markdown or SVG file, or of a table (daten/). It takes the place of the editor in the tab (the tab
// switches between the two, app.js). app.js says what to show (show, update); this file knows the frame and what
// happens when a link is clicked.
//
// The page is in an <iframe sandbox="allow-same-origin"> without scripts (index.html): nothing in the file
// can run. "allow-same-origin" only lets us reach into the frame from here (links, scrolling, keys).
// What is allowed into the page is in page.js (Markdown); an SVG is shown by an <img> (previewlib.js: svgPage);
// a table is made from its data by daten/listview.js, which escapes everything.

import * as backend from "./backend.js";
import * as popup from "./contextmenu.js";
import { t } from "./i18n.js";
import { prepare } from "./page.js";
import { render, makeSanitizer } from "./markdown.js";
import { DOMPurify } from "../vendor/markdown/marked.js";
import { isDark, linkTarget, markdownCss, printCss, svgCss, svgPage } from "./previewlib.js";
import { dataPlace, loadData, loadDataFile, loadTableFile, projectFile, queryPlace, tablePathOf, tablePlace } from "./daten/model.js";
import { checkQuery, parseQuery, runQuery } from "./daten/query.js";
import { queryErrorPage, queryPage } from "./daten/queryview.js";
import { errorPage, listPage, nextSort, tableCss } from "./daten/listview.js";
import { create as createPanel } from "./daten/formpanel.js";
import { create as createForm } from "./daten/formctl.js";
import { columnsCss, columnsPage } from "./daten/columnlist.js";
import { createSessions, parseTable } from "./daten/columns.js";
import { create as createColumnPanel } from "./daten/columnpanel.js";
import { create as createColumns } from "./daten/columnctl.js";

const pane = document.getElementById("preview");
const frame = document.getElementById("preview-frame");

const sanitizer = makeSanitizer(DOMPurify);
const DELAY = 200;       // ms after the last keystroke
let hooks = { openFile: () => {}, openWeb: () => {}, contextMenu: () => {}, edit: () => {}, tableText: () => "", changeTable: async () => false, changeColumns: () => {}, ask: async () => "", prompt: async () => null };
let records = null;      // the form of a record of the table that is shown (daten/formctl.js), made by init
let columns = null;      // the panel of a column of the table that is shown (daten/columnctl.js), made by init
let selected = null;     // the id of the record that the form shows (the list marks it)
let selectedColumn = null; // the index of the column that the panel shows (the list marks it)
// Which column of the table file is which on the disk (a rename made in the view is carried along when the file is saved, app.js).
export const columnSessions = createSessions();
let request = null;      // what is shown (the last show or update)
let shown = "";          // "markdown", "svg" or "table": what the frame holds now (or is about to)
const sorts = new Map(); // the sort of each table (by the path of its file): { key, dir }, as long as the program runs
let loaded = false;      // the page of the frame is loaded (only then can its text be replaced in place)
let shownCss = "";       // the style sheet of the Markdown page in the frame
let generation = 0;      // an older page that took too long is dropped
let timer = 0;

// init({ openFile(path), openWeb(url), contextMenu(x, y), edit(line) }): openFile is called for a link to a file,
// openWeb for a web address, contextMenu for a right click in the page (x, y in the window), edit for a double
// click on a block of Markdown (the tab goes back to the source, at that line). For the form of a record of a table:
// tableText() is the text of the data file as it is in the tab now, changeTable(text) puts a new text into the tab
// and saves it (true if it was saved), ask(message, choices) asks the person (dialog.js). For the columns of a table
// file: changeColumns(text) puts a new text into the tab (it is not saved), prompt(message, options) asks for a text.
export function init(options) {
  hooks = { ...hooks, ...options };
  records = createForm({
    panel: createPanel(document.getElementById("daten-form"), t),
    text: t,
    getText: () => hooks.tableText(),
    change: text => hooks.changeTable(text),
    ask: (message, choices) => hooks.ask(message, choices),
    select: id => { selected = id; markSelected(); },
  });
  columns = createColumns({
    panel: createColumnPanel(document.getElementById("daten-form"), t),
    text: t,
    getText: () => hooks.tableText(),
    change: text => hooks.changeColumns(text),
    ask: (message, choices) => hooks.ask(message, choices),
    prompt: (message, options) => hooks.prompt(message, options),
    select: index => { selectedColumn = index; markSelected(); },
    sessions: columnSessions,
  });
  // Every page that is loaded gets the listeners, however many pages were started before it: a page that was
  // replaced while it loaded must not be left without them.
  frame.addEventListener("load", () => {
    if (!shown) return; // the empty page after hide()
    loaded = true;
    listen(frame.contentDocument);
    markSelected();
    scrollTo(request);
  });
}

export const visible = () => !pane.hidden;

// show(req): the pane is shown and gets the page of req = { kind, text, path, folder, colors, fontSize,
// line, lineCount, alt }: line is the first line that the editor showed.
export function show(req) {
  pane.hidden = false;
  request = req;
  clearTimeout(timer);
  return build(req);
}

// update(req): the text changed: the same, but after a short pause (more keystrokes make one update).
export function update(req) {
  if (pane.hidden) return;
  request = req;
  clearTimeout(timer);
  timer = setTimeout(() => build(request), DELAY);
}

export function hide() {
  clearTimeout(timer);
  if (records) records.drop();
  if (columns) columns.drop();
  generation++;
  pane.hidden = true;
  shown = "";
  shownCss = "";
  loaded = false;
  frame.srcdoc = "";
}

// The first line of the text that the page shows at its top (from 1), 0 where that is not known (SVG).
export function topLine() {
  const doc = frame.contentDocument;
  if (pane.hidden || !request || shown !== "markdown" || !doc || !doc.body) return 0;
  return lineAt(doc, doc.defaultView.scrollY, request);
}

// The frame gets the keys (arrows, Page Up/Down).
export function focus() {
  frame.focus();
}

// Scrolls the page to the place of the line (counted from 1) in the text.
function scrollTo(req) {
  const doc = frame.contentDocument;
  const view = doc && doc.defaultView;
  if (!doc || !doc.body || !view) return;
  if (shown === "markdown") {
    const line = Math.max(0, req.line - 1);
    const list = blocks(doc);
    let at = -1;
    for (let i = 0; i < list.length; i++) {
      if (list[i].line <= line) at = i;
      else break;
    }
    if (at < 0) {
      move(view, 0);
      return;
    }
    // In a long block, for example code, a proportional part of its height.
    const block = list[at];
    const length = Math.max(block.end - block.line, 1);
    move(view, block.top + (block.bottom - block.top) * Math.min((line - block.line) / length, 1));
  }
}

function move(view, top) {
  view.scrollTo(0, top);
}

// The blocks of a Markdown page, from the markers (markdown.js): { line, end, top, bottom } in the
// coordinates of the page. A block reaches down to the next marker.
function blocks(doc) {
  const view = doc.defaultView;
  const markers = [...doc.body.querySelectorAll("span[data-line]")];
  const tops = markers.map(el => el.getBoundingClientRect().top + view.scrollY);
  const bottom = doc.documentElement.scrollHeight;
  return markers.map((el, i) => ({
    line: Number(el.dataset.line),
    end: Number(el.dataset.end),
    top: tops[i],
    bottom: i + 1 < markers.length ? tops[i + 1] : bottom,
  }));
}

// The line (counted from 1) of the text at a place of the page (y in the coordinates of the page), or 0.
function lineAt(doc, y) {
  const list = blocks(doc);
  let block = null;
  for (const b of list) {
    if (b.top <= y) block = b;
    else break;
  }
  if (!block) return 1;
  const share = block.bottom > block.top ? Math.min((y - block.top) / (block.bottom - block.top), 1) : 0;
  return block.line + Math.floor(share * Math.max(block.end - block.line - 1, 0)) + 1;
}

// The row of the record that the form shows gets a mark.
function markSelected() {
  const doc = frame.contentDocument;
  if (!doc || !doc.body) return;
  if (shown === "tabelle") {
    for (const row of doc.querySelectorAll("tr.sel")) row.classList.remove("sel");
    if (selectedColumn !== null) doc.querySelector(`tr[data-col="${selectedColumn}"]`)?.classList.add("sel");
    return;
  }
  if (shown !== "table") return;
  for (const row of doc.querySelectorAll("tr.sel")) row.classList.remove("sel");
  if (selected !== null) doc.querySelector(`tr[data-id="${selected}"]`)?.classList.add("sel");
}

const escapeText = text => String(text).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);

// makePage(req, options) makes the page of a file as it is shown (or printed): { page, css }. req: see show.
// options.print: with the rules for the printer; options.title: for the title of the page. Pictures from the web are
// never loaded: they are shown by their description.
export async function makePage(req, options = {}) {
  if (req.kind === "table") return tablePage(req, options);
  if (req.kind === "query") return queryResult(req, options);
  if (req.kind === "tabelle") return columnsResult(req, options);
  if (req.kind === "svg") return { page: svgPage(req.text, req.alt || ""), css: svgCss };
  const resource = (doc, base, ref) => backend.pageResource(doc, base, ref, req.folder || "").then(r => (r.err ? null : r));
  const css = markdownCss(req.colors, req.fontSize) + (options.print ? printCss : "");
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeText(options.title || "")}</title>` +
    `<style>${css}</style></head><body>${render(req.text, sanitizer)}</body></html>`;
  const page = await prepare(html, req.path, resource, description => t("previewImage", description));
  return { page, css };
}

// The page of a data file (daten/FORMAT.md): the table of it is read again every time, so a change of the file
// of the table shows when the view is made again (switching to the view, a click on a header).
async function tablePage(req, options = {}) {
  const css = tableCss(req.colors, req.fontSize, isDark(req.colors.bg));
  const place = dataPlace(req.path);
  const name = place ? place.name : req.alt || "";
  const problem = (errors, detail = "", readonly = false) => ({
    page: errorPage({ title: name, errors, detail, readonly, css, text: t }), css, table: null,
  });
  // The table is the file of the same name in tabellen/ (no path: the name of the data file is not a name).
  const tablePath = tablePathOf(req.path);
  let table;
  if (tablePath) {
    const file = await backend.readDaten(tablePath);
    if (!file.err) table = loadTableFile(name, file.text);
    else if (file.err === "tooLarge") table = { ok: false, errors: ["zu-gross"], detail: "", readonly: false };
  }
  const data = loadDataFile(name, req.text, table);
  if (!data.ok) {
    const errors = data.errors.map(code => ({ code, arg: name }));
    if (data.tableErrors) errors.push(...data.tableErrors.map(code => ({ code })));
    return problem(errors, data.detail, data.readonly);
  }
  const title = table.title || name;
  const page = listPage({
    title, columns: table.columns, rows: data.rows, warnings: data.warnings,
    sort: sorts.get(req.path) || null, css, text: t, editable: !options.print,
  });
  return { page, css, table: { path: req.path, title, columns: table.columns } };
}

// The page of a table file (daten/FORMAT.md, "Table"): its columns as a list; the text is the table as it is in the tab.
async function columnsResult(req, options = {}) {
  const css = tableCss(req.colors, req.fontSize, isDark(req.colors.bg)) + columnsCss(req.colors);
  const place = tablePlace(req.path);
  const name = place ? place.name : req.alt || "";
  const parsed = parseTable(req.text);
  if (!parsed.ok) {
    const errors = parsed.errors.map(code => ({ code, arg: name }));
    return { page: errorPage({ title: name, errors, detail: parsed.detail, readonly: parsed.readonly, css, text: t }), css, table: null };
  }
  const title = parsed.title || name;
  const page = columnsPage({ title, name, columns: parsed.columns, css, text: t, editable: !options.print });
  return { page, css, table: null, columns: { path: req.path, columns: parsed.columns } };
}

// The page of a query (daten/FORMAT.md, "Queries"): the text is the query as it is in the tab, the table and its data
// are read from the disk every time the view is made (a data file that is open and not saved is not seen).
async function queryResult(req, options = {}) {
  const css = tableCss(req.colors, req.fontSize, isDark(req.colors.bg));
  const place = queryPlace(req.path);
  const name = place ? place.name : req.alt || "";
  const problem = (failure, headline) => ({
    page: queryErrorPage({ title: name, errors: failure.errors, problems: failure.problems || [], detail: failure.detail,
      readonly: failure.readonly, tableErrors: failure.tableErrors || [], headline, css, text: t }), css, table: null,
  });
  const parsed = parseQuery(name, req.text);
  if (!parsed.ok) return problem(parsed);
  const query = parsed.query;
  // The table and its data: the files of the same name (a name that is no name is a table that does not exist).
  let table;
  const tablePath = place ? projectFile(place, "tabellen", query.table, "tabelle") : "";
  if (tablePath) {
    const file = await backend.readDaten(tablePath);
    if (!file.err) table = loadTableFile(query.table, file.text);
    else if (file.err === "tooLarge") table = { ok: false, errors: ["zu-gross"], detail: "", readonly: false };
  }
  const checked = checkQuery(query, table);
  if (!checked.ok) return problem(checked);
  let data = { ok: true, rows: [], warnings: [] };   // no data file: no record (a table that is new)
  const dataPath = projectFile(place, "daten", query.table, "daten");
  const file = await backend.readDaten(dataPath);
  if (file.err === "tooLarge") data = { ok: false, errors: ["zu-gross"] };
  else if (file.err && file.err !== "missing") data = { ok: false, errors: ["lesen-fehlgeschlagen"], detail: String(file.err) };
  else if (!file.err) data = loadData(file.text, table.columns);
  if (!data.ok) {
    return problem({ errors: data.errors, detail: data.detail, readonly: false },
      t("qryDataErrTitle", query.table));
  }
  const result = runQuery(query, table.columns, data.rows);
  const title = table.title || query.table;
  const page = queryPage({
    title: name, query, result, tableColumns: table.columns, tableTitle: title,
    tableHref: `../daten/${query.table}.daten.json`, warnings: data.warnings, sort: sorts.get(req.path) || null, css, text: t,
  });
  return { page, css, table: null };
}

// Makes the page of req and puts it into the frame.
async function build(req) {
  const mine = ++generation;
  const { page, css, table, columns: shownColumns } = await makePage(req);
  if (mine !== generation) return;
  if (records) records.setTable(req.kind === "table" ? table || null : null); // a form of another table goes
  if (columns) columns.setTable(req.kind === "tabelle" ? shownColumns || null : null);
  const doc = frame.contentDocument;
  // The same kind with the same style: only the content is replaced, so nothing flickers and the place stays.
  if (req.kind === shown && css === shownCss && loaded && doc && doc.body) {
    doc.body.innerHTML = new DOMParser().parseFromString(page, "text/html").body.innerHTML;
    markSelected();
    return;
  }
  shown = req.kind;
  shownCss = css;
  loaded = false;
  frame.srcdoc = page; // the load listener (init) does the rest
}

// A click on a link and the keys of the program in the frame (it hears no scripts, but we can listen to it).
function listen(doc) {
  // A double click on a block of Markdown: back to the source, at its line.
  doc.addEventListener("dblclick", event => {
    if (shown !== "markdown" || !request || event.target.closest?.("a[data-link]")) return;
    const y = event.clientY + doc.defaultView.scrollY;
    hooks.edit(lineAt(doc, y));
  });
  doc.addEventListener("click", event => {
    // A click on the header of a column of a table: sort by it.
    const header = event.target.closest?.("th[data-key]");
    if (header && (shown === "table" || shown === "query") && request) {
      const next = nextSort(sorts.get(request.path), header.dataset.key);
      if (next) sorts.set(request.path, next);
      else sorts.delete(request.path);
      build(request);
      return;
    }
    // The list of the columns of a table file: a new column, the title, the arrows, a column.
    if (shown === "tabelle" && columns) {
      if (event.target.closest?.("button[data-new-column]")) return void columns.add();
      if (event.target.closest?.("button[data-table]")) return void columns.title();
      const arrow = event.target.closest?.("button[data-move]");
      const row = event.target.closest?.("tbody tr[data-col]");
      if (arrow && row) return void (arrow.disabled || columns.move(Number(row.dataset.col), Number(arrow.dataset.move)));
      if (row && !doc.defaultView.getSelection().toString()) return void columns.edit(Number(row.dataset.col));
    }
    // A click on "New record" or on a row of a table: the form.
    if (shown === "table" && records) {
      if (event.target.closest?.("button[data-new]")) {
        records.add();
        return;
      }
      const row = event.target.closest?.("tbody tr[data-id]");
      if (row && !doc.defaultView.getSelection().toString()) {
        records.edit(Number(row.dataset.id));
        return;
      }
    }
    const link = event.target.closest?.("a[data-link]");
    if (!link) return;
    event.preventDefault();
    follow_(link.getAttribute("data-href"), doc);
  });
  doc.addEventListener("contextmenu", event => {
    event.preventDefault();
    const box = frame.getBoundingClientRect();
    hooks.contextMenu(box.left + event.clientX, box.top + event.clientY);
  });
  // Ctrl/Cmd and Alt keys belong to the program (Ctrl+S ...), as when the editor has the focus; so do all
  // keys while a context menu is open (Esc, arrows, Enter).
  doc.addEventListener("keydown", event => {
    if (!(event.ctrlKey || event.metaKey || event.altKey || popup.isOpen())) return;
    const copy = new KeyboardEvent("keydown", {
      key: event.key, code: event.code, ctrlKey: event.ctrlKey, metaKey: event.metaKey, altKey: event.altKey,
      shiftKey: event.shiftKey, bubbles: true, cancelable: true,
    });
    if (!document.dispatchEvent(copy)) event.preventDefault();
  });
}

// Where does a link lead?
function follow_(href, doc) {
  const target = linkTarget(request ? request.path : "", href);
  if (target.type === "anchor") {
    const place = target.id ? doc.getElementById(target.id) || doc.getElementsByName(target.id)[0] : doc.body;
    if (place) place.scrollIntoView();
  } else if (target.type === "web") {
    hooks.openWeb(target.url);
  } else if (target.type === "file") {
    hooks.openFile(target.path);
  }
}
