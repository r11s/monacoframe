// daten/manageui.js: the care of tables and queries in the file tree (daten/manage.js does the work, this file asks
// the person and shows what happened). The file tree asks itemsFor(entry) for what a right click on a row (or on
// the empty space) offers in a .monacoframe folder: new table, new query, copy, new name, delete.
//
// init(hooks): rootPath() the folder of the project, reload() and reveal(path) of the file tree, open(path) opens a file in a tab,
// renamed(from, to) and deleted(path) tell the tabs, openPaths() the paths of the tabs, error(code, detail, name).

import * as backend from "../backend.js";
import { t } from "../i18n.js";
import { ask, prompt } from "../dialog.js";
import * as picker from "../picker.js";
import * as manage from "./manage.js";
import * as pkg from "./paketui.js";
import { validName } from "./model.js";

const isWindows = /Windows/i.test(navigator.userAgent);
let hooks = null;

export function init(handlers) {
  hooks = handlers;
}

const io = {
  list: path => backend.listDir(path),
  read: path => backend.readDaten(path),
  create: (dir, name) => backend.createFile(dir, name),
  folder: (dir, name) => backend.createFolder(dir, name),
  save: (path, text, bom, stamp) => backend.save(path, text, bom, stamp),
  rename: (path, name) => backend.rename(path, name),
  trash: path => backend.trash(path),
  remove: path => backend.remove(path),
};

const same = (a, b) => (isWindows ? a.toLowerCase() === b.toLowerCase() : a === b);
const baseOf = path => path.split(/[\\/]/).filter(Boolean).pop() || path;

// The project is the folder that is open in the file tree.
function projectOf() {
  const root = hooks ? hooks.rootPath().replace(/[\\/]+$/, "") : "";
  if (!root) return null;
  const sep = root.includes("\\") && !root.includes("/") ? "\\" : "/";
  return { root, dir: root + sep + ".monacoframe", sep };
}

// A folder where tables and queries are made: the project, its .monacoframe and the folders in it.
function isDataFolder(project, path) {
  if (same(path, project.root) || same(path, project.dir)) return true;
  const cut = path.lastIndexOf(project.sep);
  return cut > 0 && same(path.slice(0, cut), project.dir) && Object.values(manage.FOLDERS).includes(path.slice(cut + 1));
}

// --- What the file tree offers ---

// itemsFor(entry): entry is the row ({ name, path, dir }) or null (the empty space). The answer: null (nothing of ours)
// or { items: menu items for the top of the menu, rename(), remove() (for F2 and Delete; absent: the usual ones) }.
export function itemsFor(entry) {
  const project = projectOf();
  if (!project || !hooks) return null;
  if (!entry || entry.dir) {
    if (entry && !isDataFolder(project, entry.path)) return null;
    return { items: [{ label: t("cmNewTable"), run: newTable }, { label: t("cmNewQuery"), run: () => newQuery() }, ...packageItems()] };
  }
  const place = manage.placeOf(entry.path);
  if (!place || !same(place.project.dir, project.dir)) return null;
  const { kind, name } = place;
  if (kind === "tabelle" || kind === "daten") {
    return {
      items: [
        { label: t("cmNewQueryFor"), run: () => newQuery(name) },
        { label: t("pkMenuExportTable"), run: () => pkg.exportPackage(packageContext(), name) },
        { label: t("cmDupTable"), run: () => duplicate("tabelle", name) },
        { label: t("cmRenameTable"), keys: "F2", run: () => renameTable(name) },
        { label: t("cmDeleteTable"), keys: isMac() ? "Mod+⌫" : "Delete", run: () => deleteTable(name) },
      ],
      rename: () => renameTable(name),
      remove: () => deleteTable(name),
      replacesStandard: true,
    };
  }
  if (kind === "abfrage") {
    return {
      items: [{ label: t("cmDupQuery"), run: () => duplicate("abfrage", name) }],
      rename: () => renameQuery(name),
    };
  }
  return null;
}

// Packages: export and import (daten/paketui.js).
const packageContext = () => ({ io, project: projectOf(), hooks, show, problem });
const packageItems = () => [
  { label: t("pkMenuExport"), run: () => pkg.exportPackage(packageContext()) },
  { label: t("pkMenuImportZip"), run: () => pkg.importPackage(packageContext(), "zip") },
  { label: t("pkMenuFromProject"), run: () => pkg.importPackage(packageContext(), "project") },
];

const isMac = () => /Mac/i.test(navigator.platform || "");

// --- Names ---

// The check of a name for the dialog: ok, or the error to show (empty: nothing is typed yet).
const checker = (taken, same_ = "") => text => {
  if (!text || text === same_) return { ok: false, error: "" };
  if (!validName(text)) return { ok: false, error: t("dmErr_name_ungueltig") };
  if (taken.has(text)) return { ok: false, error: t("dmErr_name_vergeben", text) };
  return { ok: true };
};

const taken = (found, ...kinds) => new Set(kinds.flatMap(kind => [...found[kind]]));

// Something that cannot be done: the reason in words (a system error goes to the usual place).
async function problem(result) {
  if (result.code === "io") {
    hooks.error(result.err, result.detail, result.name);
    return;
  }
  await ask(t("dmErr_" + result.code.replace(/-/g, "_"), result.arg ?? ""), [{ id: "ok", label: t("dmOk") }]);
}

// The tree shows the new files; reveal selects one.
async function show(path) {
  await hooks.reload();
  await hooks.reveal(path);
}

