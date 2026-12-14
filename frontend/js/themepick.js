// themepick.js: what the color theme list ("Color Theme", Ctrl+K Ctrl+T) shows and what a choice
// changes. Pure functions, no page, so they can be tested with node (tools/test-logic.mjs).
//
// A theme is { type: "light" | "dark", id, name, kind }: a color scheme (schemes.js) of one of the two looks.
// kind is "vim" or "monaco" for a scheme of the user, otherwise "".

import { ids, find, nameOf } from "./schemes.js";

// All themes. The ones of the look that is shown now come first.
export function items(firstType) {
  const of = type => ids(type).map(id => ({ type, id, name: nameOf(id), kind: find(id)?.own?.kind || "" }));
  const light = of("light");
  const dark = of("dark");
  return firstType === "dark" ? [...dark, ...light] : [...light, ...dark];
}

// The theme that is in use: `dark` is the look that is shown (not the setting, which may be "system").
export const current = (s, dark) => ({ type: dark ? "dark" : "light", id: dark ? s.schemeDark : s.schemeLight });

// The settings that choosing `item` changes: its scheme, and the look when it is not the one
// that is shown now (the setting "like the system" stays if the system shows that look already).
export function patch(item, s, systemDark) {
  const dark = s.theme === "dark" || (s.theme === "system" && systemDark);
  const result = { [item.type === "dark" ? "schemeDark" : "schemeLight"]: item.id };
  if (dark !== (item.type === "dark")) result.theme = item.type;
  return result;
}
