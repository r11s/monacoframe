// daten/manage.js: the care of the files of a project (daten/FORMAT.md, "Verwaltung"): a new table or query, a copy, a
// new name, deleting. A table is three kinds of files that belong together (the table, its data, the queries and
// forms that name it in "table"), so a name is changed and a table is removed for all of them or for none.
//
// No page and no program in here: the work goes through io, so node can test it with a file system in memory
// (tools/test-daten.mjs). io is what backend.js has:
//   list(path) → { entries: [{ name, path, dir }], err }       read(path) → { text, bom, stamp, err, detail, name }
//   create(dir, name) → { path, err, detail, name }            folder(dir, name)     save(path, text, bom, stamp)
//   rename(path, name)       trash(path)       remove(path)
// project: { root, dir, sep }: the folder of the project, its .monacoframe and the separator of the system.
//
// Every operation gives { ok: true, ... } or { ok: false, code, arg?, err?, detail? }: code is one of
// "name-ungueltig", "name-vergeben", "daten-vorhanden", "tabelle-fehlt", "tab-offen", "schreibgeschuetzt" or "io"
// (err, detail: what the system said). The texts are made by the user interface (manageui.js).

import { validName } from "./model.js";
import { canon } from "./write.js";

export const FOLDERS = { tabelle: "tabellen", daten: "daten", abfrage: "abfragen", formular: "formulare", vorlage: "vorlagen" };
const KINDS = Object.keys(FOLDERS);
export const LINKED = ["abfrage", "formular", "vorlage"]; // the kinds that name a table in "table"

// The web server does not show folders that start with a dot, so a file inside .monacoframe has no address in the browser.
export const inDataFolder = path => /[\\/]\.monacoframe[\\/]/.test(String(path || ""));

export const fileName = (name, kind) => `${name}.${kind}.json`;
const folderPath = (project, kind) => project.dir + project.sep + FOLDERS[kind];
export const filePath = (project, kind, name) => folderPath(project, kind) + project.sep + fileName(name, kind);

// The project of a path of a file in a .monacoframe folder: { kind, name, project: { root, dir, sep } } or null.
// The folder and the ending must belong together (tabellen/x.tabelle.json).
export function placeOf(path) {
  const m = /^(.*?)([\\/])\.monacoframe[\\/](tabellen|daten|abfragen|formulare|vorlagen)[\\/]([^\\/]+)\.(tabelle|daten|abfrage|formular|vorlage)\.json$/.exec(String(path || ""));
  if (!m || FOLDERS[m[5]] !== m[3]) return null;
  return { kind: m[5], name: m[4], project: { root: m[1], dir: `${m[1]}${m[2]}.monacoframe`, sep: m[2] } };
}

const fail = (code, arg, extra = {}) => ({ ok: false, code, ...(arg === undefined ? {} : { arg }), ...extra });
const ioFail = result => ({ ok: false, code: "io", err: result.err, detail: result.detail, name: result.name });
const stripBom = text => (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);

// What is there: { tabelle: Set of names, daten, abfrage, formular, vorlage }. A folder that is not there has none.
export async function scan(io, project) {
  const out = {};
  for (const kind of KINDS) {
    const listing = await io.list(folderPath(project, kind));
    const names = new Set();
    if (!listing.err) {
      const ending = `.${kind}.json`;
      for (const entry of listing.entries) if (!entry.dir && entry.name.endsWith(ending) && entry.name.length > ending.length) names.add(entry.name.slice(0, -ending.length));
    }
    out[kind] = names;
  }
  return out;
}

// The files that name a table: [{ kind, name, path, text, bom, stamp, object, readonly }]. Files that are not JSON,
// that are too big or cannot be read name no table as far as anyone can tell: they are left out.
export async function findLinked(io, project, table, found) {
  const out = [];
  for (const kind of LINKED) {
    for (const name of [...found[kind]].sort()) {
      const path = filePath(project, kind, name);
      const file = await io.read(path);
      if (file.err) continue;
      let object;
      try { object = JSON.parse(stripBom(file.text)); } catch { continue; }
      if (object === null || typeof object !== "object" || Array.isArray(object) || object.table !== table) continue;
      out.push({ kind, name, path, text: file.text, bom: !!file.bom, stamp: file.stamp, object, readonly: !(Number.isInteger(object.api) && object.api === 1) });
    }
  }
  return out;
}

