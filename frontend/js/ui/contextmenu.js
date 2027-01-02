// contextmenu.js: a menu at the mouse pointer (right click on a tab or in the file tree). It looks
// like the menus of the menu bar (menu.js, style.css) but has one level. The mouse works, and so do
// Up, Down, Home, End, Enter and Esc. Any other key, a click outside, the wheel, a change of the
// size of the window or leaving it closes the menu.
//
// show(x, y, items): an item is { label, keys, run, disabled } ("keys" like in menu.js, only shown)
// (and "checked": a check mark) or "-" for a line. The menu is closed before run() is called. If it closes without an item, the
// focus goes back to where it was.

import { clamp } from "../clamp.js";
import { shortcut } from "./menu.js";

let open = null; // { list, items, stop, before } of the menu that is shown

function selectable(item) {
  return item !== "-" && !item.disabled;
}

// Is there an item that can be chosen?
function hasSelectable(items) {
  for (const item of items) {
    if (selectable(item)) return true;
  }
  return false;
}

// The menu itself takes no focus and has no context menu of its own.
function keepFocus(event) {
  event.preventDefault();
}

export function isOpen() {
  return open !== null;
}

// close closes the menu. ran: an item was chosen (the focus is then left to what it does).
export function close(ran = false) {
  if (!open) return;
  const { list, stop, before } = open;
  open = null;
  list.remove();
  for (const [type, handler, options] of stop) removeEventListener(type, handler, options);
  if (!ran && before && before.isConnected && before.focus) before.focus();
}

// Opens a context menu at x, y with the items (an entry, or "-" for a line); nothing opens when no item can be chosen.
export function show(x, y, items) {
  close();
  if (!hasSelectable(items)) return;
  const list = document.createElement("div");
  list.className = "menu-drop context";
  list.setAttribute("role", "menu");
  // The mouse does not take the focus away from the editor or the tree.
  list.addEventListener("mousedown", keepFocus);
  list.addEventListener("contextmenu", keepFocus);
  let chosen = -1;
  const rows = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item === "-") {
      const line = document.createElement("div");
      line.className = "menu-sep";
      line.setAttribute("role", "separator");
      list.append(line);
      rows.push(line);
      continue;
    }
    const row = document.createElement("div");
    row.className = item.disabled ? "menu-item disabled" : "menu-item";
    row.setAttribute("role", "menuitem");
    if (item.disabled) row.setAttribute("aria-disabled", "true");
    const check = document.createElement("span");
    check.className = "menu-check";
    check.textContent = item.checked ? "✓" : "";
    const label = document.createElement("span");
    label.textContent = item.label;
    const keys = document.createElement("span");
    keys.className = "menu-keys";
    keys.textContent = shortcut(item.keys);
    row.append(check, label, keys);
    function onEnter() {
      if (selectable(item)) choose(i);
    }
    function onClick() {
      run(item);
    }
    row.addEventListener("mouseenter", onEnter);
    row.addEventListener("click", onClick);
    list.append(row);
    rows.push(row);
  }

  function choose(index) {
    chosen = index;
    for (let i = 0; i < rows.length; i++) rows[i].classList.toggle("chosen", i === index);
  }
  function move(step) {
    let i = chosen < 0 && step < 0 ? items.length : chosen;
    for (;;) {
      i = (i + step + items.length) % items.length;
      if (selectable(items[i])) break;
    }
    choose(i);
  }
  function run(item) {
    if (!selectable(item)) return;
    close(true);
    item.run();
  }

  document.body.append(list);
  // Inside the window, also near the right and the lower edge.
  const box = list.getBoundingClientRect();
  const maxLeft = document.documentElement.clientWidth - box.width - 4;
  const maxTop = document.documentElement.clientHeight - box.height - 4;
  const placeLeft = clamp(x, 0, maxLeft);
  const placeTop = clamp(y, 0, maxTop);
  list.style.left = `${placeLeft}px`;
  list.style.top = `${placeTop}px`;

  function outside(event) {
    if (!list.contains(event.target)) close();
  }
  // The handlers that close the menu get an event: close() itself must not (its argument means "an item was chosen").
  function closeMenu() {
    close();
  }
  // Keys in the open menu: the arrows, Home and End move, Enter and Space choose, Escape closes; any other key closes it too.
  function key(event) {
    if (event.key === "Shift" || event.key === "Alt" || event.key === "Control" || event.key === "Meta") return;
    const handled = ["ArrowDown", "ArrowUp", "Home", "End", "Enter", " ", "Escape"].includes(event.key);
    if (!handled) {
      close();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    switch (event.key) {
      case "ArrowDown": move(1); break;
      case "ArrowUp": move(-1); break;
      case "Home": chosen = -1; move(1); break;
      case "End": chosen = items.length; move(-1); break;
      case "Escape": close(); break;
      default: if (chosen >= 0) run(items[chosen]);
    }
  }
  const stop = [
    ["mousedown", outside, true],
    ["keydown", key, true],
    ["wheel", closeMenu, { capture: true, passive: true }],
    ["resize", closeMenu, false],
    ["blur", closeMenu, false],
  ];
  for (const [type, handler, options] of stop) addEventListener(type, handler, options);
  open = { list, items, stop, before: document.activeElement };
}
