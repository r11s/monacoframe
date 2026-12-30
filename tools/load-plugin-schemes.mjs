// load-plugin-schemes.mjs: for the tests. The color schemes are the plugin frontend/plugins/vim-colors; the
// program loads it with plugins.js, the tests do the same by hand: read schemes.json, check it with
// pluginparse.js and give it to schemes.js. The answer is { schemes, problems } of the check.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const js = path.join(root, "frontend", "js");
const colors = await import(pathToFileURL(path.join(js, "settings", "schemes.js")));
const { parseSchemes } = await import(pathToFileURL(path.join(js, "settings", "pluginparse.js")));

export const pluginFolder = path.join(root, "frontend", "plugins", "vim-colors");
export const pluginsFolder = path.join(root, "frontend", "plugins");

// The schemes of the plugins that come with the program, in this order. ids: which plugins (all by default).
export const bundled = (ids = ["vim-colors", "netbeans-earth"]) => {
  const all = [];
  const problems = {};
  const taken = new Set();
  for (const id of ids) {
    const text = readFileSync(path.join(pluginsFolder, id, "schemes.json"), "utf8");
    const read = parseSchemes(text, colors.standard, taken);
    problems[id] = read.problems;
    for (const scheme of read.schemes) {
      taken.add(scheme.id);
      all.push({ ...scheme, plugin: id });
    }
  }
  colors.setPlugin(all);
  return { schemes: all, problems };
};

// Only the color schemes of Vim (the tests of the Vim coloring and of the 34 schemes use these).
export const vimColors = () => {
  const read = bundled(["vim-colors"]);
  return { schemes: read.schemes, problems: read.problems["vim-colors"] };
};
