// schemefiles.js: the color schemes of the user (~/.monacoframe/themes): read again after a change.

import * as colors from "../settings/schemes.js";
import * as ownschemes from "../settings/ownschemes.js";
import * as settings from "../settings/settings.js";
import { applyAppearance } from "./appearance.js";
import { showError } from "./message.js";
import { isWindows } from "./state.js";

// The first problem of the files, with the place (vim/name.json) and how many more there are.
export function showSchemeProblems(problems) {
  const first = problems[0];
  const others = problems.length - 1;
  const more = others > 0 ? ` (+${others})` : "";
  showError("badTheme", `${first.kind}/${first.file}: ${first.message}${more}`);
}

// reloadSchemes reads the files again and uses them: what a changed file looks like, a scheme that
// is gone is replaced by the standard colors. The page of the settings lists the new names.
export async function reloadSchemes() {
  const { problems } = await ownschemes.reload();
  const values = settings.get();
  const gone = {};
  if (values.schemeLight !== colors.standard && !colors.schemeById(values.schemeLight)) gone.schemeLight = colors.standard;
  if (values.schemeDark !== colors.standard && !colors.schemeById(values.schemeDark)) gone.schemeDark = colors.standard;
  if (Object.keys(gone).length) settings.update(gone);
  else applyAppearance(values);
  settings.retranslate();
  if (problems.length) showSchemeProblems(problems);
}

// A file of the color schemes of the user was saved: the scheme is read again and shows at once.
export function schemeFileSaved(path) {
  if (ownschemes.isThemeFile(path, isWindows)) reloadSchemes();
}
