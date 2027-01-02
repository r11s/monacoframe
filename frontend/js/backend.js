// backend.js: the only file that knows Wails. All calls to the Go program and
// all events from it go through here (the Go side is internal/app and the rest of internal/).

import { Call, Events } from "/wails/runtime.js";

const files = "monacoframe/internal/app.FileService.";

// The files named on the command line. The answers of all calls are objects
// { path, name, text, bom, err, detail, cancelled } (see internal/app/controller.go); this
// one gives a list of them.
export function startFiles() {
  return Call.ByName(`${files}StartFiles`);
}
// Shows the dialog of the system and reads the chosen file.
export function openDialog() {
  return Call.ByName(`${files}OpenDialog`);
}
// The folder named on the command line (for the file tree).
export function startFolder() {
  return Call.ByName(`${files}StartFolder`);
}
// Shows the dialog of the system and gives a folder: { path, name }.
export function openFolderDialog() {
  return Call.ByName(`${files}OpenFolderDialog`);
}
// The items of a folder: { entries: [{ name, path, dir }], err, detail }.
export function listDir(path) {
  return Call.ByName(`${files}ListDir`, path);
}
// All files below a folder (for Quick Open): { files: ["a.go", "src/b.go"], cut, err, detail }.
// The paths are relative to the folder, with "/" as separator.
export function listFiles(path) {
  return Call.ByName(`${files}ListFiles`, path);
}
// Reads the file with this path.
export function readFile(path) {
  return Call.ByName(`${files}ReadFile`, path);
}
// Writes the text into the file. stamp: the stamp that the last read or write
// gave; if the file has another content now, the answer is the error "changed"
// and nothing is written. "" skips the check.
export function save(path, text, bom, stamp) {
  return Call.ByName(`${files}Save`, path, text, bom, stamp);
}
// Shows the dialog "Save As" and writes the file.
export function saveAs(name, text, bom) {
  return Call.ByName(`${files}SaveAs`, name, text, bom);
}
// The context menu of the file tree. The answers have the path of the new or changed item (path) or
// an error (err: "exists", "badName", "inside", "noTrash" ...).
// Makes an empty file / a folder with this name in a folder.
export function createFile(dir, name) {
  return Call.ByName(`${files}CreateFile`, dir, name);
}
export function createFolder(dir, name) {
  return Call.ByName(`${files}CreateFolder`, dir, name);
}
// Gives a file or folder another name (in its folder).
export function rename(path, name) {
  return Call.ByName(`${files}Rename`, path, name);
}
// Copies / moves a file or folder into a folder.
export function copy(path, dir) {
  return Call.ByName(`${files}Copy`, path, dir);
}
export function move(path, dir) {
  return Call.ByName(`${files}Move`, path, dir);
}
// Puts it into the trash of the system (err "noTrash" if that does not work); deletes it for good.
export function trash(path) {
  return Call.ByName(`${files}Trash`, path);
}
export function remove(path) {
  return Call.ByName(`${files}Delete`, path);
}
// Shows it in the file manager of the system.
export function reveal(path) {
  return Call.ByName(`${files}Reveal`, path);
}
// The user interface is loaded: from now on Go asks before closing the window.
export function ready() {
  return Call.ByName(`${files}Ready`);
}
// The part of the last session that belongs to the user interface, as a JSON
// text ("" if there is none). Asked once at the start.
export function loadSession() {
  return Call.ByName(`${files}LoadSession`);
}
// Keeps that part (a JSON text), together with the place of the window.
export function saveSession(json) {
  return Call.ByName(`${files}SaveSession`, json);
}
// The settings of the user as a JSON text ("" if there are none yet), and
// keeping them.
export function loadSettings() {
  return Call.ByName(`${files}LoadSettings`);
}
export function saveSettings(json) {
  return Call.ByName(`${files}SaveSettings`, json);
}
// The folders and files opened last (internal/store/recent.go): [{ kind: "folder" | "file", path }], the newest first,
// without those that are gone. NoteRecent adds one, ClearRecent empties the list.
export function recent() {
  return Call.ByName(`${files}Recent`);
}
export function noteRecent(kind, path) {
  return Call.ByName(`${files}NoteRecent`, kind, path);
}
export function clearRecent() {
  return Call.ByName(`${files}ClearRecent`);
}
// The color schemes of the user (internal/themes): { dir, files: [{ kind, file, path, text, err, detail }], cut, err }.
// CreateTheme makes a new file (kind "vim" or "monaco", file ends in .json); it never replaces one.
export function themeFiles() {
  return Call.ByName(`${files}ThemeFiles`);
}
export function createTheme(kind, file, text) {
  return Call.ByName(`${files}CreateTheme`, kind, file, text);
}
// The plugins (internal/plugins): { dir, plugins: [{ id, name, version, description, license, source, dir, schemes (the text),
// err, detail }], cut }.
export function pluginFiles() {
  return Call.ByName(`${files}PluginFiles`);
}
// Install a plugin: the user chooses a folder (kind "folder") or a .zip file (kind "zip"); the answer has the id in
// name, or cancelled, or an error. RemovePlugin deletes a plugin of the user; SetPluginEnabled switches one on or off.
export function installPlugin(kind) {
  return Call.ByName(`${files}InstallPlugin`, kind);
}
// InstallPluginAt installs the plugin in the folder or .zip at path (after the user said yes to the question about its code).
export function installPluginAt(path) {
  return Call.ByName(`${files}InstallPluginAt`, path);
}
export function removePlugin(id) {
  return Call.ByName(`${files}RemovePlugin`, id);
}
export function setPluginEnabled(id, enabled) {
  return Call.ByName(`${files}SetPluginEnabled`, id, enabled);
}
// The version number.
export function version() {
  return Call.ByName(`${files}Version`);
}

