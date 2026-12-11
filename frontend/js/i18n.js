// i18n.js: the texts of the user interface, in German and English. The language
// is the one of the system; anything but German is English.
const texts = {
  de: {
    new: "Neu",
    open: "Öffnen",
    save: "Speichern",
    saveAs: "Speichern unter",
    untitled: "Unbenannt",
    closeTab: "Tab schließen",
    folder: "Ordner",
    noFolder: "Kein Ordner geöffnet.",
    openFolder: "Ordner öffnen",
    refresh: "Neu laden",
    emptyFolder: "(leer)",
    line: "Zeile",
    column: "Spalte",
    askSave: "Änderungen an „{0}“ speichern?",
    yes: "Speichern",
    no: "Nicht speichern",
    cancel: "Abbrechen",
    err_system: "Fehler: {0}",
    err_isDir: "„{0}“ ist ein Ordner und keine Datei.",
    err_tooLarge: "Die Datei ist zu groß ({0} Bytes).",
    err_notUtf8: "Die Datei ist nicht in UTF-8 gespeichert. Andere Kodierungen kann MonacoFrame noch nicht.",
    err_binary: "Die Datei ist keine Textdatei.",
    err_readOnly: "Die Datei ist schreibgeschützt.",
  },
  en: {
    new: "New",
    open: "Open",
    save: "Save",
    saveAs: "Save As",
    untitled: "Untitled",
    closeTab: "Close tab",
    folder: "Folder",
    noFolder: "No folder opened.",
    openFolder: "Open Folder",
    refresh: "Reload",
    emptyFolder: "(empty)",
    line: "Line",
    column: "Column",
    askSave: "Save changes to “{0}”?",
    yes: "Save",
    no: "Don't Save",
    cancel: "Cancel",
    err_system: "Error: {0}",
    err_isDir: "“{0}” is a folder, not a file.",
    err_tooLarge: "The file is too large ({0} bytes).",
    err_notUtf8: "The file is not saved in UTF-8. MonacoFrame cannot read other encodings yet.",
    err_binary: "The file is not a text file.",
    err_readOnly: "The file is read-only.",
  },
};

export const language = (navigator.language || "en").toLowerCase().startsWith("de") ? "de" : "en";

// t gives a text; {0}, {1} ... are replaced by the arguments.
export function t(key, ...args) {
  const text = texts[language][key] ?? key;
  return text.replace(/\{(\d+)\}/g, (_, i) => args[Number(i)] ?? "");
}
