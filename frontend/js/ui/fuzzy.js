// fuzzy.js: the search of Quick Open. Pure functions, no page, so they can be
// tested with node (tools/test-fuzzy.mjs).
//
// A path matches if the letters of the query come in the same order in it
// (case does not matter). The better the match, the higher the score: letters
// right behind each other, letters at the start of a word (after / . _ - or a
// space), letters in the name of the file and not in its folders.

const separators = "/\\._- ";
function isStart(text, i) {
  return i === 0 || separators.includes(text[i - 1]);
}

// Tries one way through the path, beginning with the letter at position
// `from`; the other letters are taken from the next place where they fit best
// (a word start before any other place, nearer before further).
function walk(q, p, from, nameStart) {
  const indexes = [];
  let score = 0;
  let pos = from;
  let last = -2;
  for (let k = 0; k < q.length; k++) {
    if (k > 0) {
      // The next place for q[k]: right behind the last one, else a word start,
      // else the first place where it is at all.
      let found = -1;
      if (p[last + 1] === q[k]) found = last + 1;
      else {
        let any = -1;
        for (let i = last + 1; i < p.length; i++) {
          if (p[i] !== q[k]) continue;
          if (any < 0) any = i;
          if (isStart(p, i)) { found = i; break; }
        }
        if (found < 0) found = any;
      }
      if (found < 0) return null;
      pos = found;
    }
    score += 1;
    if (pos === last + 1 && k > 0) score += 5;       // behind the last letter
    if (isStart(p, pos)) score += 6;                 // start of a word
    if (pos >= nameStart) score += 4;                // in the name of the file
    indexes.push(pos);
    last = pos;
  }
  return { score, indexes };
}

// match(query, path) gives { score, indexes } (indexes: the matching letters of
// the path) or null if the path does not match. An empty query matches all.
export function match(query, path) {
  const q = query.toLowerCase().replace(/\s+/g, "");
  if (!q) return { score: 0, indexes: [] };
  const p = path.toLowerCase();
  const nameStart = p.lastIndexOf("/") + 1;

  let best = null;
  for (let from = p.indexOf(q[0]); from >= 0; from = p.indexOf(q[0], from + 1)) {
    // Only the first place and the word starts are worth a try.
    if (best && !isStart(p, from)) continue;
    const m = walk(q, p, from, nameStart);
    if (m && (!best || m.score > best.score)) best = m;
  }
  if (!best) return null;

  const name = p.slice(nameStart);
  if (name === q) best.score += 40;                  // exactly the name
  else if (name.startsWith(q)) best.score += 20;     // the name begins with it
  else if (name.includes(q)) best.score += 10;       // the name contains it
  best.score -= p.length * 0.02;                     // shorter paths first
  return best;
}

// The better score first; equal scores keep the order of the list.
function byScoreThenOrder(a, b) {
  return b.score - a.score || a.order - b.order;
}

// search(query, paths, limit) gives the best `limit` paths as
// [{ path, indexes }], best first; equal scores keep the order of the list.
export function search(query, paths, limit) {
  const found = [];
  for (let i = 0; i < paths.length; i++) {
    const m = match(query, paths[i]);
    if (m) found.push({ path: paths[i], indexes: m.indexes, score: m.score, order: i });
  }
  found.sort(byScoreThenOrder);
  const best = [];
  for (const item of found.slice(0, limit)) best.push({ path: item.path, indexes: item.indexes });
  return best;
}
