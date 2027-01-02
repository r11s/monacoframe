// css.mjs: the syntax of CSS: a scanner for blocks, rules and declarations. It does not know the names of the
// properties; engine.mjs asks the browser for those. Syntax only, never the looks.
//
// scanCss(text) returns { found, decls, rules }:
//   found  problems { offset, code, message } (the codes SC1 ... are listed in docs/dev/rules/checks.md)
//   decls  every declaration { prop, value, offset, inside } (inside: the at-rule around it, or "")
//   rules  every selector and every at-rule head { text, offset }, to be asked from the engine

// Declarations of these at-rules have names that are no properties.
const OWN_NAMES = new Set(["font-face", "property", "counter-style", "page", "font-feature-values", "font-palette-values", "view-transition"]);
// Only rules (no declarations) stand directly in these.
const RULES_ONLY = new Set(["media", "supports", "layer", "container", "document"]);

function note(state, offset, code, message) {
  state.found.push({ offset, code, message });
}

// The text between two places without its comments.
function withoutComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, " ");
}

function leadingSpace(raw) {
  return raw.length - raw.trimStart().length;
}

function shorten(text) {
  const oneLine = text.replace(/\s+/g, " ").trim();
  if (oneLine.length <= 40) return oneLine;
  const start = oneLine.slice(0, 40);
  return `${start}...`;
}

// The end of a declaration at `end` (a ";" or a "}").
function endDeclaration(state, end) {
  const raw = withoutComments(state.text.slice(state.head, end));
  if (raw.trim() === "") return;
  const offset = state.head + leadingSpace(raw);
  const top = state.stack[state.stack.length - 1];
  if (!top) {
    const shown = shorten(raw);
    note(state, offset, "SC3", `text outside of a rule: ${shown}`);
    return;
  }
  if (top.kind === "at" && RULES_ONLY.has(top.name)) {
    const shown = shorten(raw);
    note(state, offset, "SC4", `a declaration directly in @${top.name}: ${shown}`);
    return;
  }
  const match = /^\s*([-\w]+)\s*:\s*([\s\S]*?)\s*$/.exec(raw);
  if (!match) {
    const shown = shorten(raw);
    note(state, offset, "SC5", `not a declaration "name: value": ${shown}`);
    return;
  }
  if (match[2] === "") {
    note(state, offset, "SC6", `${match[1]}: has no value`);
    return;
  }
  const inside = top.kind === "at" ? top.name : "";
  state.decls.push({ prop: match[1], value: match[2], offset, inside });
}

// A "{" opens a block: the text before it is the selector, or the head of an at-rule, and both are kept for the browser to judge.
function startBlock(state, at) {
  const raw = withoutComments(state.text.slice(state.head, at));
  const prelude = raw.trim();
  const offset = state.head + leadingSpace(raw);
  const top = state.stack[state.stack.length - 1];
  if (prelude.startsWith("@")) {
    const name = /^@([-\w]+)/.exec(prelude);
    state.stack.push({ kind: "at", name: name ? name[1] : "", offset: at });
    state.rules.push({ text: prelude, offset });
    return;
  }
  const inKeyframes = top && top.kind === "at" && top.name.endsWith("keyframes");
  if (prelude === "") note(state, at, "SC8", "a rule without a selector");
  else if (!inKeyframes) state.rules.push({ text: prelude, offset });
  state.stack.push({ kind: "rule", name: "", offset: at });
}

function endBlock(state, at) {
  endDeclaration(state, at);
  if (state.stack.length === 0) note(state, at, "SC9", 'a "}" without its "{"');
  else state.stack.pop();
}

// The end of a comment that starts at `at`, or -1 (and a note) when it is not closed.
function skipComment(state, at) {
  const end = state.text.indexOf("*/", at + 2);
  if (end === -1) {
    note(state, at, "SC1", "a comment is not closed");
    return -1;
  }
  return end + 2;
}

// The end of a string that starts at `at`, or -1 (and a note) when it is not closed in its line.
function skipString(state, at) {
  const quote = state.text[at];
  let pos = at + 1;
  for (; pos < state.text.length && state.text[pos] !== quote && state.text[pos] !== "\n"; pos++) {
    if (state.text[pos] === "\\") pos++;
  }
  if (state.text[pos] !== quote) {
    note(state, at, "SC2", "a string is not closed");
    return -1;
  }
  return pos + 1;
}

// One step at `at`; returns the next place, or -1 when the text cannot be read on.
function step(state, at) {
  const char = state.text[at];
  if (char === "/" && state.text[at + 1] === "*") return skipComment(state, at);
  if (char === '"' || char === "'") return skipString(state, at);
  if (char === "(") {
    state.parens.push(at);
    return at + 1;
  }
  if (char === ")") {
    if (state.parens.length === 0) note(state, at, "SC7", 'a ")" without its "("');
    else state.parens.pop();
    return at + 1;
  }
  if (state.parens.length > 0) return at + 1;
  if (char === "{") {
    startBlock(state, at);
    state.head = at + 1;
  } else if (char === "}") {
    endBlock(state, at);
    state.head = at + 1;
  } else if (char === ";") {
    // an at-rule without a block (@import, @charset) ends here, a declaration is checked
    if (!(state.stack.length === 0 && state.text.slice(state.head, at).trim().startsWith("@"))) endDeclaration(state, at);
    state.head = at + 1;
  }
  return at + 1;
}

// Scans a CSS text: the problems of its syntax, every declaration, and every selector and at-rule head (see the top of the file).
export function scanCss(text) {
  const state = { text, head: 0, stack: [], parens: [], found: [], decls: [], rules: [] };
  let at = 0;
  for (; at >= 0 && at < text.length; ) at = step(state, at);
  if (at === -1) return { found: state.found, decls: state.decls, rules: state.rules };
  if (state.stack.length > 0) note(state, state.stack[state.stack.length - 1].offset, "SC10", 'a block is not closed: the "}" is missing');
  if (state.parens.length > 0) note(state, state.parens[0], "SC7", 'a "(" without its ")"');
  const rest = withoutComments(text.slice(state.head));
  if (rest.trim() !== "" && state.stack.length === 0) {
    const shown = shorten(rest);
    note(state, state.head + leadingSpace(rest), "SC3", `text outside of a rule: ${shown}`);
  }
  return { found: state.found, decls: state.decls, rules: state.rules };
}

// The declarations that the engine may judge: no names of an at-rule (@font-face ...), no names with a vendor prefix.
export function askable(decl) {
  if (OWN_NAMES.has(decl.inside)) return false;
  return !(decl.prop.startsWith("-") && !decl.prop.startsWith("--"));
}
