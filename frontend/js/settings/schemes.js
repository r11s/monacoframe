// schemes.js: the color schemes. The ones of the standard (MonacoFrame itself) are the colors of
// style.css and Monaco's "vs" and "vs-dark"; the other ones come from plugins (the plugin vim-colors
// brings the color schemes of Vim: frontend/plugins/vim-colors) and from the files of the user.
//
// ui      the colors of the window around the editor: the variables of style.css (appearance.js sets them)
// editor  for Monaco: monaco.editor.defineTheme (view.js). semantic: the colors of Vim's groups

// The scheme that MonacoFrame has had from the start: no entry here, the colors are in style.css
// and Monaco's own "vs" and "vs-dark".
export const standard = "monacoframe";

// The schemes of the plugins (plugins.js fills the list when the program starts, after checking them
// with pluginparse.js): { id, name, type, ui, editor: { colors, rules, semantic } } and plugin: the id
// of the plugin. Without the plugins the list is empty and only the standard colors are there.
export const schemes = [];
export function setPlugin(list) {
  schemes.splice(0, schemes.length, ...list);
}

// The ids of schemes of plugins that are switched off: schemes of the user may name one of them as their base
// (schemeimport.js); they wait until the plugin is on again.
export const off = new Set();
export function setOff(ids) {
  off.clear();
  for (const id of ids) off.add(id);
}

// The schemes of the user (ownschemes.js reads them from ~/.monacoframe/themes): same form, with the
// id "own:vim/<file>" or "own:monaco/<file>" and own: { kind, file } besides. The list is replaced
// whenever the files are read again.
export const own = [];
export function setOwn(list) {
  own.splice(0, own.length, ...list);
}

// The scheme with this id (one of the program first, then one of the user), or undefined (also for the standard one).
export function schemeById(id) {
  for (const scheme of schemes) {
    if (scheme.id === id) return scheme;
  }
  for (const scheme of own) {
    if (scheme.id === id) return scheme;
  }
  return undefined;
}

// The ids of the schemes of one type ("light" or "dark"), by name (the standard one, those of the user
// and the others together; the same names by id).
const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
function byNameThenId(first, second) {
  const byName = collator.compare(first.name, second.name);
  if (byName !== 0) return byName;
  if (first.id < second.id) return -1;
  return first.id > second.id ? 1 : 0;
}

// The ids of the color schemes of one type (light or dark), sorted by name; the standard scheme is one of them.
export function ids(type) {
  const list = [{ id: standard, name: "MonacoFrame" }];
  for (const scheme of own) {
    if (scheme.type === type) list.push(scheme);
  }
  for (const scheme of schemes) {
    if (scheme.type === type) list.push(scheme);
  }
  list.sort(byNameThenId);
  const result = [];
  for (const scheme of list) result.push(scheme.id);
  return result;
}

// The name to show.
export function nameOf(id) {
  if (id === standard) return "MonacoFrame";
  return schemeById(id)?.name || id;
}
