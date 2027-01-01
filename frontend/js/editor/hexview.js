// hexview.js: shows a file as hex and ASCII in the place of the editor, read only. One section of
// 64 KB at a time (Go: internal/app/hex.go), with buttons to move between them. The lines come from hexdump.js.
// What is shown is the file on the disk, also for a tab with changes that are not saved yet.

import { clamp } from "../clamp.js";
import { t } from "../i18n.js";
import { SECTION, sectionCount, lines, addressWidth } from "./hexdump.js";
import { sizeText } from "./picture.js";

const view = document.getElementById("hex");
const info = view.querySelector(".hex-info");
const nav = view.querySelector(".hex-nav");
const position = view.querySelector(".hex-position");
const pre = view.querySelector("pre");
const buttons = [...nav.querySelectorAll("button")];

let tab = null;      // the tab that is shown: its section is tab.hexOffset
let size = 0;        // of the file
let modified = false;
let report = () => {};
let fileSection = async () => ({ err: "internal" }); // reads a section of a file (Go), see init
let token = 0;       // the newest request: an older answer is dropped

// init(onError): onError(code, detail, name) shows a message.
export function init(onError, readSection) {
  fileSection = readSection;
  report = onError;
  nav.addEventListener("mousedown", event => event.preventDefault());
  nav.addEventListener("click", event => {
    const name = event.target.closest("button")?.dataset.go;
    if (!name || !tab) return;
    const at = Math.floor((tab.hexOffset || 0) / SECTION);
    const last = sectionCount(size) - 1;
    const to = { first: 0, previous: at - 1, next: at + 1, last }[name];
    const section = clamp(to, 0, last);
    load(section * SECTION);
  });
  // Ctrl+A selects the lines, not the whole window.
  view.addEventListener("keydown", event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
      event.preventDefault();
      window.getSelection().selectAllChildren(pre);
    }
  });
  texts();
}

// The texts that are written once (buttons); the others are made again when the bar is drawn.
function texts() {
  const names = { first: "hexFirst", previous: "hexPrevious", next: "hexNext", last: "hexLast" };
  for (const button of buttons) button.title = t(names[button.dataset.go]);
}

// The bar: what the file is, and where we are.
function label(binary) {
  const description = t(binary ? "hexBinary" : "hexFile", sizeText(size));
  const unsavedNote = t("hexUnsaved");
  info.textContent = modified ? `${description} · ${unsavedNote}` : description;
  const last = sectionCount(size) - 1;
  nav.hidden = last === 0;
  if (nav.hidden) return;
  const at = Math.floor((tab.hexOffset || 0) / SECTION);
  position.textContent = t("hexSection", at + 1, last + 1);
  for (const button of buttons) {
    const back = button.dataset.go === "first" || button.dataset.go === "previous";
    button.disabled = back ? at === 0 : at === last;
  }
}

// Reads the section with `offset` and shows it.
async function load(offset) {
  const mine = ++token;
  const current = tab;
  const answer = await fileSection(current.path, offset);
  if (mine !== token || tab !== current) return;
  if (answer.err) {
    pre.textContent = "";
    report(answer.err, answer.detail, current.name);
    return;
  }
  current.hexOffset = answer.offset;
  size = answer.size;
  const bytes = Uint8Array.from(atob(answer.data || ""), c => c.charCodeAt(0));
  pre.innerHTML = lines(bytes, answer.offset, addressWidth(size));
  pre.scrollTop = 0;
  view.scrollTop = 0;
  label(!!current.binary);
}

// show(tab, modified): puts the file of the tab (at the section it had last) into the window;
// modified: the tab has changes that are not saved (the file on the disk is shown).
export function show(next, unsaved = false) {
  tab = next;
  view.hidden = !next;
  modified = unsaved;
  if (!next) {
    token++;
    pre.textContent = "";
    return;
  }
  info.textContent = "";
  nav.hidden = true;
  load(next.hexOffset || 0);
}

// The texts again, after a change of the language.
export function redraw() {
  texts();
  if (tab && size) label(!!tab.binary);
}

export const sizeOf = () => size;
