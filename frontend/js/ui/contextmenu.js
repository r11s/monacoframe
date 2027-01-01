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

const selectable = item => item !== "-" && !item.disabled;

export const isOpen = () => open !== null;

// close closes the menu. ran: an item was chosen (the focus is then left to what it does).
export function close(ran = false) {
  if (!open) return;
  const { list, stop, before } = open;
  open = null;
  list.remove();
  for (const [type, handler, options] of stop) removeEventListener(type, handler, options);
  if (!ran && before && before.isConnected && before.focus) before.focus();
}

export function show(x, y, items) {
  close();
  if (!items.some(selectable)) return;
  const list = document.createElement("div");
  list.className = "menu-drop context";
  list.setAttribute("role", "menu");
  // The mouse does not take the focus away from the editor or the tree.
  list.addEventListener("mousedown", event => event.preventDefault());
  list.addEventListener("contextmenu", event => event.preventDefault());
  let chosen = -1;
  const rows = items.map((item, i) => {
    if (item === "-") {
      const line = document.createElement("div");
      line.className = "menu-sep";
      line.setAttribute("role", "separator");
      list.append(line);
      return line;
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
    row.addEventListener("mouseenter", () => { if (selectable(item)) choose(i); });
    row.addEventListener("click", () => run(item));
    list.append(row);
    return row;
  });

  function choose(index) {
    chosen = index;
    for (let i = 0; i < rows.length; i++) rows[i].classList.toggle("chosen", i === index);
  }
  function move(step) {
    let i = chosen < 0 && step < 0 ? items.length : chosen;
    do {
      i = (i + step + items.length) % items.length;
    } while (!selectable(items[i]));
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

  const outside = event => { if (!list.contains(event.target)) close(); };
  const key = event => {
    if (event.key === "Shift" || event.key === "Alt" || event.key === "Control" || event.key === "Meta") return;
    const handled = ["ArrowDown", "ArrowUp", "Home", "End", "Enter", " ", "Escape"].includes(event.key);
    if (!handled) { close(); return; }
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
  };
  const stop = [
    ["mousedown", outside, true],
    ["keydown", key, true],
    ["wheel", () => close(), { capture: true, passive: true }],
    ["resize", () => close(), false],
    ["blur", () => close(), false],
  ];
  for (const [type, handler, options] of stop) addEventListener(type, handler, options);
  open = { list, items, stop, before: document.activeElement };
}