// A folder of the project, made if it is not there (the project, its .monacoframe and the folder).
async function ensureFolder(io, project, kind) {
  for (const [parent, name] of [[project.root, ".monacoframe"], [project.dir, FOLDERS[kind]]]) {
    const listing = await io.list(parent + project.sep + name);
    if (!listing.err) continue;
    const made = await io.folder(parent, name);
    if (made.err && made.err !== "exists") return ioFail(made);
  }
  return { ok: true };
}

// Makes a new file with this text; if the text cannot be written the empty file goes again.
export async function makeFile(io, project, kind, name, text, bom = false) {
  const folder = await ensureFolder(io, project, kind);
  if (!folder.ok) return folder;
  const made = await io.create(folderPath(project, kind), fileName(name, kind));
  if (made.err) return made.err === "exists" ? fail("name-vergeben", fileName(name, kind)) : ioFail(made);
  const saved = await io.save(made.path, text, bom, "");
  if (saved.err) {
    await io.remove(made.path);
    return ioFail(saved);
  }
  return { ok: true, path: made.path };
}

// A new table with one column "name". The data file comes with the first record.
export async function newTable(io, project, name) {
  if (!validName(name)) return fail("name-ungueltig", name);
  const found = await scan(io, project);
  if (found.tabelle.has(name)) return fail("name-vergeben", fileName(name, "tabelle"));
  if (found.daten.has(name)) return fail("daten-vorhanden", fileName(name, "daten")); // its data would belong to this table
  const text = canon("tabelle", { api: 1, columns: [{ key: "name", label: "Name", type: "text", required: true }] });
  return makeFile(io, project, "tabelle", name, text);
}

// A new query on a table: it shows all records until it gets a filter.
export async function newQuery(io, project, name, table) {
  if (!validName(name)) return fail("name-ungueltig", name);
  const found = await scan(io, project);
  if (!validName(table) || !found.tabelle.has(table)) return fail("tabelle-fehlt", table);
  if (found.abfrage.has(name)) return fail("name-vergeben", fileName(name, "abfrage"));
  return makeFile(io, project, "abfrage", name, canon("abfrage", { api: 1, table }));
}

// The copy of a table (its data with it; queries and forms stay with the original), of a query or of a form.
// kind: "tabelle", "abfrage", "formular" or "vorlage".
export async function duplicate(io, project, kind, from, to) {
  if (!validName(to)) return fail("name-ungueltig", to);
  const found = await scan(io, project);
  if (!found[kind].has(from)) return fail(kind === "tabelle" ? "tabelle-fehlt" : "io", from, { err: "missing" });
  if (found[kind].has(to)) return fail("name-vergeben", fileName(to, kind));
  const kinds = kind === "tabelle" ? ["tabelle", ...(found.daten.has(from) ? ["daten"] : [])] : [kind];
  if (kind === "tabelle" && found.daten.has(to)) return fail("daten-vorhanden", fileName(to, "daten"));
  const sources = [];
  for (const k of kinds) {
    const file = await io.read(filePath(project, k, from));
    if (file.err) return ioFail(file);
    sources.push({ kind: k, file });
  }
  const made = [];
  for (const { kind: k, file } of sources) {
    const result = await makeFile(io, project, k, to, file.text, !!file.bom);
    if (!result.ok) {
      for (const path of made) await io.remove(path);
      return result;
    }
    made.push(result.path);
  }
  return { ok: true, path: made[0], created: made };
}

