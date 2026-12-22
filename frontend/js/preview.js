// preview.js: the preview of a Markdown or HTML file, in a pane right of the editor. app.js says what
// to show (show, update) and where the editor is (follow); this file knows the frame, the sash and
// what happens when a link is clicked.
//
// The page is in an <iframe sandbox="allow-same-origin"> without scripts (index.html): nothing in the file
// can run. "allow-same-origin" only lets us reach into the frame from here (links, scrolling, keys).
// What is allowed into the page is in page.js.

import * as backend from "./backend.js";
import * as popup from "./contextmenu.js";
import { t } from "./i18n.js";
import { prepare } from "./page.js";
import { render, makeSanitizer } from "./markdown.js";
import { DOMPurify } from "../vendor/markdown/marked.js";
import { linkTarget, markdownCss, printCss, svgCss, svgAddress } from "./previewlib.js";

const area = document.getElementById("edit-area");
const pane = document.getElementById("preview");
const frame = document.getElementById("preview-frame");
const sash = document.getElementById("preview-sash");

const sanitizer = makeSanitizer(DOMPurify);
const DELAY = 200;       // ms after the last keystroke
let hooks = { openFile: () => {}, openWeb: () => {}, contextMenu: () => {}, scrolled: () => {}, edit: () => {}, back: () => {} };
let request = null;      // what is shown (the last show or update)
let shown = "";          // "markdown", "html" or "svg": what the frame holds now (or is about to)
let loaded = false;      // the page of the frame is loaded (only then can its text be replaced in place)
let shownCss = "";       // the style sheet of the Markdown page in the frame
let generation = 0;      // an older page that took too long is dropped
let timer = 0;
let following = 0;

// init({ openFile(path), openWeb(url), contextMenu(x, y) }): openFile is called for a link to a file, openWeb for
// a web address, contextMenu for a
// right click in the page (x, y in the window).
export function init(options) {
  hooks = { ...hooks, ...options };
  setupSash();
  // Every page that is loaded gets the listeners, however many pages were started before it: a page that was
  // replaced while it loaded must not be left without them.
  frame.addEventListener("load", () => {
    if (!shown) return; // the empty page after hide()
    loaded = true;
    listen(frame.contentDocument);
    scrollTo(request);
  });
}

export const visible = () => !pane.hidden;

// show(req): the pane is shown and gets the page of req = { kind, text, path, folder, colors, fontSize,
// line, lineCount }: line is the first line that the editor shows.
export function show(req) {
  pane.hidden = false;
  sash.hidden = false;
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
  generation++;
  pane.hidden = true;
  sash.hidden = true;
  shown = "";
  shownCss = "";
  loaded = false;
  frame.srcdoc = "";
}

// follow(line, lineCount): the editor shows `line` at its top: the pane shows the same place.
export function follow(line, lineCount) {
  if (pane.hidden || !request) return;
  request = { ...request, line, lineCount };
  if (following) return;
  following = requestAnimationFrame(() => {
    following = 0;
    scrollTo(request);
  });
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
  } else {
    const max = doc.documentElement.scrollHeight - view.innerHeight;
    const share = req.lineCount > 1 ? Math.max(0, req.line - 1) / (req.lineCount - 1) : 0;
    move(view, max * Math.min(share, 1));
  }
}

// The scrolling that we do ourselves must not come back as the scrolling of the user (see listen).
let ours = 0;
function move(view, top) {
  ours = performance.now();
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
function lineAt(doc, y, req) {
  const view = doc.defaultView;
  if (shown === "markdown") {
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
  const max = doc.documentElement.scrollHeight - view.innerHeight;
  return max > 0 && req.lineCount > 1 ? Math.round(Math.min(y / max, 1) * (req.lineCount - 1)) + 1 : 1;
}

const escapeText = text => String(text).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);

// makePage(req, options) makes the page of a file as it is shown (or printed): { page, css }. req: see show.
// options.print: with the rules for the printer; options.remote: pictures from the web may load;
// options.title: for the title of the page.
export async function makePage(req, options = {}) {
  const resource = (doc, base, ref) => backend.pageResource(doc, base, ref, req.folder || "").then(r => (r.err ? null : r));
  let html = req.text;
  let css = "";
  if (req.kind === "markdown") {
    css = markdownCss(req.colors, req.fontSize) + (options.print ? printCss : "");
    html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeText(options.title || "")}</title>` +
      `<style>${css}</style></head><body>${render(req.text, sanitizer)}</body></html>`;
  }
  if (req.kind === "svg") {
    // The picture of the text. If the text is not valid SVG (it is being typed), the image shows its alt text.
    css = svgCss;
    html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeText(options.title || "")}</title>` +
      `<style>${css}</style></head><body><img src="${svgAddress(req.text)}" alt="${escapeText(t("previewSvgBroken"))}"></body></html>`;
  }
  const page = await prepare(html, req.path, resource, description => t("previewImage", description), { remote: options.remote });
  return { page, css };
}

// Makes the page of req and puts it into the frame.
async function build(req) {
  const mine = ++generation;
  const { page, css } = await makePage(req);
  if (mine !== generation) return;
  const doc = frame.contentDocument;
  // A Markdown page with the same style: only the text is replaced, so nothing flickers and the place stays.
  if (req.kind === "markdown" && shown === "markdown" && css === shownCss && loaded && doc && doc.body) {
    ours = performance.now(); // the browser may move the page when the text above changes: not the user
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
  // The user scrolls the preview: the editor follows (app.js decides who leads).
  doc.addEventListener("scroll", () => {
    if (performance.now() - ours < 150 || !request) return;
    hooks.scrolled(lineAt(doc, doc.defaultView.scrollY, request));
  });
  // A double click on a block of Markdown: back to the editor, at its line.
  doc.addEventListener("dblclick", event => {
    if (shown !== "markdown" || !request || event.target.closest?.("a[data-link]")) return;
    const y = event.clientY + doc.defaultView.scrollY;
    hooks.edit(lineAt(doc, y, request));
  });
  // Esc: back to the editor, unless a menu is open (it takes the key).
  doc.addEventListener("keydown", event => {
    if (event.key === "Escape" && !popup.isOpen() && !event.ctrlKey && !event.metaKey && !event.altKey) hooks.back();
  });
  doc.addEventListener("click", event => {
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

// The sash between the editor and the pane: dragging it sets the width of the pane.
function setupSash() {
  sash.addEventListener("pointerdown", event => {
    event.preventDefault();
    sash.setPointerCapture(event.pointerId);
    area.classList.add("sashing"); // the frame must not take the mouse
    const move = e => {
      const box = area.getBoundingClientRect();
      const width = Math.min(Math.max(box.right - e.clientX, 160), box.width - 160);
      area.style.setProperty("--preview-w", width + "px");
    };
    const stop = () => {
      area.classList.remove("sashing");
      sash.removeEventListener("pointermove", move);
      sash.removeEventListener("pointerup", stop);
      sash.removeEventListener("pointercancel", stop);
    };
    sash.addEventListener("pointermove", move);
    sash.addEventListener("pointerup", stop);
    sash.addEventListener("pointercancel", stop);
  });
}
