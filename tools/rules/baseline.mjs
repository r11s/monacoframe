// baseline.mjs: the count of violations that are still allowed while the code is converted, file by file.
// A file that is not in the baseline allows none. The numbers can only go down: the check fails when a file has more
// violations of a rule than the baseline says, and the baseline is never written with a higher number than before.
// When every file is converted, the baseline is empty and the file is deleted.

// { "frontend/js/app/tabs.js": { "F1": 3 } } out of a list of { file, rule }.
export function countByFile(violations) {
  const counts = {};
  for (const violation of violations) {
    if (counts[violation.file] === undefined) counts[violation.file] = {};
    const perRule = counts[violation.file];
    perRule[violation.rule] = (perRule[violation.rule] || 0) + 1;
  }
  return counts;
}

function allowedOf(baseline, file, rule) {
  const perRule = baseline[file];
  if (perRule === undefined) return 0;
  return perRule[rule] || 0;
}

// What is above the baseline and what is below it. Each entry: { file, rule, count, allowed }.
export function compare(counts, baseline) {
  const above = [];
  const below = [];
  const files = new Set([...Object.keys(counts), ...Object.keys(baseline)]);
  for (const file of files) {
    const rules = new Set([...Object.keys(counts[file] || {}), ...Object.keys(baseline[file] || {})]);
    for (const rule of rules) {
      const count = (counts[file] || {})[rule] || 0;
      const allowed = allowedOf(baseline, file, rule);
      if (count > allowed) above.push({ file, rule, count, allowed });
      if (count < allowed) below.push({ file, rule, count, allowed });
    }
  }
  return { above, below };
}

// The baseline to write: the counts of now, but only if no number goes up (the first one, with baseline null, is
// always written). Gives { baseline } or { refused }.
export function nextBaseline(counts, baseline) {
  if (baseline === null) return { baseline: counts };
  const { above } = compare(counts, baseline);
  if (above.length > 0) return { refused: above };
  return { baseline: counts };
}

function byFile(first, second) {
  if (first.file < second.file) return -1;
  if (first.file > second.file) return 1;
  return 0;
}

// The text of the file: the files and the rules in a fixed order, so that the diff of a change is small.
export function formatBaseline(counts) {
  const sorted = {};
  const entries = [];
  for (const file of Object.keys(counts)) entries.push({ file });
  entries.sort(byFile);
  for (const entry of entries) {
    const rules = {};
    for (const rule of Object.keys(counts[entry.file]).sort()) rules[rule] = counts[entry.file][rule];
    sorted[entry.file] = rules;
  }
  const json = JSON.stringify(sorted, null, 2);
  return `${json}\n`;
}
