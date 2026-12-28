// backend.js: the only file that knows Wails. All calls to the Go program and
// all events from it go through here (the Go side is controller.go).

import { Call, Events } from "/wails/runtime.js";

const files = "main.FileService.";

// The files named on the command line. The answers of all calls are objects
// { path, name, text, bom, err, detail, cancelled } (see controller.go); this
// one gives a list of them.
export const startFiles = () => Call.ByName(files + "StartFiles");
// Shows the dialog of the system and reads the chosen file.
export const openDialog = () => Call.ByName(files + "OpenDialog");
// The folder named on the command line (for the file tree).
export const startFolder = () => Call.ByName(files + "StartFolder");
// Shows the dialog of the system and gives a folder: { path, name }.
export const openFolderDialog = () => Call.ByName(files + "OpenFolderDialog");
// The items of a folder: { entries: [{ name, path, dir }], err, detail }.
export const listDir = path => Call.ByName(files + "ListDir", path);
// All files below a folder (for Quick Open): { files: ["a.go", "src/b.go"], cut, err, detail }.
// The paths are relative to the folder, with "/" as separator.
export const listFiles = path => Call.ByName(files + "ListFiles", path);
// Reads the file with this path.
export const readFile = path => Call.ByName(files + "ReadFile", path);
// A file of the tables of a project (.monacoframe/<folder>/<name>.<kind>.json): the text, nothing else is remembered.
export const readDaten = path => Call.ByName(files + "ReadDaten", path);
// Writes the text into the file. stamp: the stamp that the last read or write
// gave; if the file has another content now, the answer is the error "changed"
// and nothing is written. "" skips the check.
export const save = (path, text, bom, stamp) => Call.ByName(files + "Save", path, text, bom, stamp);
// Shows the dialog "Save As" and writes the file.
export const saveAs = (name, text, bom) => Call.ByName(files + "SaveAs", name, text, bom);
// The context menu of the file tree. The answers have the path of the new or changed item (path) or
// an error (err: "exists", "badName", "inside", "noTrash" ...).
// Makes an empty file / a folder with this name in a folder.
export const createFile = (dir, name) => Call.ByName(files + "CreateFile", dir, name);
export const createFolder = (dir, name) => Call.ByName(files + "CreateFolder", dir, name);
// Gives a file or folder another name (in its folder).
export const rename = (path, name) => Call.ByName(files + "Rename", path, name);
// Copies / moves a file or folder into a folder.
export const copy = (path, dir) => Call.ByName(files + "Copy", path, dir);
export const move = (path, dir) => Call.ByName(files + "Move", path, dir);
// Puts it into the trash of the system (err "noTrash" if that does not work); deletes it for good.
export const trash = path => Call.ByName(files + "Trash", path);
export const remove = path => Call.ByName(files + "Delete", path);
// Shows it in the file manager of the system.
export const reveal = path => Call.ByName(files + "Reveal", path);
// The user interface is loaded: from now on Go asks before closing the window.
export const ready = () => Call.ByName(files + "Ready");
// The part of the last session that belongs to the user interface, as a JSON
// text ("" if there is none). Asked once at the start.
export const loadSession = () => Call.ByName(files + "LoadSession");
// Keeps that part (a JSON text), together with the place of the window.
export const saveSession = json => Call.ByName(files + "SaveSession", json);
// The settings of the user as a JSON text ("" if there are none yet), and
// keeping them.
export const loadSettings = () => Call.ByName(files + "LoadSettings");
export const saveSettings = json => Call.ByName(files + "SaveSettings", json);
// The folders and files opened last (recent.go): [{ kind: "folder" | "file", path }], the newest first,
// without those that are gone. NoteRecent adds one, ClearRecent empties the list.
export const recent = () => Call.ByName(files + "Recent");
export const noteRecent = (kind, path) => Call.ByName(files + "NoteRecent", kind, path);
export const clearRecent = () => Call.ByName(files + "ClearRecent");
// The color schemes of the user (themes.go): { dir, files: [{ kind, file, path, text, err, detail }], cut, err }.
// CreateTheme makes a new file (kind "vim" or "monaco", file ends in .json); it never replaces one.
export const themeFiles = () => Call.ByName(files + "ThemeFiles");
export const createTheme = (kind, file, text) => Call.ByName(files + "CreateTheme", kind, file, text);
// The plugins (plugins.go): { dir, plugins: [{ id, name, version, description, license, source, dir, schemes (the text),
// err, detail }], cut }.
export const pluginFiles = () => Call.ByName(files + "PluginFiles");
// Install a plugin: the user chooses a folder (kind "folder") or a .zip file (kind "zip"); the answer has the id in
// name, or cancelled, or an error. RemovePlugin deletes a plugin of the user; SetPluginEnabled switches one on or off.
export const installPlugin = kind => Call.ByName(files + "InstallPlugin", kind);
// InstallPluginAt installs the plugin in the folder or .zip at path (after the user said yes to the question about its code).
export const installPluginAt = path => Call.ByName(files + "InstallPluginAt", path);
export const removePlugin = id => Call.ByName(files + "RemovePlugin", id);
export const setPluginEnabled = (id, enabled) => Call.ByName(files + "SetPluginEnabled", id, enabled);
// Packages (paket.go): PaketOpen lets the person choose a .zip or a folder (kind "zip" or "folder") and lists it: path,
// name and in text the listing as JSON { manifest, entries: [{ rel, size }], ignored }; or cancelled, or an error.
// PaketRead reads one file of it (only of a package that PaketOpen opened), PaketClose forgets the package.
// PaketExport lets the person choose the .zip and writes the files of paths (files of the project) into it.
export const paketOpen = kind => Call.ByName(files + "PaketOpen", kind);
export const paketRead = (src, rel) => Call.ByName(files + "PaketRead", src, rel);
export const paketClose = src => Call.ByName(files + "PaketClose", src);
export const paketExport = (title, withData, paths) => Call.ByName(files + "PaketExport", title, withData, paths);
// The version number.
export const version = () => Call.ByName(files + "Version");