// --- The commands ---

async function newTable() {
  const project = projectOf();
  const found = await manage.scan(io, project);
  const name = await prompt(t("dmPromptNewTable"), {
    ok: t("dmCreate"), cancel: t("cancel"), placeholder: "kunden", check: checker(taken(found, "tabelle", "daten")),
  });
  if (name === null) return;
  const result = await manage.newTable(io, project, name);
  if (!result.ok) return problem(result);
  await show(result.path);
  hooks.open(result.path);
}

// A new query: for the table of the row, or for a table that is chosen from a list (one table needs no list).
async function newQuery(table) {
  const project = projectOf();
  const found = await manage.scan(io, project);
  const tables = [...found.tabelle].sort();
  if (!table) {
    if (tables.length === 0) {
      await ask(t("dmNoTables"), [{ id: "ok", label: t("dmOk") }]);
      return;
    }
    if (tables.length === 1) table = tables[0];
    else {
      const chosen = await new Promise(resolve => picker.open({
        placeholder: t("dmPickTable"), hint: t("dmPickTableHint"),
        items: tables.map(name => ({ name, detail: "", value: name })),
        preview: () => {}, accept: value => resolve(value), cancel: () => resolve(null),
      }));
      if (!chosen) return;
      table = chosen;
    }
  } else if (!found.tabelle.has(table)) {
    await ask(t("dmErr_tabelle_fehlt", table), [{ id: "ok", label: t("dmOk") }]);
    return;
  }
  const name = await prompt(t("dmPromptNewQuery", table), {
    ok: t("dmCreate"), cancel: t("cancel"), placeholder: table + "-alle", check: checker(taken(found, "abfrage")),
  });
  if (name === null) return;
  const result = await manage.newQuery(io, project, name, table);
  if (!result.ok) return problem(result);
  await show(result.path);
  hooks.open(result.path);
}

async function duplicate(kind, name) {
  const project = projectOf();
  const found = await manage.scan(io, project);
  const message = kind === "tabelle" ? t("dmPromptDupTable", name) : t("dmPromptDupQuery", name);
  const used = kind === "tabelle" ? taken(found, "tabelle", "daten") : taken(found, kind);
  const to = await prompt(message, { ok: t("dmDuplicate"), cancel: t("cancel"), placeholder: "", value: copyName(name, used), check: checker(used) });
  if (to === null) return;
  const result = await manage.duplicate(io, project, kind, name, to);
  if (!result.ok) return problem(result);
  await show(result.path);
}

// A proposal for the name of a copy: name-kopie, name-kopie-2, ... (not longer than a name may be).
function copyName(name, used) {
  const make = n => (name.slice(0, 50 - (n > 1 ? `-kopie-${n}`.length : "-kopie".length)).replace(/-+$/, "") + (n > 1 ? `-kopie-${n}` : "-kopie"));
  for (let n = 1; n < 100; n++) if (!used.has(make(n))) return make(n);
  return "";
}

async function renameTable(name) {
  const project = projectOf();
  const found = await manage.scan(io, project);
  const to = await prompt(t("dmPromptRenameTable", name), {
    ok: t("dmRename"), cancel: t("cancel"), placeholder: "", value: name, check: checker(taken(found, "tabelle", "daten"), name),
  });
  if (to === null) return;
  const result = await manage.renameTable(io, project, name, to, hooks.openPaths());
  if (!result.ok) return problem(result);
  await hooks.reload();
  for (const item of result.renamed) hooks.renamed(item.from, item.to);
  if (result.renamed.length) await hooks.reveal(result.renamed[0].to);
}

async function renameQuery(name) {
  const project = projectOf();
  const found = await manage.scan(io, project);
  const to = await prompt(t("dmPromptRenameQuery", name), {
    ok: t("dmRename"), cancel: t("cancel"), placeholder: "", value: name, check: checker(taken(found, "abfrage"), name),
  });
  if (to === null) return;
  const result = await manage.renameFile(io, project, "abfrage", name, to);
  if (!result.ok) return problem(result);
  await hooks.reload();
  for (const item of result.renamed) hooks.renamed(item.from, item.to);
  if (result.renamed.length) await hooks.reveal(result.renamed[0].to);
}

async function deleteTable(name) {
  const project = projectOf();
  const plan = await manage.planDelete(io, project, name);
  if (!plan.ok) return problem(plan);
  const lines = plan.paths.map(path => "• " + baseOf(path)).join("\n");
  const choice = await ask(t("dmAskDelete", name, lines), [
    { id: "trash", label: t(isWindows ? "trashWindows" : "trash") },
    { id: "cancel", label: t("cancel") },
  ]);
  if (choice !== "trash") return;
  const result = await manage.trashFiles(io, plan.paths);
  for (const path of result.done) hooks.deleted(path);
  if (!result.ok) {
    await hooks.reload();
    return problem(result);
  }
  if (result.noTrash.length) {
    const force = await ask(t("dmAskDeleteForGood", result.noTrash.map(path => "• " + baseOf(path)).join("\n")), [
      { id: "delete", label: t("deleteForGood") },
      { id: "cancel", label: t("cancel") },
    ]);
    if (force === "delete") {
      const removed = await manage.removeFiles(io, result.noTrash);
      for (const path of removed.done) hooks.deleted(path);
      if (!removed.ok) {
        await hooks.reload();
        return problem(removed);
      }
    }
  }
  await hooks.reload();
}
