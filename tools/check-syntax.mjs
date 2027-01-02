// Checks the syntax of the HTML, CSS, Markdown, JSON and SVG files of the project: are the tags, the blocks and the
// quotes right, do the links and anchors lead somewhere, does the JSON parse. It does not judge the looks.
//
//   node tools/check-syntax.mjs                 check the whole project
//   node tools/check-syntax.mjs path ...        check these files or folders instead
//   node tools/check-syntax.mjs --no-engine     do not ask the browser about the names of CSS (faster, less)
//
// CSS names, values and selectors are asked from Chromium (tools/syntax/engine.mjs). Without Playwright and its browser
// the check says so and goes on without that part. There is no baseline: a syntax error is fixed, not counted.
// Exit code: 0 all is well, 1 a problem was found, 2 the call is wrong.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { lineStartsOf, positionOf } from "./rules/lexer.mjs";
import { openEngine } from "./syntax/engine.mjs";
import { askable, scanCss } from "./syntax/css.mjs";
import { checkGeneral, checkJson } from "./syntax/general.mjs";
import { checkHtml } from "./syntax/html.mjs";
import { linkProblem } from "./syntax/links.mjs";
import { checkMarkdown, headingIds } from "./syntax/markdown.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
// Not ours (vendor, node_modules), wrong on purpose (testdata), or the notes of the person (temp, _to_delete, dist: see .gitignore).
const SKIPPED_FOLDERS = new Set(["node_modules", "vendor", "testdata", ".git", "temp", "_to_delete", "dist"]);
const KINDS = new Set([".html", ".css", ".md", ".json", ".svg"]);
// The values that fill the places {{name}} of a template, so that the text is valid. Any other place gets a color.
const CSS_PLACES = { size: "14", scheme: "dark" };

function toSlashes(text) {
  return text.split(path.sep).join("/");
}

// All files of the kinds above below `place` (a file or a folder).
function collectFiles(place, files) {
  for (const entry of readdirSync(place, { withFileTypes: true })) {
    const full = path.join(place, entry.name);
    if (entry.isDirectory()) {
      if (!SKIPPED_FOLDERS.has(entry.name)) collectFiles(full, files);
    } else if (KINDS.has(path.extname(entry.name))) {
      files.push(full);
    }
  }
}

// The files to check: the files of the places (a file, or a folder with everything below it), sorted.
function filesOf(places) {
  const files = [];
  for (const place of places) {
    const full = path.resolve(root, place);
    if (statSync(full).isDirectory()) collectFiles(full, files);
    else files.push(full);
  }
  files.sort();
  return files;
}

function cssPlace(all, name) {
  return CSS_PLACES[name] ?? "#123456";
}

// A template has places {{name}}; they are filled with valid values before the text is checked.
function filled(text, kind) {
  if (kind === ".css") return text.replace(/\{\{(\w+)\}\}/g, cssPlace);
  return text.replace(/\{\{\w+\}\}/g, "x");
}

function idsOfFile(full) {
  if (!existsSync(full) || !statSync(full).isFile()) return null;
  const text = readFileSync(full, "utf8");
  if (full.endsWith(".md")) return headingIds(text);
  if (full.endsWith(".html")) return new Set(checkHtml(filled(text, ".html")).ids.keys());
  return null;
}

function existsFile(full) {
  return existsSync(full);
}

// The problems of the links of one file.
function linkFindings(file, links, ids) {
  const context = { file, ownIds: ids, exists: existsFile, idsOf: idsOfFile };
  const found = [];
  for (const link of links) {
    const problem = linkProblem(link, context);
    if (problem) found.push({ offset: link.offset, code: problem.code, message: problem.message });
  }
  return found;
}

// What the browser does not accept in the CSS of one file.
async function engineFindings(engine, scanned) {
  const decls = [];
  for (const decl of scanned.decls) {
    if (askable(decl)) decls.push(decl);
  }
  const answer = await engine.ask(decls, scanned.rules);
  const found = [];
  for (const index of answer.badDecls) {
    const decl = decls[index];
    const shown = decl.value.slice(0, 40);
    found.push({ offset: decl.offset, code: "SC11", message: `the browser does not know "${decl.prop}: ${shown}"` });
  }
  for (const index of answer.badRules) {
    const rule = scanned.rules[index];
    const shown = rule.text.slice(0, 50);
    found.push({ offset: rule.offset, code: "SC12", message: `the browser does not accept "${shown}"` });
  }
  return found;
}

// The problems { offset, code, message } of one file, whatever its kind.
async function findingsOf(full, engine) {
  const text = readFileSync(full, "utf8");
  const kind = path.extname(full);
  const found = checkGeneral(text);
  if (kind === ".json") {
    for (const item of checkJson(text)) found.push(item);
  } else if (kind === ".css") {
    const scanned = scanCss(filled(text, kind));
    for (const item of scanned.found) found.push(item);
    if (engine) for (const item of await engineFindings(engine, scanned)) found.push(item);
  } else if (kind === ".md") {
    const result = checkMarkdown(text);
    for (const item of result.found) found.push(item);
    for (const item of linkFindings(full, result.links, result.ids)) found.push(item);
  } else {
    const result = checkHtml(filled(text, kind), { xml: kind === ".svg" });
    for (const item of result.found) found.push(item);
    for (const item of linkFindings(full, result.links, new Set(result.ids.keys()))) found.push(item);
  }
  found.sort(byOffset);
  return found;
}

function byOffset(first, second) {
  return first.offset - second.offset;
}

function hasCss(files) {
  for (const file of files) {
    if (file.endsWith(".css")) return true;
  }
  return false;
}

// The whole run: reads the options, checks the files and prints every problem. Gives the exit code.
async function main() {
  const places = [];
  let useEngine = true;
  for (const arg of process.argv.slice(2)) {
    if (arg === "--no-engine") useEngine = false;
    else if (arg.startsWith("--")) {
      console.error(`unknown option ${arg}`);
      return 2;
    } else places.push(arg);
  }
  const files = filesOf(places.length > 0 ? places : ["."]);
  const engine = useEngine && hasCss(files) ? await openEngine() : null;
  let total = 0;
  for (const full of files) {
    const text = readFileSync(full, "utf8");
    const starts = lineStartsOf(text);
    const name = toSlashes(path.relative(root, full));
    for (const item of await findingsOf(full, engine)) {
      const { line, column } = positionOf(starts, item.offset);
      console.log(`${name}:${line}:${column}  ${item.code}  ${item.message}`);
      total++;
    }
  }
  if (engine) await engine.close();
  else if (useEngine && hasCss(files)) console.log("note: the names in the CSS were not checked, there is no browser (npm install, task playwright-install)");
  console.log(`check-syntax: ${total} problems in ${files.length} files`);
  return total > 0 ? 1 : 0;
}

process.exitCode = await main();
