// backend.js: the only file that knows Wails. All calls to the Go program and
// all events from it go through here (the Go side is controller.go).

import { Call, Events, Window } from "/wails/runtime.js";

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
// Reads the file with this path.
export const readFile = path => Call.ByName(files + "ReadFile", path);
// Writes the text into the file.
export const save = (path, text, bom) => Call.ByName(files + "Save", path, text, bom);
// Shows the dialog "Save As" and writes the file.
export const saveAs = (name, text, bom) => Call.ByName(files + "SaveAs", name, text, bom);
// The user interface is loaded: from now on Go asks before closing the window.
export const ready = () => Call.ByName(files + "Ready");
// The version number.
export const version = () => Call.ByName(files + "Version");

// --- Window ---
//
// The window wants to close: the user interface decides (unsaved changes).
export const onClosing = fn => Events.On("app:closing", () => fn());
// Go lets the next close through, and the window closes.
export const closeNow = async () => {
  await Call.ByName(files + "AllowClose");
  Window.Close();
};
// The title of the window (the page title alone does not change it).
export const setTitle = text => Call.ByName(files + "SetTitle", text);