// --- Window ---
//
// The name of this window. Go calls every window by a name, and an event for one window carries it
// (all windows get all events). Ask it once at the start, before the events are used.
let key = "";
export async function windowKey() {
  key = await Call.ByName(`${files}WindowKey`);
  return key;
}

// What the window does for an event for its own window (all windows get all events, the name tells whose it is).
function mine(handler) {
  function onEvent(event) {
    if (!event || event.data === null || event.data === undefined || event.data === key) handler();
  }
  return onEvent;
}

// What the window does for an event for all windows: the event itself is not needed.
function always(handler) {
  function onEvent() {
    handler();
  }
  return onEvent;
}
// The window wants to close: the user interface decides (unsaved changes).
export function onClosing(handler) {
  return Events.On("app:closing", mine(handler));
}
// "About MonacoFrame" in the menu bar of macOS (internal/app/appmenu_darwin.go): the user interface shows its own dialog.
export function onAbout(handler) {
  return Events.On("app:about", mine(handler));
}
// Another window saved the settings: { } they are to be read again (loadSettings).
export function onSettingsChanged(handler) {
  return Events.On("settings:changed", always(handler));
}
// Plugins were installed, removed, switched on or off (in any window, this one too): read them again.
export function onPluginsChanged(handler) {
  return Events.On("plugins:changed", always(handler));
}
// How this window is closed: { windows, quitting, later } (see internal/app/controller.go, internal/app/windows.go).
export function closeInfo() {
  return Call.ByName(`${files}CloseInfo`);
}
// The window ends, after the user interface has settled unsaved changes. The last window ends the
// program; while the program is quitting the next window is asked. Go does not ask again.
export function closeNow() {
  return Call.ByName(`${files}CloseWindow`);
}
// File > Quit: every window is asked to close, one after the other, this one first.
export function quitAll() {
  return Call.ByName(`${files}QuitAll`);
}
// The user said "Cancel" to the question about closing: a quit that is under way ends.
export function cancelClose() {
  return Call.ByName(`${files}CancelClose`);
}
// More windows. The answers are like those of the dialogs: { path, name, err, detail, cancelled }.
// A new window without a folder; a window with a folder that the user chooses (or that is open in
// another window already: that one comes to the front); the same for a folder of the list of recent ones.
export function newWindow() {
  return Call.ByName(`${files}NewWindow`);
}
export function openFolderInNewWindow() {
  return Call.ByName(`${files}OpenFolderInNewWindow`);
}
export function openFolderWindow(path) {
  return Call.ByName(`${files}OpenFolderWindow`, path);
}
// The title of the window (the page title alone does not change it).
export function setTitle(text) {
  return Call.ByName(`${files}SetTitle`, text);
}
// A file that a page refers to (internal/app/page.go): { path, type, data (Base64), err }. folder: the opened folder.
export function pageResource(doc, base, ref, folder) {
  return Call.ByName(`${files}PageResource`, doc, base, ref, folder);
}
// The web server and the browser (internal/app/webservice.go).
const web = "monacoframe/internal/app.WebService.";
// Tells the folder of the file tree ("" when there is none): the web server (View > Open in Browser)
// and the check "this folder is open in another window" use it.
export function setFolder(path) {
  return Call.ByName(`${files}SetFolder`, path);
}
// Shows a file in the browser of the system, at its address on the web server: { err, detail, name, started, root }.
export function openInBrowser(path) {
  return Call.ByName(`${web}OpenInBrowser`, path);
}
// Shows a page that was made here (for printing) in the browser: source says what it is made of.
export function showPage(source, name, html) {
  return Call.ByName(`${web}ShowPage`, source, name, html);
}
// Shows a web address in the browser of the system.
export function openURL(url) {
  return Call.ByName(`${files}OpenURL`, url);
}
// A part of a file for the hex view (internal/app/hex.go): { offset, size, data (Base64), err, detail }.
export function fileSection(path, offset) {
  return Call.ByName(`${files}FileSection`, path, offset);
}
