// help.js: the two windows of the Help menu: the list of keys and "About".

import { t } from "../i18n.js";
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
    `MonacoFrame ${version}`,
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

// The Help > Plugins window. It manages the plugins: actions = { toggle(plugin), remove(plugin), install(kind) }, each
// answers with a text for the line at the top ("" for none). updatePlugins shows a new list in the open window.
let pluginsView = null; // { plugins, folder, actions, status }

function button(label, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.addEventListener("click", onClick);
  return b;
}

function renderPlugins() {
  const { plugins, folder, actions } = pluginsView;
  body.replaceChildren();
  const run = async job => {
    const status = await job();
    if (pluginsView) pluginsView.status = status || "";
    if (pluginsView && status !== undefined) renderPlugins();
  };
  if (pluginsView.status) {
    const status = document.createElement("p");
    status.className = "help-status";
    status.textContent = pluginsView.status;
    body.append(status);
  }
  if (plugins.length === 0) {
    const none = document.createElement("p");
    none.textContent = t("pluginsNone");
    body.append(none);
  }
  for (const plugin of plugins) {
    const heading = document.createElement("h3");
    heading.textContent = plugin.version ? `${plugin.name} ${plugin.version}` : plugin.name;
    body.append(heading);
    const lines = [];
    if (plugin.description) lines.push({ text: plugin.description });
    const facts = [plugin.source === "user" ? t("pluginUser") : t("pluginBundled")];
    if (plugin.disabled) facts.push(t("pluginOff"));
    if (plugin.schemes) facts.push(t("pluginSchemes", plugin.schemes));
    if (plugin.colorizer) facts.push(t("pluginCode"));
    if (plugin.license) facts.push(t("pluginLicense", plugin.license));
    lines.push({ text: facts.join(" · "), note: true });
    if (plugin.source === "user" && plugin.dir) lines.push({ text: plugin.dir, note: true });
    if (plugin.err) lines.push({ text: t("pluginProblem", t(`err_${plugin.err}`, plugin.detail)), warn: true });
    for (const problem of plugin.problems) lines.push({ text: t("pluginProblem", problem), warn: true });
    for (const line of lines) {
      const p = document.createElement("p");
      p.textContent = line.text;
      if (line.warn) p.className = "help-warn";
      else if (line.note) p.className = "help-note";
      body.append(p);
    }
    const row = document.createElement("div");
    row.className = "help-actions";
    row.append(button(plugin.disabled ? t("pluginEnable") : t("pluginDisable"), () => run(() => actions.toggle(plugin))));
    if (plugin.source === "user") row.append(button(t("pluginRemove"), () => run(() => actions.remove(plugin))));
    body.append(row);
  }
  const install = document.createElement("div");
  install.className = "help-actions help-install";
  install.append(button(t("pluginInstallFolder"), () => run(() => actions.install("folder"))),
    button(t("pluginInstallZip"), () => run(() => actions.install("zip"))));
  body.append(install);
  if (folder) {
    const note = document.createElement("p");
    note.className = "help-note";
    note.textContent = t("pluginsFolder", folder);
    body.append(note);
  }
}

export function showPlugins(plugins, folder, actions) {
  pluginsView = { plugins, folder, actions, status: "" };
  renderPlugins();
  show(t("pluginsTitle"));
  dialog.addEventListener("close", () => { pluginsView = null; }, { once: true });
}

// The plugins changed (this window did it, or another one): the open window shows the new list.
export function updatePlugins(plugins, folder) {
  if (!pluginsView || !dialog.open) return;
  Object.assign(pluginsView, { plugins, folder });
  renderPlugins();
}
