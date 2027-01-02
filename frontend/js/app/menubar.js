// menubar.js: the menus of the menu bar. They are asked again every time a menu opens, so that the checks are right.

import * as backend from "../backend.js";
import * as help from "../ui/help.js";
import * as menu from "../ui/menu.js";
import * as plugins from "../settings/plugins.js";
import * as settings from "../settings/settings.js";
import { t } from "../i18n.js";
import * as view from "../editor/view.js";
import { wantsDark } from "./appearance.js";
import { openInBrowser, showAsHtml, showManual } from "./browser.js";
import { closeTab, quitAll } from "./closing.js";
import { dirtyTabs, formatDocument, newTab, open, save, saveAll, saveAs } from "./files.js";
import { closeFolder, newWindow, openFolder, openFolderInNewWindow, openRecent, quickOpen, toggleSide } from "./folder.js";
import { pluginActions } from "./pluginsui.js";
import { $, canBrowse, isWindows, kindOf, previewKindOfTab, state, switchLabel, viewKindOf } from "./state.js";
import { cleanSvgTab } from "./svg.js";
import { step } from "./tabs.js";
import { newColorScheme, pickTheme } from "./themes.js";
import { toggleHex, togglePreview, toggleWrap } from "./viewmode.js";

// What the entries do. Each has a name: the functions they call take arguments that a menu must not give them.
function runTogglePreview() {
  togglePreview();
}

function runOpenInBrowser() {
  openInBrowser();
}

function runShowAsHtml() {
  showAsHtml();
}

function runSave() {
  save();
}

function runSaveAs() {
  saveAs();
}

function runCloseTab() {
  closeTab(state.active);
}

function recentFolders() {
  openRecent("folder");
}

function recentFiles() {
  openRecent("file");
}

function lightThemes() {
  pickTheme("light");
}

function darkThemes() {
  pickTheme("dark");
}

function goToNextTab() {
  step(1);
}

function goToPreviousTab() {
  step(-1);
}

// The entry that runs an editor command (undo, paste ...).
function edit(command) {
  function runCommand() {
    view.run(command);
  }
  return runCommand;
}

// The entry that sets the size of the font.
function font(size) {
  function setSize() {
    settings.update({ fontSize: size });
  }
  return setSize;
}

// The entries of the context menu of the editor (Monaco shows them where the conditions hold).
export function editorMenuActions() {
  return [
    { id: "preview", label: t("mViewRendered"), when: "mfPreviewable", run: runTogglePreview },
    { id: "svgclean", label: t("mSvgClean"), when: "mfSvg", run: cleanSvgTab },
    { id: "browser", label: t("mOpenBrowser"), when: "mfBrowse", run: runOpenInBrowser },
    { id: "showhtml", label: t("mShowHtml"), when: "mfShowHtml", run: runShowAsHtml },
    { id: "format", label: t("mFormat"), when: "mfFormat", run: formatDocument },
    // The word wrap: the entry says what a click does (a menu of Monaco has no check marks).
    { id: "wrap", label: t(settings.get().wordWrap === "on" ? "cmWrapOff" : "cmWrapOn"), when: "mfAlways", run: toggleWrap },
  ];
}

const quitKeys = isWindows ? "Alt+F4" : "Mod+Q";

