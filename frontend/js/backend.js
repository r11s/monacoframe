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
// Writes the text into the file. stamp: the stamp that the last read or write
// gave; if the file has another content now, the answer is the error "changed"
// and nothing is written. "" skips the check.
export const save = (path, text, bom, stamp) => Call.ByName(files + "Save", path, text, bom, stamp);
// Shows the dialog "Save As" and writes the file.
export const saveAs = (name, text, bom) => Call.ByName(files + "SaveAs", name, text, bom);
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
// The version number.
export const version = () => Call.ByName(files + "Version");

// --- Window ---
//
// The window wants to close: the user interface decides (unsaved changes).
export const onClosing = fn => Events.On("app:closing", () => fn());
// "About MonacoFrame" in the menu bar of macOS (appmenu_darwin.go): the user interface shows its own dialog.
export const onAbout = fn => Events.On("app:about", () => fn());
// The program ends (and with it the window). Go does not ask again.
export const closeNow = () => Call.ByName(files + "Quit");
// The title of the window (the page title alone does not change it).
export const setTitle = text => Call.ByName(files + "SetTitle", text);
