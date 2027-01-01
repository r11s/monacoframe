// pluginsui.js: Help > Plugins: what the buttons of the window do, and what a change of the plugins causes.

import { ask } from "../ui/dialog.js";
import * as backend from "../backend.js";
import * as help from "../ui/help.js";
import * as plugins from "../settings/plugins.js";
import { t } from "../i18n.js";
import * as vimcolor from "../editor/vimcolor.js";
import { reloadSchemes } from "./schemefiles.js";

// Plugins were installed, removed, switched on or off, here or in another window: read them again, use what they
// give (a scheme that is gone is replaced by the standard colors) and show the new list if the window is open.
export async function pluginsChanged() {
  await plugins.load();
  await useColorizer();
  await reloadSchemes();
  help.updatePlugins(plugins.all(), plugins.folder());
}

// The plugin that colors text (vimcolor.js) is loaded, changed or let go. The colors of the editor are set again by the
// caller (reloadSchemes, the settings), because they depend on whether there is such a plugin.
export async function useColorizer() {
  const { id, url } = plugins.colorizer();
  const problem = await vimcolor.use(url);
  if (problem) plugins.fail(id, problem);
}

function pluginError(result) {
  return t(`err_${result.err}`, result.detail || result.name);
}

// What the buttons of the window do. Each answers with the line for the top of the window.
export const pluginActions = {
  async toggle(plugin) {
    const result = await backend.setPluginEnabled(plugin.id, plugin.disabled);
    return result.err ? pluginError(result) : "";
  },
  async remove(plugin) {
    const answer = await ask(t("pluginRemoveAsk", plugin.name), [{ id: "yes", label: t("pluginRemoveYes") }, { id: "no", label: t("cancel") }]);
    if (answer !== "yes") return "";
    const result = await backend.removePlugin(plugin.id);
    return result.err ? pluginError(result) : t("pluginRemoved", plugin.name);
  },
  async install(kind) {
    let result = await backend.installPlugin(kind);
    if (result.cancelled) return "";
    // A plugin with code runs in the window with the rights of the program: the user says yes first.
    if (result.err === "pluginCode") {
      const answer = await ask(t("pluginCodeAsk", result.name), [{ id: "yes", label: t("pluginCodeYes") }, { id: "no", label: t("cancel") }]);
      if (answer !== "yes") return "";
      result = await backend.installPluginAt(result.path);
    }
    return result.err ? pluginError(result) : t("pluginInstalled", result.name);
  },
};