// A table gets another name: its file, its data, and "table" in the queries and forms that name it. openPaths: the
// paths that are open in tabs. A file that names the table must not be open (the tab would show the old text) and
// must be of this format version (a newer file is not rewritten). Nothing is changed unless all of that is fine; if
// a step fails the steps before it are undone.
export async function renameTable(io, project, from, to, openPaths = []) {
  if (!validName(to)) return fail("name-ungueltig", to);
  if (to === from) return { ok: true, renamed: [], changed: [] };
  const found = await scan(io, project);
  if (!found.tabelle.has(from) && !found.daten.has(from)) return fail("tabelle-fehlt", from);
  if (found.tabelle.has(to)) return fail("name-vergeben", fileName(to, "tabelle"));
  if (found.daten.has(to)) return fail("name-vergeben", fileName(to, "daten"));
  const linked = await findLinked(io, project, from, found);
  const frozen = linked.find(item => item.readonly);
  if (frozen) return fail("schreibgeschuetzt", fileName(frozen.name, frozen.kind));
  const open = new Set(openPaths.map(path => path.toLowerCase()));
  const inTabs = linked.filter(item => open.has(item.path.toLowerCase()));
  if (inTabs.length) return fail("tab-offen", inTabs.map(item => fileName(item.name, item.kind)).join(", "));

  const undo = [];   // what has been done, newest last: async functions that take it back
  const renamed = [];
  const changed = [];
  const stop = async result => {
    for (const step of undo.reverse()) await step();
    return result;
  };
  for (const kind of ["tabelle", "daten"]) {
    if (!found[kind].has(from)) continue;
    const old = filePath(project, kind, from);
    const done = await io.rename(old, fileName(to, kind));
    if (done.err) return stop(ioFail(done));
    undo.push(() => io.rename(done.path, fileName(from, kind)));
    renamed.push({ from: old, to: done.path });
  }
  for (const item of linked) {
    const text = canon(item.kind, { ...item.object, table: to });
    const saved = await io.save(item.path, text, false, item.stamp);
    if (saved.err) return stop(ioFail(saved));
    undo.push(() => io.save(item.path, item.text, item.bom, ""));
    changed.push(item.path);
  }
  return { ok: true, renamed, changed };
}

// A query (or a form) gets another name: only its file, the name is nowhere else.
export async function renameFile(io, project, kind, from, to) {
  if (!validName(to)) return fail("name-ungueltig", to);
  if (to === from) return { ok: true, renamed: [] };
  const found = await scan(io, project);
  if (!found[kind].has(from)) return fail("io", from, { err: "missing" });
  if (found[kind].has(to)) return fail("name-vergeben", fileName(to, kind));
  const old = filePath(project, kind, from);
  const done = await io.rename(old, fileName(to, kind));
  if (done.err) return ioFail(done);
  return { ok: true, renamed: [{ from: old, to: done.path }] };
}

// What deleting a table takes with it: { table, data, linked: [{ kind, name, path }] }, the paths of the files
// that are there (the table or its data may be missing: data without a table, a table without data).
export async function planDelete(io, project, name) {
  const found = await scan(io, project);
  const table = found.tabelle.has(name) ? filePath(project, "tabelle", name) : "";
  const data = found.daten.has(name) ? filePath(project, "daten", name) : "";
  if (!table && !data) return fail("tabelle-fehlt", name);
  const linked = (await findLinked(io, project, name, found)).map(({ kind, name: n, path }) => ({ kind, name: n, path }));
  return { ok: true, table, data, linked, paths: [...linked.map(item => item.path), ...(data ? [data] : []), ...(table ? [table] : [])] };
}

// Puts the files into the trash, one after the other: { ok: true, done, noTrash } (noTrash: the system could not
// take these, the person may delete them for good) or the first other error (done: what was gone before).
export async function trashFiles(io, paths) {
  const done = [];
  const noTrash = [];
  for (const path of paths) {
    const result = await io.trash(path);
    if (result.err === "noTrash") noTrash.push(path);
    else if (result.err) return { ...ioFail(result), done, noTrash };
    else done.push(path);
  }
  return { ok: true, done, noTrash };
}

// Deletes for good (after the person agreed).
export async function removeFiles(io, paths) {
  const done = [];
  for (const path of paths) {
    const result = await io.remove(path);
    if (result.err) return { ...ioFail(result), done };
    done.push(path);
  }
  return { ok: true, done };
}
