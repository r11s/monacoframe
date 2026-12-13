// kolorierer.js: haelt die Farben eines Textes und rechnet nach einer Aenderung nur das Noetige neu.
// Beim ersten Mal wird der ganze Text gefaerbt und der Zustand der Engine am Anfang jeder Zeile
// gemerkt. Danach wird der Text mit dem alten verglichen (gleicher Anfang, gleiches Ende); die Engine
// setzt ein paar Zeilen vor der Aenderung wieder auf und hoert auf, sobald ihr Zustand am Anfang
// einer Zeile gleich dem alten ist. Auch hinter der Aenderung werden lookahead Zeilen neu gerechnet,
// weil Muster mit Blick zurueck (\@<=) den Text der Zeile davor mitlesen (der Zustand zeigt das nicht).
//   const c = makeKolorierer(highlighter, { scheme, background, lookback: 2 });
//   c.update(text)  ->  { from, to, relexed }: die Zeilen from..to-1 (neue Zaehlung) sind neu
//   c.lines         ->  je Zeile die Tokens { start, length, type }
//   c.flat()        ->  alle Tokens wie highlight(): { line, start, length, type } (nur ohne convert)
// Mit { convert(tokens, lineText) } wird jede Zeile einmal umgewandelt, wenn sie neu gefaerbt wird,
// und das Ergebnis statt der Tokens gemerkt (zum Beispiel schon als Zahlen fuer Monaco).
function normalize(src) { return src.replace(/^﻿/, '').replace(/\r\n/g, '\n').replace(/\n+$/, ''); }

function makeKolorierer(engine, { scheme = 'default', background = 'light', lookback = 2, lookahead = 2, convert = null } = {}) {
  let lines = null; // der Text, in Zeilen
  let states = [];  // Zustand am Anfang jeder Zeile
  let perLine = []; // Tokens jeder Zeile (ohne Zeilennummer)

  // Die Tokens der Zeilen first .. first+count-1; texts: alle Zeilen des Textes
  const group = (tokens, first, count, texts) => {
    const out = Array.from({ length: count }, () => []);
    for (const t of tokens) out[t.line - first].push(convert ? t : { start: t.start, length: t.length, type: t.type });
    return convert ? out.map((list, i) => convert(list, texts[first + i])) : out;
  };
  const opts = { scheme, background };

  const self = {
    get lines() { return perLine; },
    flat() {
      const out = [];
      perLine.forEach((list, line) => { for (const t of list) out.push({ line, start: t.start, length: t.length, type: t.type }); });
      return out;
    },
    update(src) {
      const text = normalize(src);
      const next = text.split('\n');
      if (!lines) {
        states = [];
        const tokens = engine.highlight(text, { ...opts, record: states });
        perLine = group(tokens, 0, next.length, next);
        lines = next;
        return { from: 0, to: next.length, relexed: next.length };
      }
      let p = 0;
      const max = Math.min(lines.length, next.length);
      while (p < max && lines[p] === next[p]) p++;
      if (p === lines.length && p === next.length) return { from: 0, to: 0, relexed: 0 };
      let q = 0;
      while (q < max - p && lines[lines.length - 1 - q] === next[next.length - 1 - q]) q++;
      const a = lines.length - p - q;
      const b = next.length - p - q;
      const delta = b - a;
      const s0 = Math.min(Math.max(0, p - lookback), lines.length - 1, next.length - 1);
      const old = states;
      const until = (line, snap) => line >= p + b + lookahead && old[line - delta] !== undefined && old[line - delta].key === snap.key;
      const rec = [];
      const tokens = engine.highlight(text, { ...opts, from: { line: s0, state: old[s0] }, record: rec, until });
      const stop = tokens.stoppedAt ?? next.length;
      perLine = perLine.slice(0, s0).concat(group(tokens, s0, stop - s0, next), perLine.slice(stop - delta));
      states = old.slice(0, s0 + 1).concat(rec.slice(s0 + 1, stop), old.slice(stop - delta));
      lines = next;
      return { from: s0, to: stop, relexed: stop - s0 };
    },
  };
  return self;
}

module.exports = { makeKolorierer, normalize };
