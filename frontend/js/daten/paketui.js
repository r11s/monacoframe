// daten/paketui.js: export and import of packages for the person (daten/paket.js does the work, pkgdialog.js asks).
// Called from manageui.js, which knows the project, the io and the hooks:
//   ctx = { io, project, hooks, show(path), problem(result) }.
// Go (paket.go) only reads packages and writes the .zip of an export; every file of the project is written here
// through io, and what is replaced goes to the trash first.

import * as backend from "../backend.js";
import { t } from "../i18n.js";
import { ask } from "../dialog.js";
import { choose } from "./pkgdialog.js";
import * as manage from "./manage.js";
import * as paket from "./paket.js";

const baseOf = path => path.split(/[\\/]/).filter(Boolean).pop() || path;
const ok = () => [{ id: "ok", label: t("dmOk") }];
const key = code => String(code).replace(/-/g, "_");

// The parts of a group: "table, data, 2 queries".
function parts(g) {
  const out = [];
  if (g.hasTable) out.push(t("pkTable"));
  if (g.hasData) out.push(t("pkData"));
  if (g.queries) out.push(g.queries === 1 ? t("pkQuery1") : t("pkQueries", g.queries));
  if (g.forms) out.push(g.forms === 1 ? t("pkForm1") : t("pkForms", g.forms));
  if (g.templates) out.push(g.templates === 1 ? t("pkTemplate1") : t("pkTemplates", g.templates));
  return out.join(", ");
}

// --- Export ---

// preselect: the name of a table (a right click on it), or none: all are chosen.
export async function exportPackage(ctx, preselect = "") {
  const { groups, loose } = await paket.exportGroups(ctx.io, ctx.project);
  const all = loose ? [...groups, loose] : groups;
  if (!all.length) {
    await ask(t("pkNothingToExport"), ok());
    return;
  }
  const chosenAtFirst = id => (preselect ? id === "t:" + preselect : true);
  const state = await choose({
    title: t("pkExportTitle"),
    text: t("pkExportText"),
    field: { label: t("pkTitleLabel"), value: paket.cleanTitle(baseOf(ctx.project.root)), placeholder: "" },
    rows: all.map(g => ({
      id: g.id, kind: "check", label: g.table || t("pkLoose"), detail: parts(g),
      checked: chosenAtFirst(g.id), sub: g.table ? "" : t("pkLooseHint"),
    })),
    options: [{ id: "withData", label: t("pkWithData"), checked: false }],
    ok: t("pkExport"), cancel: t("cancel"),
    validate: s => {
      const chosen = new Set(all.filter(g => s.rows[g.id].checked).map(g => g.id));
      if (!chosen.size) return { ok: false, problem: t("pkErrNothingChosen") };
      if (!paket.exportPaths(all, chosen, s.options.withData).length) return { ok: false, problem: t("pkErrOnlyData") };
      return { ok: true };
    },
  });
  if (!state) return;
  const chosen = new Set(all.filter(g => state.rows[g.id].checked).map(g => g.id));
  const withData = !!state.options.withData;
  const paths = paket.exportPaths(all, chosen, withData);
  const result = await backend.paketExport(paket.cleanTitle(state.field), withData, paths);
  if (result.cancelled) return;
  if (result.err) {
    ctx.hooks.error(result.err, result.detail, result.name);
    return;
  }
  await ask(t("pkExported", result.detail || paths.length, result.name || baseOf(result.path)), ok());
}

// --- Import ---

// kind: "zip" (a package) or "project" (a folder of another project, or of a package; the person chooses in the dialog of the system).
export async function importPackage(ctx, kind) {
  const opened = await backend.paketOpen(kind);
  if (opened.cancelled) return;
  if (opened.err) {
    ctx.hooks.error(opened.err, opened.detail, opened.name);
    return;
  }
  const src = opened.path;
  try {
    await runImportDialog(ctx, src, opened.name, JSON.parse(opened.text));
  } finally {
    backend.paketClose(src);
  }
}

const source = src => ({ read: rel => backend.paketRead(src, rel) });

