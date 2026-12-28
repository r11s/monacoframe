// daten/columnsave.js: what happens when the file of a table is saved (Ctrl+S). The renames made in the view of the columns are carried
// along: the records of the table, the queries, forms and templates that name the column get the new key (columns.js), after
// the person has been told what will change. app.js asks prepare(path, text) before it writes the table file.

import { applyChanges, parseTable, planChanges } from "./columns.js";
import { placeOf } from "./manage.js";

const KINDS = ["abfrage", "formular", "vorlage"];

// The sentences of the question and of the problems. text(key, ...args): i18n t. Pure.
export function summary({ table, renames, plan, text }) {
  const lines = [];
  for (const { from, to } of renames) lines.push(text("colRenameLine", from, to));
  const data = plan.files.find(file => file.kind === "daten");
  if (data) lines.push(text("colDataLine", data.count));
  for (const kind of KINDS) {
    for (const file of plan.files.filter(item => item.kind === kind)) lines.push(text("colFileLine", text("colKind_" + kind), file.name));
  }
  const stale = plan.stale.map(file => text("colStaleLine", text("colKind_" + file.kind), file.name, file.keys.join(", ")));
  const parts = [text(plan.files.length ? "colSaveAsk" : "colSaveAsk0", table)];
  if (plan.files.length) parts.push(lines.map(line => "• " + line).join("\n"));
  if (stale.length) parts.push(text("colStaleHead") + "\n" + stale.map(line => "• " + line).join("\n"));
  return parts.join("\n\n");
}

// The sentence for a blocker of planChanges.
export function blocker(item, text) {
  switch (item.code) {
    case "daten-fehlerhaft": return text("colBlock_daten_fehlerhaft", item.arg);
    case "schreibgeschuetzt": return text("colBlock_schreibgeschuetzt", item.arg);
    case "werte-vorhanden": return text("colBlock_werte_vorhanden", item.arg, item.id);
    default: return text("colBlock_lesen", item.arg);
  }
}

// create({ io, text, ask, openPaths(), sessions, error(code, detail, name) })
export function create({ io, text, ask, openPaths, sessions, error }) {
  const okButton = [{ id: "ok", label: text("dmOk") }];

  // prepare(path, newText) → { ok: false } (do not save: a question was answered with Cancel, or a problem was shown)
  // or { ok: true, undo(), done() }: undo() puts the other files back if the table could not be written, done() when it was.
  async function prepare(path, newText) {
    const none = { ok: true, undo: async () => {}, done: () => sessions.saved(path) };
    const place = placeOf(path);
    if (!place || place.kind !== "tabelle") return none;
    const now = parseTable(newText);
    if (!now.ok) return none; // a table file with an error is saved as it is (the source is the person's)
    const disk = await io.read(path);
    if (disk.err) return none; // a table that is new: nothing is named yet
    const before = parseTable(disk.text);
    if (!before.ok) return none;
    const newKeys = now.columns.map(column => column.key);
    const diskKeys = before.columns.map(column => column.key);
    sessions.sync(path, newKeys);
    const renames = sessions.list(path, diskKeys);
    const sources = new Set(renames.map(item => item.from));
    const removed = diskKeys.filter(key => !newKeys.includes(key) && !sources.has(key));
    if (!renames.length && !removed.length) return none;
    const plan = await planChanges(io, place.project, place.name, renames, removed, now.columns, openPaths());
    if (plan.blockers.length) {
      await ask(text("colBlockHead") + "\n\n" + plan.blockers.map(item => "• " + blocker(item, text)).join("\n"), okButton);
      return { ok: false };
    }
    if (plan.open.length) {
      await ask(text("colOpenFiles", plan.open.join(", ")), okButton);
      return { ok: false };
    }
    if (plan.files.length || plan.stale.length) {
      const choice = await ask(summary({ table: now.title || place.name, renames, plan, text }), [
        { id: "save", label: plan.files.length ? text("colSaveAdjust") : text("colSaveOnly") },
        { id: "cancel", label: text("cancel") },
      ]);
      if (choice !== "save") return { ok: false };
    }
    if (!plan.files.length) return none;
    const result = await applyChanges(io, plan);
    if (!result.ok) {
      error(result.err, result.detail, result.name);
      return { ok: false };
    }
    return { ok: true, undo: result.undo, done: () => sessions.saved(path) };
  }

  return { prepare };
}
