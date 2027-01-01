// vimcolor.js: the place where a plugin that colors text (a "colorizer", see internal/plugins) is joined to the editor. Today
// that is the plugin "Syntax colors like Vim" (optional-plugins/vim-syntax/ in the repository, not part of the program: it is
// installed in Help > Plugins). MonacoFrame itself knows nothing of Vim's rules; it only knows this form:
//
//   the module of the plugin has start(monaco, host) and gives back { setScheme(scheme | null), changed(model),
//   groupsOf(model), dispose() }; host = { pathOf(model) } tells the path of a model that was renamed.
//
// Without the plugin (not installed, switched off, broken) available() is false and everything here does nothing:
// the editor keeps the colors of Monaco, and the printing too.

import monaco from "../../vendor/monaco/monaco.js";

let instance = null;   // what start() of the plugin gave back
let loaded = "";       // the address of the module that is in use
let wanted = "";       // the address that should be in use
let scheme = null;     // the scheme the editor colors with now (kept for a plugin that comes later)
let round = 0;         // a call of use() that is overtaken by a newer one does nothing

// The paths of the models that were renamed ("" = no file); the plugin asks for them.
const paths = new WeakMap();
const host = {
  pathOf(model) {
    return paths.has(model) ? paths.get(model) : undefined;
  },
};

// Is a plugin at work?
export function available() {
  return Boolean(instance);
}

// use: the address of the module of the plugin that colors ("" for none). Loads it, or lets the one in use go. A new
// address (the plugin was installed again) makes a new load. Gives "" or the text of what went wrong.
export async function use(url) {
  wanted = url || "";
  const mine = ++round;
  if (wanted === loaded) return "";
  if (instance) {
    try { instance.dispose(); } catch { /* it is gone anyway */ }
    instance = null;
  }
  loaded = "";
  if (!wanted) return "";
  try {
    const module = await import(/* @vite-ignore */ wanted);
    if (mine !== round) return ""; // another call came in the meantime; it does what is needed
    if (typeof module.start !== "function") throw new Error("start() is missing");
    const made = module.start(monaco, host);
    if (!made || typeof made.setScheme !== "function" || typeof made.groupsOf !== "function") throw new Error("start() gave no colorizer");
    instance = made;
    loaded = wanted;
    instance.setScheme(scheme);
  } catch (error) {
    return String(error?.message || error);
  }
  return "";
}

// setScheme: the scheme of schemes.js to color for, or null for none (the standard colors).
export function setScheme(next) {
  scheme = next;
  if (instance) instance.setScheme(next);
}

// setPath tells that the file of a model has another path (Save As, rename, move).
export function setPath(model, path) {
  paths.set(model, path);
  if (instance?.changed) instance.changed(model);
}

// groupsOf(model): the colored pieces of the whole text, for printing: { list, names }, or null if nothing is colored.
export async function groupsOf(model) {
  if (!instance) return null;
  try {
    return await instance.groupsOf(model);
  } catch {
    return null;
  }
}
