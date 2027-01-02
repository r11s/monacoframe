// view.js: the editor itself (Monaco) and nothing else. the other modules tell it what to
// show and listens to what happens in it. Wails is not known here.
//
// A buffer is one open text: its Monaco model, where the cursor and the scroll
// position were when it was left, and the version that is on the disk.

import monaco from "../../vendor/monaco/monaco.js";
import { formatJson } from "./jsonformat.js";
import * as jsonlanguage from "./jsonlanguage.js";
import * as vimcolor from "./vimcolor.js";
import { stack } from "../settings/fonts.js";

// Monaco runs its heavy work (finding lines, folding ...) in a worker. It is
// one file, built by tools/build-monaco.mjs, and loaded from the program.
function getWorker() {
  return new Worker(new URL("../../vendor/monaco/editor.worker.js", import.meta.url));
}

self.MonacoEnvironment = { getWorker };

jsonlanguage.register(monaco); // before the first text: the language comes from the name of the file

let editor = null;
let current = null; // the buffer that is shown

// How a new text is indented (settings: tabSize, insertSpaces, detectIndentation).
let indentation = { tabSize: 4, insertSpaces: true, detectIndentation: true };

// The options of the editor that the settings decide (see settings.js).
function editorOptions(values) {
  return {
    fontSize: values.fontSize,
    fontFamily: stack(values.fontFamily),
    // Monaco: a value below 8 is a multiple of the font size, not pixels (the setting is in percent).
    lineHeight: values.lineHeight / 100,
    tabSize: values.tabSize,
    insertSpaces: values.insertSpaces,
    detectIndentation: values.detectIndentation,
    wordWrap: values.wordWrap,
    minimap: { enabled: values.minimap },
    // The scroll bar at the right: off, the text is still scrolled by wheel, keys and touch pad.
    // The marks that sit in it (errors, search hits) go with it.
    scrollbar: { vertical: values.scrollbar ? "auto" : "hidden", verticalScrollbarSize: values.scrollbar ? 14 : 0 },
    overviewRulerLanes: values.scrollbar ? 3 : 0,
    hideCursorInOverviewRuler: !values.scrollbar,
    overviewRulerBorder: values.scrollbar,
    renderWhitespace: values.renderWhitespace,
  };
}

// Puts the indentation of the settings into a text. With detection on, the
// settings are only the default for a text that shows no indentation.
function indent(model) {
  if (indentation.detectIndentation) model.detectIndentation(indentation.insertSpaces, indentation.tabSize);
  else model.updateOptions({ tabSize: indentation.tabSize, insertSpaces: indentation.insertSpaces });
}

// start puts the editor into the element. listeners: { change, cursor }.
// settings: see settings.js; dark: use the dark colors.
export function start(element, listeners, settings, dark) {
  indentation = { tabSize: settings.tabSize, insertSpaces: settings.insertSpaces, detectIndentation: settings.detectIndentation };
  editor = monaco.editor.create(element, {
    model: null,
    theme: dark ? "vs-dark" : "vs",
    "semanticHighlighting.enabled": true, // the coloring of a plugin (vimcolor.js)
    automaticLayout: true,   // follows the size of the window
    scrollBeyondLastLine: false,
    bracketPairColorization: { enabled: true },
    guides: { bracketPairs: true },
    stickyScroll: { enabled: false },
    ...editorOptions(settings),
  });
  function onCursor() {
    listeners.cursor(position());
  }
  function onContent() {
    listeners.change();
  }
  editor.onDidChangeCursorPosition(onCursor);
  editor.onDidChangeModelContent(onContent);
}

// The first line that the editor shows, and the number of lines of a buffer (the preview follows the editor).
export function topLine() {
  const ranges = editor.getVisibleRanges();
  return (ranges[0] || { startLineNumber: 1 }).startLineNumber;
}

export function lineCount(buffer) {
  return buffer.model.getLineCount();
}

export function onScroll(listener) {
  return editor.onDidScrollChange(listener);
}

// The editor shows `line` (from 1) at its top: the preview was scrolled.
export function scrollToLine(line) {
  editor.setScrollTop(editor.getTopForLineNumber(Math.max(1, line)));
}
// The cursor goes to the line and the editor gets the focus (a double click in the preview).
export function goToLine(line) {
  editor.setPosition({ lineNumber: line, column: 1 });
  editor.revealLineInCenter(line);
  editor.focus();
}

