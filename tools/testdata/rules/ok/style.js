// want:
// Code in the style of the rules: no violation is found here.
import { readFile } from "node:fs/promises";

// Sorts by name.
function byName(first, second) {
  if (first.name < second.name) return -1;
  if (first.name > second.name) return 1;
  return 0;
}

// The entries that are directories.
function directoriesOf(list) {
  const found = [];
  for (const entry of list) {
    if (entry.dir) found.push(entry);
  }
  return found;
}

// The text of the status line.
function statusText(version, count, size) {
  const label = count === 1 ? "file" : "files";
  return `MonacoFrame ${version}: ${count} ${label}, ${size.bytes} bytes`;
}

async function load(path) {
  const text = await readFile(path, "utf8");
  return text.trim();
}

const url = "http://example.org/a//b";
const pattern = /["'`]\/[a-z]+/g;
const half = (url.length + 1) / 2;
const width = pattern?.source;
const second = list[1];
const sortedNames = names.sort(byName);
for (; waiting; ) wait();
for (;;) break;
for (let at = 0; at < 3; at++) use(at);
const object = { class: 1, this: 2, then: 3, var: 4, function: 5 };
use(object.class, object.this, `${object.then}`, `${list[at]}`, `${list[0]}`, `${a?.b}`);
try {
  load(url);
} catch {
  // the file may be gone: nothing to do
}
try {
  load(url);
} catch (error) {
  report(error);
}
