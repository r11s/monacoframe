// help.js: the two windows of the Help menu: the list of keys and "About".

import { t } from "./i18n.js";
import { shortcut, plain } from "./menu.js";

const dialog = document.getElementById("help");
const title = document.getElementById("help-title");
const body = document.getElementById("help-body");
const close = document.getElementById("help-close");

function show(heading) {
  title.textContent = heading;
  close.textContent = t("close");
  close.onclick = () => dialog.close();
  if (!dialog.open) dialog.showModal();
  close.focus();
}

// showKeys lists the shortcuts of all menus (the menus are the one place that knows them).
export function showKeys(menus) {
  body.replaceChildren();
  for (const menu of menus) {
    const rows = menu.items.filter(item => item !== "-" && item.keys);
    if (rows.length === 0) continue;
    const heading = document.createElement("h3");
    heading.textContent = plain(menu.label);
    const table = document.createElement("table");
    for (const item of rows) {
      const row = table.insertRow();
      row.insertCell().textContent = item.label;
      const cell = row.insertCell();
      cell.className = "help-keys";
      cell.textContent = shortcut(item.keys);
    }
    body.append(heading, table);
  }
  const note = document.createElement("p");
  note.className = "help-note";
  note.textContent = t("keysNote");
  body.append(note);
  show(t("keysTitle"));
}

// showAbout: the name, the version and the license.
export function showAbout(version) {
  body.replaceChildren();
  const icon = document.createElement("img");
  icon.src = "img/icon.png";
  icon.alt = "";
  icon.className = "help-icon";
  const text = document.createElement("div");
  const lines = [
    "MonacoFrame " + version,
    t("aboutText"),
    t("aboutLicense"),
    "https://github.com/r11s/monacoframe",
    t("aboutNotices"),
  ];
  lines.forEach((line, index) => {
    const p = document.createElement("p");
    p.textContent = line;
    if (index === 0) p.className = "help-name";
    text.append(p);
  });
  const about = document.createElement("div");
  about.className = "help-about";
  about.append(icon, text);
  body.append(about);
  show(t("aboutTitle"));
}