let menuActions = [];
const conditions = {};
// The entries that menubar.js adds to the context menu of the editor. items: [{ id, label, when, run }]; "when"
// names a condition (setCondition) under which the entry is there. Called again when the language changes.
export function setMenuActions(items) {
  for (const action of menuActions) action.dispose();
  const actions = [];
  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    conditions[item.when] ||= editor.createContextKey(item.when, false);
    actions.push(editor.addAction({
      id: `monacoframe.${item.id}`,
      label: item.label,
      precondition: item.when,
      contextMenuGroupId: "9_monacoframe",
      contextMenuOrder: index,
      run: item.run,
    }));
  }
  menuActions = actions;
}
export function setCondition(name, value) {
  if (!conditions[name]) conditions[name] = editor.createContextKey(name, false);
  conditions[name].set(Boolean(value));
}

// chord(run): Ctrl+K Ctrl+T (Cmd on macOS) in the editor calls run. Monaco keeps Ctrl+K for its own
// two-key commands, so this has to be one of them; outside the editor keys.js listens itself.
export function chord(run) {
  const { KeyMod, KeyCode } = monaco;
  editor.addCommand(KeyMod.chord(KeyMod.CtrlCmd | KeyCode.KeyK, KeyMod.CtrlCmd | KeyCode.KeyT), run);
}

// applySettings puts changed settings into the editor and into all texts.
export function applySettings(settings) {
  indentation = { tabSize: settings.tabSize, insertSpaces: settings.insertSpaces, detectIndentation: settings.detectIndentation };
  editor.updateOptions(editorOptions(settings));
  for (const model of monaco.editor.getModels()) indent(model);
}

// The colors of Vim's groups as rules for the tokens of vimcolor.js.
function semanticRules(scheme) {
  const rules = [];
  for (const [group, value] of Object.entries(scheme.editor.semantic || {})) {
    const [color, flags = ""] = value.split(" ");
    const styles = [];
    if (flags.includes("b")) styles.push("bold");
    if (flags.includes("i")) styles.push("italic");
    if (flags.includes("u")) styles.push("underline");
    rules.push({ token: `vim_${group}`, foreground: color, fontStyle: styles.join(" ") });
  }
  return rules;
}

// The colors of the editor: dark or light, or a color scheme (schemes.js; undefined for
// the standard colors). A scheme is told to Monaco when it is first used.
const defined = new Map(); // theme name -> the scheme that was told (a scheme of the user is read again and again)
let colorScheme = null; // the scheme of Vim that colors now (setColors), null for the standard colors

function escapeChar(char) {
  const code = char.charCodeAt(0).toString(16);
  return `-x${code}-`;
}

// vim: color with the rules of Vim as well (vimcolor.js), for a scheme of Vim.
export function setColors(dark, scheme, vim = true) {
  // a scheme in Monaco's form has no groups of Vim; without the plugin nothing colors by them
  const byVim = Boolean(scheme) && vim && Boolean(scheme.editor.semantic) && vimcolor.available();
  colorScheme = byVim ? scheme : null;
  vimcolor.setScheme(byVim ? scheme : null);
  // Vim does not color brackets by depth, and Monaco's colors would cover the colors of Vim.
  bracketColors = !byVim;
  editor.updateOptions({ bracketPairColorization: { enabled: bracketColors }, guides: { bracketPairs: bracketColors } });
  for (const model of monaco.editor.getModels()) bracketsOf(model);
  if (!scheme) {
    monaco.editor.setTheme(dark ? "vs-dark" : "vs");
    return;
  }
  // Monaco allows letters, digits and "-" in the name of a theme; the id of a scheme of the user has more.
  const safeId = scheme.id.replace(/[^a-z0-9-]/gi, escapeChar);
  const name = `scheme-${safeId}`;
  if (defined.get(name) !== scheme) {
    defined.set(name, scheme);
    monaco.editor.defineTheme(name, {
      base: scheme.editor.base || (scheme.type === "dark" ? "vs-dark" : "vs"),
      inherit: scheme.editor.inherit ?? false,
      rules: [...scheme.editor.rules, ...semanticRules(scheme)],
      colors: scheme.editor.colors,
    });
  }
  monaco.editor.setTheme(name);
}

// --- Colored text for printing ---

