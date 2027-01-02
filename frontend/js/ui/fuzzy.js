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
function walk(wanted, lower, from, nameStart) {
  const indexes = [];
  let score = 0;
  let pos = from;
  let last = -2;
  for (let k = 0; k < wanted.length; k++) {
    if (k > 0) {
      // The next place for wanted[k]: right behind the last one, else a word start,
      // else the first place where it is at all.
      let found = -1;
      if (lower[last + 1] === wanted[k]) found = last + 1;
      else {
        let any = -1;
        for (let i = last + 1; i < lower.length; i++) {
          if (lower[i] !== wanted[k]) continue;
          if (any < 0) any = i;
          if (isStart(lower, i)) { found = i; break; }
        }
        if (found < 0) found = any;
      }
      if (found < 0) return null;
      pos = found;
    }
    score += 1;
    if (pos === last + 1 && k > 0) score += 5;       // behind the last letter
    if (isStart(lower, pos)) score += 6;                 // start of a word
    if (pos >= nameStart) score += 4;                // in the name of the file
    indexes.push(pos);
    last = pos;
  }
  return { score, indexes };
}

// match(query, path) gives { score, indexes } (indexes: the matching letters of
// the path) or null if the path does not match. An empty query matches all.
export function match(query, path) {
  const wanted = query.toLowerCase().replace(/\s+/g, "");
  if (!wanted) return { score: 0, indexes: [] };
  const lower = path.toLowerCase();
  const nameStart = lower.lastIndexOf("/") + 1;

  let best = null;
  for (let from = lower.indexOf(wanted[0]); from >= 0; from = lower.indexOf(wanted[0], from + 1)) {
    // Only the first place and the word starts are worth a try.
    if (best && !isStart(lower, from)) continue;
    const result = walk(wanted, lower, from, nameStart);
    if (result && (!best || result.score > best.score)) best = result;
  }
  if (!best) return null;

  const name = lower.slice(nameStart);
  if (name === wanted) best.score += 40;                  // exactly the name
  else if (name.startsWith(wanted)) best.score += 20;     // the name begins with it
  else if (name.includes(wanted)) best.score += 10;       // the name contains it
  best.score -= lower.length * 0.02;                     // shorter paths first
  return best;
}

// The better score first; equal scores keep the order of the list.
function byScoreThenOrder(first, second) {
  return second.score - first.score || first.order - second.order;
}

// search(query, paths, limit) gives the best `limit` paths as
// [{ path, indexes }], best first; equal scores keep the order of the list.
export function search(query, paths, limit) {
  const found = [];
  for (let i = 0; i < paths.length; i++) {
    const result = match(query, paths[i]);
    if (result) found.push({ path: paths[i], indexes: result.indexes, score: result.score, order: i });
  }
  found.sort(byScoreThenOrder);
  const best = [];
  for (const item of found.slice(0, limit)) best.push({ path: item.path, indexes: item.indexes });
  return best;
}
