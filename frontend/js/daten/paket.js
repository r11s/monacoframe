// daten/paket.js: export and import of packages (daten/FORMAT.md, "Paket"): which files go into a package, what a
// package holds, what an import would do and does. A package is a .zip or a folder with paket.json and the folders
// of .monacoframe. The program does the work through io (backend.js, see manage.js) and, for a package, through
// source: { read(rel) → { text, bom, err, detail, name } } (Go: PaketRead). No page in here, node tests it.
//
// Table, its data and every query ... that names it belong together; a package is chosen and imported by table:
// an export takes a table with all that belongs to it, an import asks for each table (with its data) and for each
// query, form and template that is already there: skip, replace or rename. Nothing is replaced without being
// asked, and what is replaced goes to the trash first.

import { FOLDERS, LINKED, fileName, filePath, makeFile, scan } from "./manage.js";
import { loadTableFile, validName } from "./model.js";
import { parseQuery } from "./query.js";
import { canon } from "./write.js";

const stripBom = text => (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
const KIND_OF = { tabellen: "tabelle", daten: "daten", abfragen: "abfrage", formulare: "formular", vorlagen: "vorlage" };
const KINDS = Object.keys(FOLDERS);
const LIMIT_TITLE = 100;

// ---------- Export ----------

// What can be exported: { groups: [{ id, table, files: [{ kind, name, path }], queries, forms, templates, hasTable, hasData }],
// loose: a group (id "loose", table "") with the files that name no table of the project, or null }. Every file is read once
// (to see which table it names); a file that cannot be read or is no JSON names none.
export async function exportGroups(io, project) {
  const found = await scan(io, project);
  const names = new Set([...found.tabelle, ...found.daten]);
  const groups = new Map();
  const group = table => {
    if (!groups.has(table)) groups.set(table, { id: "t:" + table, table, files: [], queries: 0, forms: 0, templates: 0, hasTable: found.tabelle.has(table), hasData: found.daten.has(table) });
    return groups.get(table);
  };
  for (const table of [...names].sort()) {
    const g = group(table);
    for (const kind of ["tabelle", "daten"]) if (found[kind].has(table)) g.files.push({ kind, name: table, path: filePath(project, kind, table) });
  }
  const loose = { id: "loose", table: "", files: [], queries: 0, forms: 0, templates: 0, hasTable: false, hasData: false };
  const count = { abfrage: "queries", formular: "forms", vorlage: "templates" };
  for (const kind of LINKED) {
    for (const name of [...found[kind]].sort()) {
      const path = filePath(project, kind, name);
      const file = await io.read(path);
      let table = "";
      if (!file.err) {
        try {
          const object = JSON.parse(stripBom(file.text));
          if (object && typeof object === "object" && typeof object.table === "string") table = object.table;
        } catch { /* names no table */ }
      }
      const target = names.has(table) ? group(table) : loose;
      target.files.push({ kind, name, path });
      target[count[kind]]++;
    }
  }
  return { groups: [...groups.values()], loose: loose.files.length ? loose : null };
}

// The paths for the package: of the chosen groups; data files only with withData.
export function exportPaths(groups, chosen, withData) {
  const paths = [];
  for (const g of groups) {
    if (!chosen.has(g.id)) continue;
    for (const file of g.files) if (withData || file.kind !== "daten") paths.push(file.path);
  }
  return paths;
}

// The title for the package: the text, shortened and without lines.
export const cleanTitle = text => String(text || "").replace(/\s+/g, " ").trim().slice(0, LIMIT_TITLE);

// ---------- Reading a package ----------

// paket.json: { ok: true, title, withData } or { ok: false, code } (paket-json-ungueltig, paket-api-fehlt, paket-api-ungueltig, paket-api-neuer).
export function readManifest(text) {
  let object;
  try { object = JSON.parse(stripBom(text)); } catch { return { ok: false, code: "paket-json-ungueltig" }; }
  if (object === null || typeof object !== "object" || Array.isArray(object)) return { ok: false, code: "paket-json-ungueltig" };
  if (object.api === undefined) return { ok: false, code: "paket-api-fehlt" };
  if (!Number.isInteger(object.api) || object.api < 1) return { ok: false, code: "paket-api-ungueltig" };
  if (object.api > 1) return { ok: false, code: "paket-api-neuer" };
  return { ok: true, title: typeof object.title === "string" ? cleanTitle(object.title) : "", withData: object.withData === true };
}

// What is wrong with a file of a package so that it cannot be imported: "" or a code (the codes of the files:
// json-ungueltig, api-fehlt, api-ungueltig, api-neuer, or "datei" for a table or query that has errors of its own).
export function problemOf(kind, name, text) {
  let object;
  try { object = JSON.parse(stripBom(text)); } catch { return "json-ungueltig"; }
  if (object === null || typeof object !== "object" || Array.isArray(object)) return "json-ungueltig";
  if (object.api === undefined) return "api-fehlt";
  if (!Number.isInteger(object.api) || object.api < 1) return "api-ungueltig";
  if (object.api > 1) return "api-neuer";
  if (kind === "tabelle" && !loadTableFile(name, text).ok) return "datei";
  if (kind === "abfrage" && !parseQuery(name, text).ok) return "datei";
  return "";
}

// The package: { manifest, files: [{ rel, kind, name, size, text, bom, problem }] }, or { ok: false, code, ... }.
// listing is what PaketOpen gave (parsed). The data files are not read here (they can be large): their text comes with
// load(file) when it is needed.
export async function readPackage(listing, source) {
  const manifest = readManifest(listing.manifest);
  if (!manifest.ok) return { ok: false, code: manifest.code };
  const files = [];
  for (const entry of listing.entries) {
    const [folder, base] = entry.rel.split("/");
    const kind = KIND_OF[folder];
    const name = base.slice(0, -`.${kind}.json`.length);
    const file = { rel: entry.rel, kind, name, size: entry.size, text: undefined, bom: false, problem: "" };
    if (kind !== "daten") {
      const read = await source.read(entry.rel);
      if (read.err) file.problem = "lesen";
      else {
        file.text = read.text;
        file.bom = !!read.bom;
        file.problem = problemOf(kind, name, read.text);
      }
    }
    files.push(file);
  }
  return { ok: true, title: manifest.title, withData: manifest.withData, files, ignored: listing.ignored || 0 };
}

// The text of a data file of the package (read when it is needed): sets text, bom and problem.
export async function loadFile(file, source) {
  if (file.text !== undefined || file.problem) return file;
  const read = await source.read(file.rel);
  if (read.err) { file.problem = "lesen"; file.detail = read.detail; return file; }
  file.text = read.text;
  file.bom = !!read.bom;
  file.problem = problemOf(file.kind, file.name, read.text);
  return file;
}

// ---------- The plan of an import ----------

const sameText = (a, b) => stripBom(a) === stripBom(b);

// What an import would do: items = [{ id, type: "table" | "file", kind (files), name, files: [package files], status:
// "new" | "conflict" | "same", problem, warnings: [{ code, arg }], actions: [..], action, newName }]. A table is one item
// with its data; each query, form and template is one. found: scan() of the project. action: what is chosen at first:
// new → "import", else "skip"; "problem" items can only be skipped.
export async function buildPlan(io, project, pkg, source, found) {
  const items = [];
  const names = new Set();
  for (const file of pkg.files) if (file.kind === "tabelle" || file.kind === "daten") names.add(file.name);
  const inPackage = new Set(pkg.files.filter(file => file.kind === "tabelle").map(file => file.name));

  for (const name of [...names].sort()) {
    const files = pkg.files.filter(file => (file.kind === "tabelle" || file.kind === "daten") && file.name === name);
    const hasTable = files.some(file => file.kind === "tabelle");
    const hasData = files.some(file => file.kind === "daten");
    const conflict = (hasTable && (found.tabelle.has(name) || found.daten.has(name))) || (hasData && found.daten.has(name));
    const item = { id: "t:" + name, type: "table", name, files, status: conflict ? "conflict" : "new", problem: "", warnings: [], hasData };
    for (const file of files) if (file.problem && !item.problem) item.problem = file.problem;
    if (item.status === "conflict" && !item.problem) {
      // The same files as in the project: nothing to do.
      let same = true;
      for (const file of files) {
        if (!found[file.kind].has(name)) { same = false; break; }
        await loadFile(file, source);
        if (file.problem) { item.problem = file.problem; break; }
        const mine = await io.read(filePath(project, file.kind, name));
        if (mine.err || !sameText(mine.text, file.text)) { same = false; break; }
      }
      if (!item.problem && same) item.status = "same";
    }
    if (!hasTable && found.tabelle.has(name) === false && !inPackage.has(name)) item.warnings.push({ code: "daten-ohne-tabelle", arg: name });
    items.push(item);
  }
  for (const kind of LINKED) {
    for (const file of pkg.files.filter(f => f.kind === kind)) {
      const item = { id: `f:${kind}:${file.name}`, type: "file", kind, name: file.name, files: [file], status: "new", problem: file.problem, warnings: [] };
      if (found[kind].has(file.name)) {
        item.status = "conflict";
        if (!item.problem) {
          const mine = await io.read(filePath(project, kind, file.name));
          if (!mine.err && sameText(mine.text, file.text)) item.status = "same";
        }
      }
      if (!item.problem) {
        let table = "";
        try { const object = JSON.parse(stripBom(file.text)); if (typeof object.table === "string") table = object.table; } catch { /* handled by problem */ }
        if (table && !inPackage.has(table) && !found.tabelle.has(table)) item.warnings.push({ code: "tabelle-fehlt", arg: table });
      }
      items.push(item);
    }
  }
  for (const item of items) {
    item.actions = item.problem || item.status === "same" ? ["skip"] : item.status === "new" ? ["import", "skip"] : ["skip", "replace", "rename"];
    item.action = item.status === "new" && !item.problem ? "import" : "skip";
    item.newName = "";
  }
  return items;
}

// The final names after the actions: a check of the choices. Gives { errors: { id: code }, ok }: code is "name-ungueltig",
// "name-vergeben" (the project has it, or another item of the import), "name-gleich" (rename to the same name).
export function checkChoices(items, found) {
  const errors = {};
  const taken = { tabelle: new Set(found.tabelle), daten: new Set(found.daten), abfrage: new Set(found.abfrage), formular: new Set(found.formular), vorlage: new Set(found.vorlage) };
  const claim = (kind, name) => { const set = taken[kind]; if (set.has(name)) return false; set.add(name); return true; };
  // What stays or is replaced is taken; what is imported as new claims its name; a rename claims the new one.
  for (const item of items) {
    if (item.action !== "import") continue;
    for (const kind of item.type === "table" ? item.files.map(file => file.kind) : [item.kind]) claim(kind, item.name);
  }
  for (const item of items) {
    if (item.action !== "rename") continue;
    const name = item.newName.trim();
    if (name === item.name) { errors[item.id] = "name-gleich"; continue; }
    if (!validName(name)) { errors[item.id] = "name-ungueltig"; continue; }
    const kinds = item.type === "table" ? item.files.map(file => file.kind) : [item.kind];
    if (kinds.some(kind => taken[kind].has(name))) { errors[item.id] = "name-vergeben"; continue; }
    for (const kind of kinds) claim(kind, name);
  }
  // Two renames to one name were claimed by the first; the second saw it as taken.
  return { errors, ok: Object.keys(errors).length === 0 };
}

// ---------- The import ----------

// Does it: for every item with the action import, replace or rename. io as in manage.js (it also needs trash and remove),
// openPaths: the paths that are open in tabs (a file that would be replaced must not be open). The result:
// { imported: [paths], skipped, failed: [{ id, name, code, err?, detail?, arg? }], replaced }. Items are done one after the
// other; one that fails leaves no half-made files (what it made is removed), the others go on.
export async function runImport(io, project, pkg, source, items, openPaths = []) {
  const open = new Set(openPaths.map(path => path.toLowerCase()));
  const renames = new Map();   // old name of a table → new name
  for (const item of items) if (item.type === "table" && item.action === "rename") renames.set(item.name, item.newName.trim());
  const result = { imported: [], skipped: 0, failed: [], replaced: 0 };
  const ordered = [...items.filter(item => item.type === "table"), ...items.filter(item => item.type === "file")];
  for (const item of ordered) {
    if (!["import", "replace", "rename"].includes(item.action)) { result.skipped++; continue; }
    const finalName = item.action === "rename" ? item.newName.trim() : item.name;
    const failure = (code, extra = {}) => result.failed.push({ id: item.id, name: item.name, code, ...extra });
    // Files that exist and are replaced: they go to the trash first (and must not be open).
    const existing = [];
    if (item.action === "replace") {
      let blocked = "";
      for (const file of item.files) {
        const path = filePath(project, file.kind, finalName);
        const mine = await io.read(path);
        if (mine.err === "missing") continue;
        if (mine.err) { failure("io", { err: mine.err, detail: mine.detail, name: mine.name }); blocked = "io"; break; }
        if (open.has(path.toLowerCase())) { failure("tab-offen", { arg: fileName(finalName, file.kind) }); blocked = "open"; break; }
        existing.push(path);
      }
      if (blocked) continue;
    }
    // The texts: loaded and, for a query ..., "table" changed if its table is renamed in this import.
    const texts = [];
    let broken = null;
    let brokenFile = "";
    for (const file of item.files) {
      await loadFile(file, source);
      if (file.problem) { broken = file.problem; brokenFile = file.rel; break; }
      let text = file.text;
      let bom = file.bom;
      if (item.type === "file") {
        const object = JSON.parse(stripBom(text));
        if (typeof object.table === "string" && renames.has(object.table)) {
          text = canon(file.kind, { ...object, table: renames.get(object.table) });
          bom = false;
        }
      }
      texts.push({ kind: file.kind, text, bom });
    }
    if (broken) { failure("datei", { arg: broken, detail: brokenFile }); continue; }
    for (const path of existing) {
      const done = await io.trash(path);
      if (done.err) { failure("io", { err: done.err, detail: done.detail, name: done.name }); broken = "trash"; break; }
    }
    if (broken) continue;
    const made = [];
    let error = null;
    for (const { kind, text, bom } of texts) {
      const done = await makeFile(io, project, kind, finalName, text, bom);
      if (!done.ok) { error = done; break; }
      made.push(done.path);
    }
    if (error) {
      for (const path of made) await io.remove(path);
      failure(error.code, { err: error.err, detail: error.detail, name: error.name, arg: error.arg });
      continue;
    }
    result.imported.push(...made);
    if (item.action === "replace") result.replaced++;
  }
  return result;
}