// The pieces of a text as they are colored in the editor, for the pages that are printed in the browser
// (export.js): { lines: [[{ text, color, bold, italic, underline }]], colors: { bg, fg, number } }.
// color is a text like "#aabbcc" or "rgb(1, 2, 3)", "" where the color of the text is used.
export async function coloredLines(buffer) {
  const model = buffer.model;
  const style = getComputedStyle(editor.getDomNode());
  const colors = {
    bg: style.getPropertyValue("--vscode-editor-background").trim(),
    fg: style.getPropertyValue("--vscode-editor-foreground").trim(),
    number: style.getPropertyValue("--vscode-editorLineNumber-foreground").trim(),
  };
  const text = model.getValue(1 /* LF */);
  const lines = text.split("\n");
  // The rules of Vim, where they color.
  const groups = colorScheme ? await vimcolor.groupsOf(model) : null;
  if (groups) return { lines: byVim(lines, groups, colorScheme), colors };
  // Otherwise the colors of Monaco: it makes HTML with classes, and the styles of the page tell what they mean.
  if (text.length > 4e6 || model.getLanguageId() === "plaintext") return { lines: plainLines(lines), colors };
  const html = await monaco.editor.colorize(text, model.getLanguageId(), { tabSize: model.getOptions().tabSize });
  // As many lines as the text has (the HTML ends with a line break of its own).
  const made = fromHtml(html);
  for (; made.length < lines.length; ) made.push([]);
  made.length = lines.length;
  return { lines: made, colors };
}

// Every line as one piece without a color.
function plainLines(lines) {
  const made = [];
  for (const line of lines) made.push([{ text: line }]);
  return made;
}

// A list of `count` empty lists.
function emptyLists(count) {
  const lists = [];
  for (let i = 0; i < count; i++) lists.push([]);
  return lists;
}

// The lines cut into pieces by the groups of Vim (list: line, start, length, type for each piece).
function byVim(lines, { list, names }, scheme) {
  const semantic = scheme.editor.semantic;
  function style(group) {
    const [color = "", flags = ""] = (semantic[group] || "").split(" ");
    // The schemes write colors without "#".
    return { color: /^[0-9a-f]{3,8}$/i.test(color) ? `#${color}` : color, bold: flags.includes("b"), italic: flags.includes("i"), underline: flags.includes("u") };
  }
  const pieces = emptyLists(lines.length);
  for (let i = 0; i < list.length; i += 4) {
    if (list[i] < pieces.length) pieces[list[i]].push([list[i + 1], list[i + 2], list[i + 3]]);
  }
  const made = [];
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n];
    const out = [];
    let at = 0;
    for (const [start, length, type] of pieces[n]) {
      if (start < at) continue;
      if (start > at) out.push({ text: line.slice(at, start) });
      out.push({ text: line.slice(start, start + length), ...style(String(names[type]).replace(/^vim_/, "")) });
      at = start + length;
    }
    if (at < line.length) out.push({ text: line.slice(at) });
    made.push(out);
  }
  return made;
}

// What monaco.editor.colorize made: <span class="mtk3">text</span> ... <br/> ... Each piece gets the color
// that the style sheet of the editor gives its class, so the host must look like the editor.
function fromHtml(html) {
  const host = document.createElement("div");
  host.className = "monaco-editor";
  host.style.cssText = "position:absolute;left:-9999px;top:0;visibility:hidden";
  host.innerHTML = html;
  document.body.append(host);
  const lines = [[]];
  for (const node of host.childNodes) {
    if (node.nodeName === "BR") {
      lines.push([]);
      continue;
    }
    const style = node.nodeType === 1 ? getComputedStyle(node) : null;
    lines[lines.length - 1].push({
      text: node.textContent.replace(/\u00a0/g, " "),
      color: style ? style.color : "",
      bold: Boolean(style) && Number(style.fontWeight) >= 600,
      italic: Boolean(style) && style.fontStyle === "italic",
      underline: Boolean(style) && style.textDecorationLine.includes("underline"),
    });
  }
  host.remove();
  return lines;
}

// --- Buffers ---

// createBuffer makes a buffer. The language comes from the file name. The
// buffer is not shown yet (see activate).
// The colors of the brackets by depth: the editor option does not reach the texts that are open
// (the options of a text are its own), so each text is told.
let bracketColors = true;
function bracketsOf(model) {
  model.updateOptions({ bracketColorizationOptions: { enabled: bracketColors, independentColorPoolPerBracketType: false } });
}

export function createBuffer(text, path) {
  const uri = path ? monaco.Uri.file(path) : undefined;
  const model = monaco.editor.createModel(text, undefined, uri);
  bracketsOf(model);
  indent(model);
  return { model, state: null, saved: model.getAlternativeVersionId() };
}

