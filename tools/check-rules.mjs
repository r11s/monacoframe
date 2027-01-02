// Checks the JavaScript of the window against the rules of docs/dev/rules/ that Biome does not know.
//
//   node tools/check-rules.mjs                    check frontend/js against the baseline
//   node tools/check-rules.mjs --list             list every violation (advice too), ignore the baseline
//   node tools/check-rules.mjs --write-baseline   write tools/rules-baseline.json (the numbers can only go down)
//   node tools/check-rules.mjs path ...           check these files or folders instead of frontend/js
//
// Advice (F6, F7, T2) is shown but never fails the check.
// Exit code: 0 all is well, 1 a rule is broken (or more often than the baseline allows), 2 the call is wrong.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compare, countByFile, formatBaseline, nextBaseline } from "./rules/baseline.mjs";
import { lineStartsOf, positionOf } from "./rules/lexer.mjs";
import { ADVICE, checkSource, MESSAGES } from "./rules/rules.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const baselineFile = path.join(root, "tools", "rules-baseline.json");
const SKIPPED_FOLDERS = new Set(["node_modules", "vendor", "testdata", ".git"]);

function toSlashes(text) {
  return text.split(path.sep).join("/");
}

// All .js and .mjs files below `place` (a file or a folder).
function collectFiles(place, files) {
  const entries = readdirSync(place, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(place, entry.name);
    if (entry.isDirectory()) {
      if (!SKIPPED_FOLDERS.has(entry.name)) collectFiles(full, files);
    } else if (entry.name.endsWith(".js") || entry.name.endsWith(".mjs")) {
      files.push(full);
    }
  }
}

// The files to check: the .js and .mjs files of the places (a file, or a folder with everything below it), sorted.
function filesOf(places) {
  const files = [];
  for (const place of places) {
    const full = path.resolve(root, place);
    if (full.endsWith(".js") || full.endsWith(".mjs")) files.push(full);
    else collectFiles(full, files);
  }
  files.sort();
  return files;
}

// Every violation of the files: { file, rule, message, line, column }.
function violationsOf(files) {
  const all = [];
  for (const full of files) {
    const source = readFileSync(full, "utf8");
    const starts = lineStartsOf(source);
    const file = toSlashes(path.relative(root, full));
    for (const found of checkSource(source)) {
      const { line, column } = positionOf(starts, found.offset);
      all.push({ file, rule: found.rule, message: found.message, line, column });
    }
  }
  return all;
}

// The violations of the rules that must hold, and those of the rules that are advice (ADVICE in rules.mjs).
function splitByLevel(violations) {
  const must = [];
  const advice = [];
  for (const violation of violations) {
    if (ADVICE.has(violation.rule)) advice.push(violation);
    else must.push(violation);
  }
  return { must, advice };
}

// The baseline, or null when there is none yet (then every file allows no violation).
function readBaseline() {
  if (!existsSync(baselineFile)) return null;
  return JSON.parse(readFileSync(baselineFile, "utf8"));
}

function printViolation(violation) {
  const level = ADVICE.has(violation.rule) ? "(advice) " : "";
  console.log(`${violation.file}:${violation.line}:${violation.column}  ${violation.rule}  ${level}${violation.message}`);
}

function totalsOf(violations) {
  const totals = {};
  for (const violation of violations) totals[violation.rule] = (totals[violation.rule] || 0) + 1;
  return totals;
}

function printTotals(violations) {
  const totals = totalsOf(violations);
  for (const rule of Object.keys(MESSAGES)) {
    const level = ADVICE.has(rule) ? " (advice)" : "";
    if (totals[rule]) console.log(`  ${rule}: ${totals[rule]}${level}`);
  }
}

// The whole run: reads the options, checks the files and prints what the options ask for. Gives the exit code.
function main() {
  const flags = [];
  const places = [];
  for (const arg of process.argv.slice(2)) {
    if (!arg.startsWith("--")) places.push(arg);
    else if (arg === "--list" || arg === "--write-baseline") flags.push(arg);
    else {
      console.error(`unknown option ${arg}`);
      return 2;
    }
  }
  const files = filesOf(places.length > 0 ? places : ["frontend/js"]);
  const everything = violationsOf(files);
  const { must, advice } = splitByLevel(everything);

  if (flags.includes("--list")) {
    for (const violation of everything) printViolation(violation);
    console.log(`${everything.length} violations in ${files.length} files`);
    printTotals(everything);
    return must.length > 0 ? 1 : 0;
  }

  const counts = countByFile(must);
  if (flags.includes("--write-baseline")) {
    const next = nextBaseline(counts, readBaseline());
    if (next.refused) {
      for (const entry of next.refused) console.error(`${entry.file}: ${entry.rule} ${entry.count}, the baseline allows ${entry.allowed}`);
      console.error("baseline not written: a number would go up");
      return 1;
    }
    writeFileSync(baselineFile, formatBaseline(next.baseline));
    const fileCount = Object.keys(counts).length;
    console.log(`baseline written: ${must.length} violations in ${fileCount} files`);
    return 0;
  }

  const { above, below } = compare(counts, readBaseline() || {});
  for (const entry of above) {
    for (const violation of must) {
      if (violation.file === entry.file && violation.rule === entry.rule) printViolation(violation);
    }
    console.log(`${entry.file}: ${entry.rule} ${entry.count}, the baseline allows ${entry.allowed}`);
  }
  console.log(`check-rules: ${must.length} violations in ${files.length} files, ${above.length} above the baseline`);
  printTotals(must);
  if (advice.length > 0) {
    console.log(`${advice.length} advice (they do not stop the check):`);
    for (const violation of advice) printViolation(violation);
  }
  if (below.length > 0 && above.length === 0) {
    console.log(`${below.length} entries are below the baseline: run with --write-baseline to lower it`);
  }
  return above.length > 0 ? 1 : 0;
}

process.exit(main());
