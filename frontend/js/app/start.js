// start.js: the start of the window: everything is built, then the last session comes back and the command line is read.

import * as backend from "../backend.js";
import * as help from "../ui/help.js";
import * as hexview from "../editor/hexview.js";
import * as menu from "../ui/menu.js";
import * as ownschemes from "../settings/ownschemes.js";
import * as plugins from "../settings/plugins.js";
import * as preview from "../preview/preview.js";
import { setLanguage } from "../i18n.js";
import * as settings from "../settings/settings.js";
import * as tree from "../ui/tree.js";
import * as view from "../editor/view.js";
import { applyAppearance, darkQuery, wantsDark } from "./appearance.js";
import { applyTexts, settingsChanged, settingsKeptElsewhere, settingsShown } from "./appsettings.js";
import { browse } from "./browser.js";
import { closeTab, closeWindow } from "./closing.js";
import { previewMenu, tabMenu } from "./tabmenus.js";
import { formatDocument, newTab, open, openResult } from "./files.js";
import { openFolder, openRecent, setupSplitter, showFolder, sideWidth } from "./folder.js";
import { buildMenus, editorMenuActions } from "./menubar.js";
import { clearError, showError } from "./message.js";
import { pluginsChanged, useColorizer } from "./pluginsui.js";
import { focusContent, previewSoon } from "./previewglue.js";
import { showSchemeProblems } from "./schemefiles.js";
import { noteRecent, remember } from "./session.js";
import { $, folderName, samePath, state, viewKindOf } from "./state.js";
import { inspectSvg, markUnsafeSoon } from "./svg.js";
import { initKeys } from "./keys.js";
import { layout, pathChanged, pathGone, refresh, show, showPosition, tabbar } from "./tabs.js";
import { pickTheme } from "./themes.js";
import { editAt, togglePreview } from "./viewmode.js";

// restore builds the last session again. Files and folders that are gone are
// left out without a message.
async function restore(json) {
  let saved = null;
  try { saved = json ? JSON.parse(json) : null; } catch { /* damaged: start empty */ }
  if (!saved || typeof saved !== "object") return;

  if (saved.side && saved.side.visible === false) {
    $("side").hidden = true;
    $("splitter").hidden = true;
  }
  if (saved.side && saved.side.width >= 140) sideWidth(Math.min(saved.side.width, window.innerWidth - 200));

  if (typeof saved.folder === "string" && saved.folder) {
    const listing = await backend.listDir(saved.folder);
    if (!listing.err) await showFolder({ path: saved.folder, name: folderName(saved.folder) });
  }
  for (const item of Array.isArray(saved.tabs) ? saved.tabs : []) {
    if (!item || typeof item.path !== "string") continue;
    const result = await backend.readFile(item.path);
    if (result.err || !openResult(result)) continue;
    view.setCursor({ line: item.line, column: item.column });
    if (item.source === true && state.active && viewKindOf(state.active)) { // the source was shown, not the view
      state.active.source = true;
      layout();
      refresh();
    }
  }
  const wanted = state.tabs.find(tab => tab.path && saved.active && samePath(tab.path, saved.active));
  if (wanted) show(wanted);
  clearError();
}

export async function main() {
  tabbar.close = closeTab; // the tab bar knows nothing of the modules that close tabs and make menus
  tabbar.menu = tabMenu;
  initKeys();
  await backend.windowKey(); // before the events: they name the window they are for
  plugins.init(backend.pluginFiles);
  ownschemes.init(backend.themeFiles);
  await plugins.load(); // before the settings: they may name a scheme of a plugin
  await useColorizer(); // and the colors of the editor may need the plugin that colors text
  const schemeProblems = (await ownschemes.reload()).problems; // before the settings: they may name one of them
  settings.load(await backend.loadSettings());
  setLanguage(settings.get().language);
  applyTexts();
  $("side-folder").addEventListener("click", openFolder);
  $("start-folder").addEventListener("click", openFolder);
  $("start-open").addEventListener("click", open);
  $("start-new").addEventListener("click", newTab);
  $("start-recent").addEventListener("click", () => openRecent("folder"));
  $("refresh").addEventListener("click", () => tree.reload());
  $("quick").addEventListener("close", () => focusContent());
  $("help").addEventListener("close", () => focusContent());
  settings.init(settingsChanged, settingsShown);
  menu.init($("menubar"), buildMenus, () => focusContent());
  state.shownLanguage = settings.get().language;

  view.start($("editor"), { change: () => { refresh(); previewSoon(); markUnsafeSoon(); }, cursor: showPosition }, settings.get(), wantsDark(settings.get()));
  preview.init({ openFile: async path => openResult(await backend.readFile(path)), openWeb: async url => {
      const result = await backend.openURL(url);
      if (result.err) showError(result.err, result.detail, result.name);
    }, contextMenu: previewMenu,
    edit: editAt,
    pageResource: backend.pageResource,
  });
  $("viewmode").addEventListener("click", () => togglePreview());
  view.setMenuActions(editorMenuActions());
  view.chord(() => pickTheme());
  view.formatKey(formatDocument);
  hexview.init((code, detail, name) => showError(code, detail, name), backend.fileSection);
  applyAppearance(settings.get());
  darkQuery.addEventListener("change", () => {
    if (settings.get().theme === "system") applyAppearance(settings.get());
  });
  setupSplitter();
  tree.init($("tree"), {
    open: async path => openResult(await backend.readFile(path)),
    error: (code, detail, path) => showError(code, detail, path),
    renamed: pathChanged,
    deleted: pathGone,
    browse: path => browse(path),
    inspect: inspectSvg,
  }, {
    listDir: backend.listDir, rename: backend.rename, createFile: backend.createFile, createFolder: backend.createFolder,
    move: backend.move, copy: backend.copy, trash: backend.trash, remove: backend.remove, reveal: backend.reveal,
  });
  // The web view's own menu never opens over the tabs, and a right click leaves the focus where it is.
  $("tabs").addEventListener("contextmenu", event => event.preventDefault());
  $("tabs").addEventListener("mousedown", event => { if (event.button === 2) event.preventDefault(); });
  // The files may have changed while another program was in front.
  window.addEventListener("focus", () => tree.reload());
  // Closing the window, Cmd+Q: Go keeps the program open and asks us first.
  backend.onClosing(closeWindow);
  backend.onAbout(async () => help.showAbout(await backend.version()));
  backend.onSettingsChanged(settingsKeptElsewhere);
  backend.onPluginsChanged(pluginsChanged);

  // The last session first, then what the command line says on top of it.
  await restore(await backend.loadSession());

  // A folder named on the command line fills the file tree.
  const folder = await backend.startFolder();
  if (folder.path) await showFolder(folder);

  // Files named on the command line, each in its own tab. The last one is shown.
  const started = await backend.startFiles();
  for (const result of started) openResult(result);
  state.restoring = false;
  if (state.tabs.length === 0) {
    layout(); // no file: the start view, or an empty place with a folder
    refresh();
  }
  // What the command line named counts as opened by the user (the session does not).
  if (folder.path) noteRecent("folder", folder.path);
  for (const result of started) if (!result.err) noteRecent("file", result.path);
  remember();
  // after the tabs: showing a tab clears the message
  if (plugins.summary()) showError("badPlugin", plugins.summary());
  else if (schemeProblems.length) showSchemeProblems(schemeProblems);
  await backend.ready();
}
