// menu.js: the menu bar. It knows nothing about files or the editor: menubar.js says
// what the menus contain (build) and what happens afterwards (done).
//
// A menu is { id, label, items }, label with a "&" before the letter for Alt
// (Windows, Linux). An item is { id, label, keys, run, checked, disabled } or
// "-" for a line. keys is "Mod+Shift+S" (Mod: Ctrl, on macOS Cmd): only shown here,
// the keys themselves work elsewhere.

import { language } from "../i18n.js";

export const isMac = typeof navigator !== "undefined" && (/Mac/i.test(navigator.platform) || /Mac OS/i.test(navigator.userAgent));

let bar = null;
let build = () => [];
let done = () => {};
let menus = [];
let openMenu = -1;   // index of the open menu, -1: none
let chosen = -1;     // index of the chosen item in it
let drop = null;     // the element of the open menu

const arrows = { Up: "↑", Down: "↓", Left: "←", Right: "→", Plus: "+" };

// shortcut("Mod+Shift+S") gives the text for the user: "Strg+Umschalt+S", on macOS "⇧⌘S".
export function shortcut(keys) {
  if (!keys) return "";
  // Two keys one after the other ("Mod+K Mod+T").
  if (keys.includes(" ")) return keys.split(" ").map(shortcut).join(" ");
  const parts = keys.split("+").map(key => arrows[key] || key);
  if (isMac) {
    const symbols = { Mod: "⌘", Shift: "⇧", Alt: "⌥", Ctrl: "⌃" };
    const order = ["Ctrl", "Alt", "Shift", "Mod"];
    const mods = order.filter(m => parts.includes(m)).map(m => symbols[m]);
    return mods.join("") + parts.filter(p => !order.includes(p)).join("");
  }
  const german = language === "de";
  const names = { Mod: german ? "Strg" : "Ctrl", Ctrl: german ? "Strg" : "Ctrl", Shift: german ? "Umschalt" : "Shift" };
  return parts.map(p => names[p] || p).join("+");
}

// "&Datei" -> { before: "", letter: "D", after: "atei" }
function split(label) {
  const i = label.indexOf("&");
  if (i < 0 || i === label.length - 1) return { before: label, letter: "", after: "" };
  return { before: label.slice(0, i), letter: label[i + 1], after: label.slice(i + 2) };
}

export const plain = label => label.replace("&", "");

// init(element, build, done): element is the <nav> for the titles, build() gives
// the menus (asked again whenever a menu opens, so that checks are right), done()
// is called after a menu closed by itself (Esc, a command): give the focus back.
export function init(element, buildMenus, afterwards) {
  bar = element;
  build = buildMenus;
  done = afterwards;
  render();

  // The editor keeps the focus while the mouse works the menu.
  bar.addEventListener("mousedown", event => event.preventDefault());
  document.addEventListener("mousedown", event => {
    if (openMenu >= 0 && !bar.contains(event.target) && !(drop && drop.contains(event.target))) close();
  }, true);
  window.addEventListener("blur", () => { close(); document.body.classList.remove("alt"); });
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("keyup", event => {
    if (event.key === "Alt") document.body.classList.remove("alt");
  }, true);
}

// render writes the titles again (a language change).
export function render() {
  if (!bar) return; // before init
  menus = build();
  bar.replaceChildren();
  menus.forEach((menu, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "menu-title";
    button.dataset.menu = menu.id;
    button.setAttribute("aria-haspopup", "true");
    fillLabel(button, menu.label);
    button.addEventListener("click", () => (openMenu === index ? close() : open(index, false)));
    button.addEventListener("mouseenter", () => { if (openMenu >= 0 && openMenu !== index) open(index, false); });
    bar.append(button);
  });
  if (openMenu >= 0) close();
}

// Writes a label; the letter for Alt is underlined (shown only while Alt is held).
function fillLabel(element, label) {
  const { before, letter, after } = split(label);
  element.append(document.createTextNode(before));
  if (letter) {
    const u = document.createElement("u");
    u.textContent = letter;
    element.append(u);
  }
  element.append(document.createTextNode(after));
}

const selectable = item => item !== "-" && !item.disabled;

