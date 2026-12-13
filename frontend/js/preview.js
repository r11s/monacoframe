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
import { render } from "./markdown.js";
import { linkTarget, markdownCss } from "./previewlib.js";

const area = document.getElementById("edit-area");
const pane = document.getElementById("preview");
const frame = document.getElementById("preview-frame");
const sash = document.getElementById("preview-sash");

const DELAY = 200;       // ms after the last keystroke
let hooks = { openFile: () => {}, openWeb: () => {}, contextMenu: () => {} };
let request = null;      // what is shown (the last show or update)
let shown = "";          // "markdown" or "html": what the frame holds now (or is about to)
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
    let block = null;
    for (const el of doc.body.querySelectorAll("[data-line]")) {
      if (Number(el.dataset.line) <= line) block = el;
      else break;
    }
    if (!block) {
      view.scrollTo(0, 0);
      return;
    }
    // In a long block, for example code, a proportional part of its height.
    const start = Number(block.dataset.line);
    const length = Math.max(Number(block.dataset.end) - start, 1);
    const box = block.getBoundingClientRect();
    view.scrollTo(0, view.scrollY + box.top + box.height * Math.min((line - start) / length, 1));
  } else {
    const max = doc.documentElement.scrollHeight - view.innerHeight;
    const share = req.lineCount > 1 ? Math.max(0, req.line - 1) / (req.lineCount - 1) : 0;
    view.scrollTo(0, max * Math.min(share, 1));
  }
}

// Makes the page of req and puts it into the frame.
async function build(req) {
  const mine = ++generation;
  const resource = (doc, base, ref) => backend.pageResource(doc, base, ref, req.folder || "").then(r => (r.err ? null : r));
  let html = req.text;
  let css = "";
  if (req.kind === "markdown") {
    css = markdownCss(req.colors, req.fontSize);
    html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${render(req.text)}</body></html>`;
  }
  const page = await prepare(html, req.path, resource, description => t("previewImage", description));
  if (mine !== generation) return;
  const doc = frame.contentDocument;
  // A Markdown page with the same style: only the text is replaced, so nothing flickers and the place stays.
  if (req.kind === "markdown" && shown === "markdown" && css === shownCss && loaded && doc && doc.body) {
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