// activate shows the buffer and remembers where the one before was.
export function activate(buffer) {
  // Already shown: nothing to switch. (Restoring the saved state now would put
  // the cursor back to where it was when the tab was left, long ago.)
  if (current === buffer) {
    editor.focus();
    return;
  }
  if (current) current.state = editor.saveViewState();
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

export function text(buffer) {
  return buffer.model.getValue();
}

// Changed since the last time the file was saved or loaded? Undo back to the
// saved state counts as not changed.
export function isDirty(buffer) {
  return buffer.model.getAlternativeVersionId() !== buffer.saved;
}

export function markSaved(buffer) {
  buffer.saved = buffer.model.getAlternativeVersionId();
}

export function isEmpty(buffer) {
  return buffer.model.getValueLength() === 0;
}

export function focus() {
  editor.focus();
}

// run does a command of the editor by its name: "undo", "editor.action.commentLine" ...
// (the menu Edit; the names are those of Monaco).
export function run(command) {
  editor.focus();
  editor.trigger("menu", command, null);
}

// Can the text of this file be formatted (Edit > Format Document)? Today: JSON (jsonformat.js).
export function canFormat(buffer) {
  return Boolean(buffer) && buffer.model.getLanguageId() === "json";
}

// formatDocument formats the text of the file that is shown, as one step that undo takes back, and keeps the cursor
// on its line. The answer is { done: true }, { same: true } (it was formatted already), { unsupported: true } or
// { error, line, column } (the text is no JSON; nothing changes).
export function formatDocument(buffer) {
  if (!canFormat(buffer) || editor.getModel() !== buffer.model) return { unsupported: true };
  const model = buffer.model;
  const options = model.getOptions();
  const result = formatJson(model.getValue(), options.insertSpaces ? " ".repeat(options.tabSize) : "\t");
  if (result.error) return result;
  if (result.text === model.getValue().replace(/\r\n/g, "\n")) return { same: true };
  const cursor = editor.getPosition();
  editor.pushUndoStop();
  editor.executeEdits("format", [{ range: model.getFullModelRange(), text: result.text }]);
  editor.pushUndoStop();
  if (cursor) editor.setPosition(model.validatePosition(cursor));
  return { done: true };
}

// replaceAll puts a new text in place of the whole text of the file that is shown, as one step that undo takes back
// (the cursor stays where it was, as far as the new text reaches).
// options.lf: the file gets LF as its line end (a text with CRLF in it is changed too).
export function replaceAll(buffer, text, options = {}) {
  if (editor.getModel() !== buffer.model) return false;
  const cursor = editor.getPosition();
  editor.pushUndoStop();
  if (options.lf && buffer.model.getEOL() !== "\n") buffer.model.setEOL(monaco.editor.EndOfLineSequence.LF);
  editor.executeEdits("replace", [{ range: buffer.model.getFullModelRange(), text }]);
  editor.pushUndoStop();
  if (cursor) editor.setPosition(buffer.model.validatePosition(cursor));
  return true;
}

// Shift+Alt+F in the editor calls run (Monaco would look for a formatter of its own, which is not there).
export function formatKey(run) {
  const { KeyMod, KeyCode } = monaco;
  editor.addCommand(KeyMod.Shift | KeyMod.Alt | KeyCode.KeyF, run);
}

// A new name (after "Save As", rename, move): the language may change with the extension. "" is no name (the file is gone).
// The text and the undo history stay.
export function rename(buffer, path) {
  vimcolor.setPath(buffer.model, path); // the file type of Vim follows the name (the model keeps its first one)
  if (!path) return;
  const name = path.split(/[\\/]/).pop().toLowerCase();
  const found = languageOfName(name);
  monaco.editor.setModelLanguage(buffer.model, found ? found.id : "plaintext");
}

// The first language that knows the file name (whole or its end), or undefined.
function languageOfName(name) {
  for (const candidate of monaco.languages.getLanguages()) {
    for (const filename of candidate.filenames || []) if (filename.toLowerCase() === name) return candidate;
    for (const extension of candidate.extensions || []) if (name.endsWith(extension.toLowerCase())) return candidate;
  }
  return undefined;
}

export function language(buffer) {
  return buffer.model.getLanguageId();
}

export function eol(buffer) {
  return buffer.model.getEOL() === "\r\n" ? "CRLF" : "LF";
}
// The cursor of a buffer, also of one that is not shown (from where it was left).
export function cursorOf(buffer) {
  const cursor = buffer === current
    ? editor.getPosition()
    : buffer.state?.cursorState?.[0]?.position;
  return cursor ? { line: cursor.lineNumber ?? cursor.line, column: cursor.column } : { line: 1, column: 1 };
}

// Puts the cursor of the shown buffer there and brings it into view.
export function setCursor({ line, column }) {
  const position = { lineNumber: Math.max(1, line | 0), column: Math.max(1, column | 0) };
  editor.setPosition(position);
  editor.revealPositionInCenter(position);
}

export function position() {
  const cursor = editor.getPosition();
  return cursor ? { line: cursor.lineNumber, column: cursor.column } : { line: 1, column: 1 };
}