async function runImportDialog(ctx, src, name, listing) {
  const from = source(src);
  const pkg = await paket.readPackage(listing, from);
  if (!pkg.ok) {
    await ask(t("pkErr_" + key(pkg.code), name), ok());
    return;
  }
  if (!pkg.files.length) {
    await ask(t("pkEmpty", name), ok());
    return;
  }
  const found = await manage.scan(ctx.io, ctx.project);
  const items = await paket.buildPlan(ctx.io, ctx.project, pkg, from, found);
  const byId = new Map(items.map(item => [item.id, item]));
  const label = item => (item.type === "table" ? t("pkTableName", item.name) : t(`pkKind_${item.kind}`, item.name));
  const detail = item => {
    if (item.problem) return t("pkStatusProblem");
    const what = item.type === "table" ? (item.hasData ? t("pkTableData") : t("pkTable")) : "";
    return [t("pkStatus_" + item.status), what].filter(Boolean).join(" · ");
  };
  const warnings = item => [
    ...(item.problem ? [t("pkProb_" + key(item.problem))] : []),
    ...item.warnings.map(w => t("pkWarn_" + key(w.code), w.arg)),
  ];
  const apply = state => {
    for (const item of items) {
      const row = state.rows[item.id];
      item.action = row.action;
      item.newName = row.name;
    }
  };
  const state = await choose({
    title: listing.project ? t("pkCopyTitle", name) : t("pkImportTitle", pkg.title || name),
    text: t(listing.project ? "pkCopyText" : "pkImportText", pkg.files.length) + (pkg.ignored ? "\n" + t("pkIgnored", pkg.ignored) : ""),
    rows: items.map(item => ({
      id: item.id, kind: "action", label: label(item), detail: detail(item), warn: warnings(item),
      actions: item.actions.map(id => ({ id, label: t("pkAct_" + id) })), action: item.action,
      name: suggest(item, found, items), namePlaceholder: t("pkNewName"), off: item.actions.length === 1 && item.actions[0] === "skip",
    })),
    ok: t("pkImport"), cancel: t("cancel"),
    validate: s => {
      apply(s);
      const checked = paket.checkChoices(items, found);
      const rows = {};
      for (const [id, code] of Object.entries(checked.errors)) rows[id] = t("pkErr_" + key(code), s.rows[id].name.trim());
      const any = items.some(item => ["import", "replace", "rename"].includes(item.action));
      return { ok: checked.ok && any, rows, problem: any || !checked.ok ? "" : t("pkErrNothingChosenImport") };
    },
  });
  if (!state) return;
  apply(state);
  const result = await paket.runImport(ctx.io, ctx.project, pkg, from, items, ctx.hooks.openPaths());
  await ctx.hooks.reload();
  if (result.imported.length) await ctx.hooks.reveal(result.imported[0]);
  const lines = [t("pkDone", result.imported.length, result.skipped)];
  if (result.failed.length) lines.push(t("pkFailedHead"));
  for (const f of result.failed) lines.push("• " + failureLine(f, byId.get(f.id), label));
  await ask(lines.join("\n"), ok());
}

// A proposal for a new name: name-2, name-3 ... that nobody has (the project, the package).
function suggest(item, found, items) {
  const kinds = item.type === "table" ? item.files.map(file => file.kind) : [item.kind];
  const used = new Set(items.filter(other => other !== item).map(other => other.name));
  for (let n = 2; n < 100; n++) {
    const name = item.name.slice(0, 50 - `-${n}`.length).replace(/-+$/, "") + `-${n}`;
    if (!kinds.some(kind => found[kind].has(name)) && !used.has(name)) return name;
  }
  return "";
}

function failureLine(f, item, label) {
  const name = item ? label(item) : f.name;
  let reason;
  if (f.code === "io") reason = t("err_" + f.err, f.detail || f.name);
  else if (f.code === "datei") reason = (f.detail ? f.detail + ": " : "") + t("pkProb_" + key(f.arg));
  else reason = t("pkFail_" + key(f.code), f.arg ?? "");
  return `${name}: ${reason}`;
}
