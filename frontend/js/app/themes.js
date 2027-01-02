// themes.js: File > New Color Scheme from the Current One and the list of color schemes (Ctrl+K Ctrl+T).

import * as backend from "../backend.js";
import * as colors from "../settings/schemes.js";
import { copyOf, fileNameOf, stem as schemeStem } from "../settings/schemeimport.js";
import * as ownschemes from "../settings/ownschemes.js";
import * as picker from "../ui/picker.js";
import { prompt } from "../ui/dialog.js";
import * as settings from "../settings/settings.js";
import { t } from "../i18n.js";
import * as themepick from "../settings/themepick.js";
import { applyAppearance, darkQuery, wantsDark } from "./appearance.js";
import { openResult } from "./files.js";
import { showError } from "./message.js";
import { focusContent } from "./previewglue.js";
import { reloadSchemes } from "./schemefiles.js";

// File > New Color Scheme from the Current One: copies the scheme that is shown as a file into
// ~/.monacoframe/themes/vim (a scheme of Vim) or /monaco (the standard colors; a scheme of the user
// stays what it is), uses it and opens the file to edit it.
export async function newColorScheme() {
  await ownschemes.reload();
  const values = settings.get();
  const dark = wantsDark(values);
  const scheme = colors.schemeById(dark ? values.schemeDark : values.schemeLight) || null; // null: the standard colors
  const kind = scheme ? (scheme.own ? scheme.own.kind : "vim") : "monaco";
  // The user names it: the name is shown in the lists and is the name of the file.
  const taken = new Set();
  for (const file of ownschemes.names(kind)) taken.add(schemeStem(file).toLowerCase());
  const name = await prompt(t("schemeNameAsk", scheme ? scheme.name : "MonacoFrame"), {
    ok: t("schemeNameCreate"),
    cancel: t("cancel"),
    placeholder: t("schemeNamePlaceholder"),
    check(value) {
      const file = fileNameOf(value);
      if (!file) return { ok: false };
      return taken.has(schemeStem(file).toLowerCase()) ? { ok: false, error: t("schemeNameTaken") } : { ok: true };
    },
  });
  if (name === null) {
    focusContent();
    return;
  }
  const file = fileNameOf(name);
  // The standard colors are the ones of style.css: asked from the page.
  const computed = getComputedStyle(document.documentElement);
  function read(variable) {
    return computed.getPropertyValue(variable).trim();
  }
  const ui = { bg: read("--bg"), fg: read("--fg"), bar: read("--bar"), line: read("--line"), accent: read("--accent"),
    errorBg: read("--error-bg"), errorFg: read("--error-fg") };
  const copy = copyOf(scheme, dark, ui, name);
  const created = await backend.createTheme(copy.kind, file, copy.text);
  if (created.err) {
    showError(created.err, created.detail, file);
    return;
  }
  await reloadSchemes();
  const stem = schemeStem(file);
  const id = `own:${copy.kind}/${stem}`;
  if (colors.schemeById(id)) settings.update({ [dark ? "schemeDark" : "schemeLight"]: id });
  openResult(await backend.readFile(created.path));
}

// The place of the theme with this id in the list, or -1.
function indexOfTheme(list, id) {
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) return i;
  }
  return -1;
}

// pickTheme (File > Color Theme Light / Dark, Ctrl+K Ctrl+T): the color themes of one look in a list, by
// name. Moving through it shows each theme at once; Enter keeps the one that is shown, Esc brings back the
// old one. A theme of the look that is not shown changes the look too (themepick.js). Without a look: the
// one that is shown.
export async function pickTheme(type) {
  await reloadSchemes(); // files that were made or changed outside
  const values = settings.get();
  const dark = type ? type === "dark" : wantsDark(values);
  const list = themepick.items(dark ? "dark" : "light");
  const now = themepick.current(values, dark);
  function look(theme) {
    return { ...settings.get(), ...themepick.patch(theme, settings.get(), darkQuery.matches) };
  }
  const items = [];
  for (const theme of list) {
    items.push({ name: theme.name, detail: theme.kind ? t("themeOwn", theme.kind) : "", value: theme });
  }
  picker.open({
    placeholder: t(dark ? "themePlaceholderDark" : "themePlaceholderLight"),
    hint: t("themeHint"),
    items,
    current: indexOfTheme(list, now.id),
    preview(theme) {
      applyAppearance(look(theme));
    },
    accept(theme) {
      settings.update(themepick.patch(theme, settings.get(), darkQuery.matches));
    },
    cancel() {
      applyAppearance(settings.get());
    },
  });
}