// open shows menu number `index`. first: choose its first item (keyboard).
function open(index, first) {
  close(false);
  menus = build();
  const menu = menus[index];
  openMenu = index;
  drop = document.createElement("div");
  drop.className = "menu-drop";
  drop.setAttribute("role", "menu");
  drop.addEventListener("mousedown", event => event.preventDefault());
  menu.items.forEach((item, i) => {
    if (item === "-") {
      const line = document.createElement("div");
      line.className = "menu-sep";
      drop.append(line);
      return;
    }
    const row = document.createElement("div");
    row.className = item.disabled ? "menu-item disabled" : "menu-item";
    row.dataset.id = item.id;
    row.setAttribute("role", item.checked === undefined ? "menuitem" : "menuitemcheckbox");
    if (item.checked !== undefined) row.setAttribute("aria-checked", String(item.checked));
    const check = document.createElement("span");
    check.className = "menu-check";
    check.textContent = item.checked ? "✓" : "";
    const label = document.createElement("span");
    label.textContent = item.label;
    const keys = document.createElement("span");
    keys.className = "menu-keys";
    keys.textContent = shortcut(item.keys);
    row.append(check, label, keys);
    row.addEventListener("mouseenter", () => { if (selectable(item)) choose(i); });
    row.addEventListener("click", () => run(item));
    drop.append(row);
  });
  document.body.append(drop);
  const title = bar.children[index];
  title.classList.add("open");
  const box = title.getBoundingClientRect();
  const maxLeft = window.innerWidth - drop.offsetWidth - 4;
  const dropLeft = Math.min(box.left, maxLeft);
  drop.style.left = `${dropLeft}px`;
  drop.style.top = `${box.bottom}px`;
  chosen = -1;
  if (first) move(1);
}

// close closes the menu. goBack: tell the program to take the focus back.
export function close(goBack = false) {
  if (drop) drop.remove();
  drop = null;
  if (openMenu >= 0 && bar.children[openMenu]) bar.children[openMenu].classList.remove("open");
  openMenu = -1;
  chosen = -1;
  if (goBack) done();
}

function items() {
  return openMenu >= 0 ? menus[openMenu].items : [];
}

function choose(index) {
  chosen = index;
  items().forEach((item, i) => {
    if (item !== "-") drop.children[i].classList.toggle("chosen", i === index);
  });
}

// Moves the choice by one item, around the end, over lines and disabled items.
function move(step) {
  const list = items();
  if (!list.some(selectable)) return;
  let i = chosen < 0 && step < 0 ? list.length : chosen;
  do {
    i = (i + step + list.length) % list.length;
  } while (!selectable(list[i]));
  choose(i);
}

function run(item) {
  if (!selectable(item)) return;
  close(true);
  item.run();
}

function onKey(event) {
  if (event.key === "Alt" && !isMac) document.body.classList.add("alt");

  // Alt+letter opens a menu (not on macOS: Option+letter types a character there;
  // not with Ctrl: AltGr is Ctrl+Alt on Windows; not with Shift: Shift+Alt+F is Format Document).
  if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !isMac && event.key.length === 1) {
    if (document.querySelector("dialog[open]")) return;
    const letter = event.key.toLowerCase();
    const index = build().findIndex(menu => split(menu.label).letter.toLowerCase() === letter);
    if (index >= 0) {
      event.preventDefault();
      event.stopPropagation();
      if (openMenu === index) close(true);
      else open(index, true);
    }
    return;
  }

  if (openMenu < 0) return;

  // A command key (Ctrl+S ...) closes the menu and does its work.
  if (event.ctrlKey || event.metaKey) {
    close();
    return;
  }
  if (["Shift", "Alt", "Control", "Meta"].includes(event.key)) return;

  event.preventDefault();
  event.stopPropagation();
  const list = items();
  switch (event.key) {
    case "Escape": close(true); break;
    case "ArrowDown": move(1); break;
    case "ArrowUp": move(-1); break;
    case "Home": chosen = -1; move(1); break;
    case "End": chosen = list.length; move(-1); break;
    case "ArrowRight": open((openMenu + 1) % menus.length, true); break;
    case "ArrowLeft": open((openMenu - 1 + menus.length) % menus.length, true); break;
    case "Enter":
    case " ":
      if (chosen >= 0) run(list[chosen]);
      break;
    case "Tab": close(true); break;
    default: break;
  }
}
