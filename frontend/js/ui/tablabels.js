// tablabels.js: what a tab shows when two open files have the same name (main.go in two folders):
// a short hint where each one is, like VS Code shows it. Pure, no page (tested with npm test).

// The parts of a path, without the empty ones.
function parts(path) {
  const list = [];
  for (const part of path.split(/[\\/]+/)) {
    if (part) list.push(part);
  }
  return list;
}

// How many different endings of this many folders the paths have.
function distinctEndings(parents, count) {
  const endings = new Set();
  for (const folders of parents) endings.add(folders.slice(-count).join("/"));
  return endings.size;
}

// hints(paths): for every path (or "" for a text without a file) the hint to show beside its name, "" for
// none. Only files whose name appears more than once get one: the last folders of the path, as few as
// it takes to tell them apart ("src", or "app/src" if two files are in a src folder).
export function hints(paths) {
  const result = new Array(paths.length).fill("");
  const byName = new Map();
  for (let index = 0; index < paths.length; index++) {
    const path = paths[index];
    if (!path) continue;
    const names = parts(path);
    if (names.length === 0) continue;
    const name = names[names.length - 1];
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push(index);
  }
  for (const indexes of byName.values()) {
    if (indexes.length < 2) continue;
    const parents = [];
    let most = 0;
    for (const index of indexes) {
      const folders = parts(paths[index]).slice(0, -1);
      parents.push(folders);
      if (folders.length > most) most = folders.length;
    }
    let count = 1;
    for (; count < most && distinctEndings(parents, count) < parents.length; ) count++;
    for (let n = 0; n < indexes.length; n++) result[indexes[n]] = parents[n].slice(-count).join("/");
  }
  return result;
}
