// themepick.js: what the color theme list ("Color Theme", Ctrl+K Ctrl+T) shows and what a choice
// changes. Pure functions, no page, so they can be tested with node (tools/test-logic.mjs).
//
// A theme is { type: "light" | "dark", id, name, kind }: a color scheme (schemes.js) of one of the two looks.
// kind is "vim" or "monaco" for a scheme of the user, otherwise "".

import { ids, schemeById, nameOf } from "./schemes.js";

// The themes of one look ("light" or "dark"), by name.
export function items(type) {
  const list = [];
  for (const id of ids(type)) {
    list.push({ type, id, name: nameOf(id), kind: schemeById(id)?.own?.kind || "" });
  }
  return list;
}

// The theme that is in use: `dark` is the look that is shown (not the setting, which may be "system").
export function current(values, dark) {
  return { type: dark ? "dark" : "light", id: dark ? values.schemeDark : values.schemeLight };
}

// The settings that choosing `item` changes: its scheme, and the look when it is not the one
// that is shown now (the setting "like the system" stays if the system shows that look already).
export function patch(item, values, systemDark) {
  const dark = values.theme === "dark" || (values.theme === "system" && systemDark);
  const result = { [item.type === "dark" ? "schemeDark" : "schemeLight"]: item.id };
  if (dark !== (item.type === "dark")) result.theme = item.type;
  return result;
}
