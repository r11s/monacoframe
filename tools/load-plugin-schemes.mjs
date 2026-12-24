// load-plugin-schemes.mjs: for the tests. The color schemes are the plugin frontend/plugins/vim-colors; the
// program loads it with plugins.js, the tests do the same by hand: read schemes.json, check it with
// pluginparse.js and give it to schemes.js. The answer is { schemes, problems } of the check.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const js = path.join(root, "frontend", "js");
const colors = await import(pathToFileURL(path.join(js, "schemes.js")));
const { parseSchemes } = await import(pathToFileURL(path.join(js, "pluginparse.js")));

export const pluginFolder = path.join(root, "frontend", "plugins", "vim-colors");
export const vimColors = () => {
  const text = readFileSync(path.join(pluginFolder, "schemes.json"), "utf8");
  const read = parseSchemes(text, colors.standard);
  colors.setPlugin(read.schemes.map(scheme => ({ ...scheme, plugin: "vim-colors" })));
  return read;
};