// --- Window ---
//
// The name of this window. Go calls every window by a name, and an event for one window carries it
// (all windows get all events). Ask it once at the start, before the events are used.
let key = "";
export const windowKey = async () => (key = await Call.ByName(files + "WindowKey"));
const mine = fn => event => {
  if (!event || event.data == null || event.data === key) fn();
};
// The window wants to close: the user interface decides (unsaved changes).
export const onClosing = fn => Events.On("app:closing", mine(fn));
// "About MonacoFrame" in the menu bar of macOS (appmenu_darwin.go): the user interface shows its own dialog.
export const onAbout = fn => Events.On("app:about", mine(fn));
// Another window saved the settings: { } they are to be read again (loadSettings).
export const onSettingsChanged = fn => Events.On("settings:changed", () => fn());
// Plugins were installed, removed, switched on or off (in any window, this one too): read them again.
export const onPluginsChanged = fn => Events.On("plugins:changed", () => fn());
// How this window is closed: { windows, quitting, later } (see controller.go, windows.go).
export const closeInfo = () => Call.ByName(files + "CloseInfo");
// The window ends, after the user interface has settled unsaved changes. The last window ends the
// program; while the program is quitting the next window is asked. Go does not ask again.
export const closeNow = () => Call.ByName(files + "CloseWindow");
// File > Quit: every window is asked to close, one after the other, this one first.
export const quitAll = () => Call.ByName(files + "QuitAll");
// The user said "Cancel" to the question about closing: a quit that is under way ends.
export const cancelClose = () => Call.ByName(files + "CancelClose");
// More windows. The answers are like those of the dialogs: { path, name, err, detail, cancelled }.
// A new window without a folder; a window with a folder that the user chooses (or that is open in
// another window already: that one comes to the front); the same for a folder of the list of recent ones.
export const newWindow = () => Call.ByName(files + "NewWindow");
export const openFolderInNewWindow = () => Call.ByName(files + "OpenFolderInNewWindow");
export const openFolderWindow = path => Call.ByName(files + "OpenFolderWindow", path);
// The title of the window (the page title alone does not change it).
export const setTitle = text => Call.ByName(files + "SetTitle", text);
// A file that a page refers to (page.go): { path, type, data (Base64), err }. folder: the opened folder.
export const pageResource = (doc, base, ref, folder) => Call.ByName(files + "PageResource", doc, base, ref, folder);
// The web server and the browser (webservice.go).
const web = "main.WebService.";
// Tells the folder of the file tree ("" when there is none): the web server (View > Open in Browser)
// and the check "this folder is open in another window" use it.
export const setFolder = path => Call.ByName(files + "SetFolder", path);
// Shows a file in the browser of the system, at its address on the web server: { err, detail, name, started, root }.
export const openInBrowser = path => Call.ByName(web + "OpenInBrowser", path);
// Shows a page that was made here (for printing) in the browser: source says what it is made of.
export const showPage = (source, name, html) => Call.ByName(web + "ShowPage", source, name, html);
// Shows a web address in the browser of the system.
export const openURL = url => Call.ByName(files + "OpenURL", url);
// A part of a file for the hex view (hex.go): { offset, size, data (Base64), err, detail }.
export const fileSection = (path, offset) => Call.ByName(files + "FileSection", path, offset);
