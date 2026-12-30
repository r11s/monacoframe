// tablabels.js: what a tab shows when two open files have the same name (main.go in two folders):
// a short hint where each one is, like VS Code shows it. Pure, no page (tested with npm test).

const parts = path => path.split(/[\\/]+/).filter(Boolean);

// hints(paths): for every path (or "" for a text without a file) the hint to show beside its name, "" for
// none. Only files whose name appears more than once get one: the last folders of the path, as few as
// it takes to tell them apart ("src", or "app/src" if two files are in a src folder).
export function hints(paths) {
  const result = paths.map(() => "");
  const byName = new Map();
  paths.forEach((path, index) => {
    if (!path) return;
    const names = parts(path);
    if (names.length === 0) return;
    const name = names[names.length - 1];
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push(index);
  });
  for (const indexes of byName.values()) {
    if (indexes.length < 2) continue;
    const parents = indexes.map(index => parts(paths[index]).slice(0, -1));
    const most = Math.max(...parents.map(folders => folders.length));
    let count = 1;
    while (count < most && new Set(parents.map(folders => folders.slice(-count).join("/"))).size < parents.length) count++;
    indexes.forEach((index, n) => { result[index] = parents[n].slice(-count).join("/"); });
  }
  return result;
}
