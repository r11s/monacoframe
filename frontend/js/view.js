// view.js: the editor itself (Monaco) and nothing else. app.js tells it what to
// show and listens to what happens in it. Wails is not known here.
//
// A buffer is one open text: its Monaco model, where the cursor and the scroll
// position were when it was left, and the version that is on the disk.

import monaco from "../vendor/monaco/monaco.js";

// Monaco runs its heavy work (finding lines, folding ...) in a worker. It is
// one file, built by tools/build-monaco.mjs, and loaded from the program.
self.MonacoEnvironment = {
  getWorker: () => new Worker(new URL("../vendor/monaco/editor.worker.js", import.meta.url)),
};

let editor = null;
let current = null; // the buffer that is shown

const themeQuery = matchMedia("(prefers-color-scheme: dark)");
const themeName = () => (themeQuery.matches ? "vs-dark" : "vs");

// start puts the editor into the element. listeners: { change, cursor }.
export function start(element, listeners) {
  editor = monaco.editor.create(element, {
    model: null,
    theme: themeName(),
    automaticLayout: true,   // follows the size of the window
    fontSize: 14,
    minimap: { enabled: true },
    scrollBeyondLastLine: false,
    renderWhitespace: "selection",
    bracketPairColorization: { enabled: true },
    guides: { bracketPairs: true },
    stickyScroll: { enabled: false },
    tabSize: 4,
    detectIndentation: true,
    wordWrap: "off",
  });
  themeQuery.addEventListener("change", () => monaco.editor.setTheme(themeName()));
  editor.onDidChangeCursorPosition(() => listeners.cursor(position()));
  editor.onDidChangeModelContent(() => listeners.change());
}

// --- Buffers ---

// createBuffer makes a buffer. The language comes from the file name. The
// buffer is not shown yet (see activate).
export function createBuffer(text, path) {
  const uri = path ? monaco.Uri.file(path) : undefined;
  const model = monaco.editor.createModel(text, undefined, uri);
  return { model, state: null, saved: model.getAlternativeVersionId() };
}

// activate shows the buffer and remembers where the one before was.
export function activate(buffer) {
  if (current && current !== buffer) current.state = editor.saveViewState();
  current = buffer;
  editor.setModel(buffer.model);
  if (buffer.state) editor.restoreViewState(buffer.state);
  editor.focus();
}

// dispose throws a buffer away. Do not do it while it is shown.
export function dispose(buffer) {
  if (current === buffer) current = null;
  buffer.model.dispose();
}

export const text = buffer => buffer.model.getValue();
// Changed since the last time the file was saved or loaded? Undo back to the
// saved state counts as not changed.
export const isDirty = buffer => buffer.model.getAlternativeVersionId() !== buffer.saved;
export const markSaved = buffer => { buffer.saved = buffer.model.getAlternativeVersionId(); };
export const isEmpty = buffer => buffer.model.getValueLength() === 0;
export const focus = () => editor.focus();

// A new name (after "Save As"): the language may change with the extension.
// The text and the undo history stay.
export function rename(buffer, path) {
  const name = path.split(/[\\/]/).pop().toLowerCase();
  const found = monaco.languages.getLanguages().find(l =>
    (l.filenames || []).some(f => f.toLowerCase() === name) ||
    (l.extensions || []).some(e => name.endsWith(e.toLowerCase())));
  monaco.editor.setModelLanguage(buffer.model, found ? found.id : "plaintext");
}

export const language = buffer => buffer.model.getLanguageId();
export const eol = buffer => (buffer.model.getEOL() === "\r\n" ? "CRLF" : "LF");
export function position() {
  const p = editor.getPosition();
  return p ? { line: p.lineNumber, column: p.column } : { line: 1, column: 1 };
}
