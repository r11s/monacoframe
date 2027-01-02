// preview.js: the rendered view of a Markdown or SVG file. It takes the place of the editor in the tab (the tab
// switches between the two, viewmode.js). previewglue.js says what to show (show, update); this file knows the frame and what
// happens when a link is clicked.
//
// The page is in an <iframe sandbox="allow-same-origin"> without scripts (index.html): nothing in the file
// can run. "allow-same-origin" only lets us reach into the frame from here (links, scrolling, keys).
// What is allowed into the page is in page.js (Markdown); an SVG is shown by an <img> (previewlib.js: svgPage).

import * as popup from "../ui/contextmenu.js";
import { t } from "../i18n.js";
import { prepare } from "./page.js";
import { render, makeSanitizer } from "./markdown.js";
import { DOMPurify } from "../../vendor/markdown/marked.js";
import { linkTarget, markdownCss, printCss, svgCss, svgPage } from "./previewlib.js";

const pane = document.getElementById("preview");
const frame = document.getElementById("preview-frame");

const sanitizer = makeSanitizer(DOMPurify);
const DELAY = 200;       // ms after the last keystroke
function nobody() {}

async function noResource() {
  return { err: "internal" };
}

let hooks = { openFile: nobody, openWeb: nobody, contextMenu: nobody, edit: nobody };
let pageResource = noResource; // reads a file that a page refers to (Go), see init
let request = null;      // what is shown (the last show or update)
let shown = "";          // "markdown" or "svg": what the frame holds now (or is about to)
let loaded = false;      // the page of the frame is loaded (only then can its text be replaced in place)
let shownCss = "";       // the style sheet of the Markdown page in the frame
let generation = 0;      // an older page that took too long is dropped
let timer = 0;

// init({ openFile(path), openWeb(url), contextMenu(x, y), edit(line) }): openFile is called for a link to a file,
// openWeb for a web address, contextMenu for a right click in the page (x, y in the window), edit for a double
// click on a block of Markdown (the tab goes back to the source, at that line).
export function init(options) {
  pageResource = options.pageResource;
  hooks = { ...hooks, ...options };
  // Every page that is loaded gets the listeners, however many pages were started before it: a page that was
  // replaced while it loaded must not be left without them.
  frame.addEventListener("load", onLoad);
}

function onLoad() {
  if (!shown) return; // the empty page after hide()
  loaded = true;
  listen(frame.contentDocument);
  scrollTo(request);
}

export function visible() {
  return !pane.hidden;
}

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
  timer = setTimeout(rebuild, DELAY);
}

function rebuild() {
  build(request);
}

export function hide() {
  clearTimeout(timer);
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
  const view = doc?.defaultView;
  if (!doc?.body || !view) return;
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
  const tops = [];
  for (const marker of markers) tops.push(marker.getBoundingClientRect().top + view.scrollY);
  const bottom = doc.documentElement.scrollHeight;
  const list = [];
  for (let i = 0; i < markers.length; i++) {
    list.push({
      line: Number(markers[i].dataset.line),
      end: Number(markers[i].dataset.end),
      top: tops[i],
      bottom: i + 1 < markers.length ? tops[i + 1] : bottom,
    });
  }
  return list;
}

// The line (counted from 1) of the text at a place of the page (y in the coordinates of the page), or 0.
function lineAt(doc, y) {
  const list = blocks(doc);
  let block = null;
  for (const candidate of list) {
    if (candidate.top <= y) block = candidate;
    else break;
  }
  if (!block) return 1;
  const share = block.bottom > block.top ? Math.min((y - block.top) / (block.bottom - block.top), 1) : 0;
  return block.line + Math.floor(share * Math.max(block.end - block.line - 1, 0)) + 1;
}

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

function escapeChar(char) {
  return ESCAPES[char];
}

function escapeText(text) {
  return String(text).replace(/[&<>"]/g, escapeChar);
}

// makePage(req, options) makes the page of a file as it is shown (or printed): { page, css }. req: see show.
// options.print: with the rules for the printer; options.title: for the title of the page. Pictures from the web are
// never loaded: they are shown by their description.
export async function makePage(req, options = {}) {
  if (req.kind === "svg") return { page: svgPage(req.text, req.alt || ""), css: svgCss() };
  async function resource(doc, base, ref) {
    const read = await pageResource(doc, base, ref, req.folder || "");
    return read.err ? null : read;
  }
  function imageText(description) {
    return t("previewImage", description);
  }
  const screenCss = markdownCss(req.colors, req.fontSize);
  const printPart = options.print ? printCss() : "";
  const css = `${screenCss}${printPart}`;
  const title = escapeText(options.title || "");
  const body = render(req.text, sanitizer);
  const html = [
    "<!DOCTYPE html><html><head>",
    '<meta charset="utf-8">',
    `<title>${title}</title>`,
    `<style>${css}</style>`,
    "</head><body>",
    body,
    "</body></html>",
  ].join("");
  const page = await prepare(html, req.path, resource, imageText);
  return { page, css };
}

// Makes the page of req and puts it into the frame.
async function build(req) {
  const mine = ++generation;
  const { page, css } = await makePage(req);
  if (mine !== generation) return;
  const doc = frame.contentDocument;
  // The same kind with the same style: only the content is replaced, so nothing flickers and the place stays.
  if (req.kind === shown && css === shownCss && loaded && doc?.body) {
    doc.body.innerHTML = new DOMParser().parseFromString(page, "text/html").body.innerHTML;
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
  function onDoubleClick(event) {
    if (shown !== "markdown" || !request || event.target.closest?.("a[data-link]")) return;
    const y = event.clientY + doc.defaultView.scrollY;
    hooks.edit(lineAt(doc, y));
  }
  function onClick(event) {
    const link = event.target.closest?.("a[data-link]");
    if (!link) return;
    event.preventDefault();
    follow_(link.getAttribute("data-href"), doc);
  }
  function onContextMenu(event) {
    event.preventDefault();
    const box = frame.getBoundingClientRect();
    hooks.contextMenu(box.left + event.clientX, box.top + event.clientY);
  }
  // Ctrl/Cmd and Alt keys belong to the program (Ctrl+S ...), as when the editor has the focus; so do all
  // keys while a context menu is open (Esc, arrows, Enter).
  function onKeydown(event) {
    if (!(event.ctrlKey || event.metaKey || event.altKey || popup.isOpen())) return;
    const copy = new KeyboardEvent("keydown", {
      key: event.key, code: event.code, ctrlKey: event.ctrlKey, metaKey: event.metaKey, altKey: event.altKey,
      shiftKey: event.shiftKey, bubbles: true, cancelable: true,
    });
    if (!document.dispatchEvent(copy)) event.preventDefault();
  }
  doc.addEventListener("dblclick", onDoubleClick);
  doc.addEventListener("click", onClick);
  doc.addEventListener("contextmenu", onContextMenu);
  doc.addEventListener("keydown", onKeydown);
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
