// plugins.js: the plugins at run time. Asks Go for the plugins (internal/plugins: the ones that come with the program
// and those of ~/.monacoframe/plugins), checks what they give (pluginparse.js) and hands it on: today the
// color schemes go to schemes.js, so that the list of themes, the settings and the editor see them. Read once,
// when the program starts, before the settings (they may name a scheme of a plugin).

import { standard, setPlugin, setOff } from "./schemes.js";
import { parseSchemes } from "./pluginparse.js";

// Before init: nothing can be read.
async function nothingToRead() {
  return null;
}

let readPlugins = nothingToRead; // reads the plugins (Go), see init
let list = [];  // what is shown in Help > Plugins
let dir = "";   // the folder of the plugins of the user (it may not exist)

// The plugins, for the list: { id, name, version, description, license, source, dir, disabled, schemes (the number),
// colorizer (the name of the module, or ""), stamp, err, detail, problems (texts) }.
export function all() {
  return list;
}

export function folder() {
  return dir;
}

// The plugin with this id, or undefined.
function pluginById(id) {
  for (const plugin of list) {
    if (plugin.id === id) return plugin;
  }
  return undefined;
}

// The module of the plugin that colors text (see vimcolor.js): the address, or "" if no plugin on and in order has one. The
// first one counts. The address changes when the file was changed, so that a plugin that was installed again is loaded again.
export function colorizer() {
  let plugin = null;
  for (const item of list) {
    if (item.colorizer && !item.disabled && !item.err) {
      plugin = item;
      break;
    }
  }
  return plugin ? { id: plugin.id, url: `/plugins/${plugin.id}/${plugin.colorizer}?v=${plugin.stamp}` } : { id: "", url: "" };
}

// A plugin could not be used after all (its module did not load): the text is listed with the others.
export function fail(id, text) {
  const plugin = pluginById(id);
  if (plugin && text) plugin.problems.push(text);
}

// The first problem of all plugins ("name: what is wrong") and the number of the others, or "".
export function summary() {
  const lines = [];
  for (const plugin of list) {
    if (plugin.disabled) continue;
    if (plugin.err) {
      const why = plugin.detail || plugin.err;
      lines.push(`${plugin.id}: ${why}`);
    }
    for (const problem of plugin.problems) lines.push(`${plugin.id}: ${problem}`);
  }
  if (lines.length === 0) return "";
  const others = lines.length - 1;
  return others > 0 ? `${lines[0]} (+${others})` : lines[0];
}

// load asks for the plugins and uses them (it can be called again: what a plugin gave before is replaced).
// A plugin with a problem is listed with it and gives what it can; one that is switched off gives nothing.
// init says where the plugins are read from: a function that gives { dir, plugins, err } (Go, see app/start.js).
export function init(read) {
  readPlugins = read;
}

// Reads the list of the plugins from Go and takes over their color schemes; the schemes of a plugin that is switched off
// are known, but not used.
export async function load() {
  let result = null;
  try {
    result = await readPlugins();
  } catch {
    result = null;
  }
  if (!result || result.err) return;
  dir = result.dir || "";
  const schemes = [];
  const off = [];
  const taken = new Set([standard]);
  const items = [];
  for (const plugin of result.plugins || []) {
    const item = { id: plugin.id, name: plugin.name, version: plugin.version, description: plugin.description,
      license: plugin.license, source: plugin.source, dir: plugin.dir, disabled: Boolean(plugin.disabled), schemes: 0,
      colorizer: plugin.colorizer || "", stamp: plugin.stamp || 0, err: plugin.err || "",
      detail: plugin.detail || "", problems: [] };
    if (plugin.schemes) {
      const read = parseSchemes(plugin.schemes, standard, taken);
      for (const scheme of read.schemes) {
        taken.add(scheme.id);
        if (plugin.disabled) off.push(scheme.id); // known, but not used
        else schemes.push({ ...scheme, plugin: plugin.id });
      }
      item.schemes = read.schemes.length;
      item.problems = read.problems;
    }
    items.push(item);
  }
  list = items;
  setPlugin(schemes);
  setOff(off);
}