// The menus. Asked again every time a menu opens, so that the checks are right.
// Only the keys of the menu are shown here; Ctrl+Z and the like are Monaco's own.
export function buildMenus() {
  const values = settings.get();
  function toggleMinimap() {
    settings.update({ minimap: !values.minimap });
  }
  function toggleScrollbar() {
    settings.update({ scrollbar: !values.scrollbar });
  }
  function toggleWhitespace() {
    settings.update({ renderWhitespace: values.renderWhitespace === "all" ? "none" : "all" });
  }
  function showPluginsPage() {
    help.showPlugins(plugins.all(), plugins.folder(), pluginActions);
  }
  function showKeysPage() {
    help.showKeys(buildMenus());
  }
  async function showAboutPage() {
    help.showAbout(await backend.version());
  }
  return [
    { id: "file", label: t("menuFile"), items: [
      { id: "new", label: t("mNew"), keys: "Mod+N", run: newTab },
      { id: "newWindow", label: t("mNewWindow"), keys: "Mod+Shift+N", run: newWindow },
      { id: "open", label: t("mOpen"), keys: "Mod+O", run: open },
      { id: "openFolder", label: t("mOpenFolder"), run: openFolder },
      { id: "openFolderWindow", label: t("mOpenFolderWindow"), run: openFolderInNewWindow },
      { id: "recentFolders", label: t("mRecentFolders"), run: recentFolders },
      { id: "recentFiles", label: t("mRecentFiles"), run: recentFiles },
      { id: "quick", label: t("mQuick"), keys: "Mod+P", run: quickOpen },
      "-",
      { id: "save", label: t("mSave"), keys: "Mod+S", disabled: !state.active, run: runSave },
      { id: "saveAs", label: t("mSaveAs"), keys: "Mod+Shift+S", disabled: !state.active, run: runSaveAs },
      { id: "saveAll", label: t("mSaveAll"), disabled: dirtyTabs().length === 0, run: saveAll },
      "-",
      { id: "closeFile", label: t("mCloseFile"), keys: "Mod+W", disabled: !state.active, run: runCloseTab },
      { id: "closeFolder", label: t("mCloseFolder"), disabled: !state.folderPath, run: closeFolder },
      { id: "settings", label: t("mSettings"), keys: "Mod+,", run: settings.open },
      // Ctrl+K Ctrl+T opens the list of the look that is shown: the key is on its entry.
      { id: "themeLight", label: t("mThemeLight"), keys: wantsDark(values) ? undefined : "Mod+K Mod+T", run: lightThemes },
      { id: "themeDark", label: t("mThemeDark"), keys: wantsDark(values) ? "Mod+K Mod+T" : undefined, run: darkThemes },
      { id: "newScheme", label: t("mNewScheme"), run: newColorScheme },
      "-",
      { id: "quit", label: t("mQuit"), keys: quitKeys, run: quitAll },
    ] },
    { id: "edit", label: t("menuEdit"), items: [
      { id: "undo", label: t("mUndo"), keys: "Mod+Z", run: edit("undo") },
      { id: "redo", label: t("mRedo"), keys: menu.isMac ? "Mod+Shift+Z" : "Mod+Y", run: edit("redo") },
      "-",
      { id: "cut", label: t("mCut"), keys: "Mod+X", run: edit("editor.action.clipboardCutAction") },
      { id: "copy", label: t("mCopy"), keys: "Mod+C", run: edit("editor.action.clipboardCopyAction") },
      { id: "paste", label: t("mPaste"), keys: "Mod+V", run: edit("editor.action.clipboardPasteAction") },
      { id: "selectAll", label: t("mSelectAll"), keys: "Mod+A", run: edit("editor.action.selectAll") },
      "-",
      { id: "find", label: t("mFind"), keys: "Mod+F", run: edit("actions.find") },
      { id: "replace", label: t("mReplace"), keys: menu.isMac ? "Alt+Mod+F" : "Mod+H", run: edit("editor.action.startFindReplaceAction") },
      "-",
      { id: "comment", label: t("mComment"), run: edit("editor.action.commentLine") },
      { id: "duplicate", label: t("mDuplicate"), keys: "Shift+Alt+Down", run: edit("editor.action.copyLinesDownAction") },
      { id: "moveUp", label: t("mMoveUp"), keys: "Alt+Up", run: edit("editor.action.moveLinesUpAction") },
      { id: "moveDown", label: t("mMoveDown"), keys: "Alt+Down", run: edit("editor.action.moveLinesDownAction") },
      "-",
      { id: "format", label: t("mFormat"), keys: "Shift+Alt+F", disabled: !state.active || kindOf(state.active) !== "editor" || !view.canFormat(state.active.buffer), run: formatDocument },
      { id: "svgclean", label: t("mSvgClean"), disabled: viewKindOf(state.active) !== "svg", run: cleanSvgTab },
    ] },
    { id: "view", label: t("menuView"), items: [
      { id: "side", label: t("mSide"), keys: "Mod+B", checked: !$("side").hidden, run: toggleSide },
      { id: "minimap", label: t("mMinimap"), checked: values.minimap, run: toggleMinimap },
      { id: "wrap", label: t("mWrap"), checked: values.wordWrap === "on", run: toggleWrap },
      { id: "scrollbar", label: t("mScrollbar"), checked: values.scrollbar, run: toggleScrollbar },
      { id: "preview", label: previewKindOfTab() ? switchLabel(state.active) : t("mPreview"), keys: "Mod+Shift+V", disabled: !previewKindOfTab(), run: runTogglePreview },
      { id: "browser", label: t("mOpenBrowser"), disabled: !canBrowse(state.active), run: runOpenInBrowser },
      { id: "showhtml", label: t("mShowHtml"), disabled: !state.active || kindOf(state.active) !== "editor", run: runShowAsHtml },
      { id: "hex", label: t("mHex"), checked: Boolean(state.active) && kindOf(state.active) === "hex", disabled: !state.active || state.active.binary || !state.active.path, run: toggleHex },
      { id: "whitespace", label: t("mWhitespace"), checked: values.renderWhitespace === "all", run: toggleWhitespace },
      "-",
      { id: "zoomIn", label: t("mZoomIn"), keys: "Mod+Plus", run: font(values.fontSize + 1) },
      { id: "zoomOut", label: t("mZoomOut"), keys: "Mod+-", run: font(values.fontSize - 1) },
      { id: "zoomReset", label: t("mZoomReset"), keys: "Mod+0", run: font(settings.defaults.fontSize) },
    ] },
    { id: "go", label: t("menuGo"), items: [
      { id: "goFile", label: t("mGoFile"), keys: "Mod+P", run: quickOpen },
      { id: "goLine", label: t("mGoLine"), keys: "Mod+G", run: edit("editor.action.gotoLine") },
      "-",
      { id: "nextTab", label: t("mNextTab"), keys: "Ctrl+Tab", run: goToNextTab },
      { id: "prevTab", label: t("mPrevTab"), keys: "Ctrl+Shift+Tab", run: goToPreviousTab },
    ] },
    { id: "help", label: t("menuHelp"), items: [
      { id: "manual", label: t("mManual"), run: showManual },
      { id: "plugins", label: t("mPlugins"), run: showPluginsPage },
      { id: "keys", label: t("mKeys"), run: showKeysPage },
      { id: "about", label: t("mAbout"), run: showAboutPage },
    ] },
  ];
}
