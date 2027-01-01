// contrast.js: readable text on the colors of a color scheme. Pure functions, no page, so they can
// be tested with node (tools/test-logic.mjs). The numbers are the contrast ratio of WCAG: 4.5 and more
// is easy to read, 1 is no difference at all.
//
// The colors of the schemes come from Vim and are not made for our window: a chosen line in white
// letters on a white accent, or an error message that is hardly seen. appearance.js asks derive() for the
// colors that are safe and sets them as variables of style.css (--accent-fg, --error-text, --dim).

export const GOOD = 4.5;

// "#rrggbb" or "#rgb" -> [r, g, b], else null.
export function parse(color) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(color).trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) {
    const doubled = [];
    for (const c of m[1]) doubled.push(c + c);
    h = doubled.join("");
  }
  const numbers = [];
  for (const start of [0, 2, 4]) numbers.push(parseInt(h.slice(start, start + 2), 16));
  return numbers;
}

function channel(v) {
  const unit = v / 255;
  if (unit <= 0.03928) return unit / 12.92;
  return ((unit + 0.055) / 1.055) ** 2.4;
}

function luminance([r, g, b]) {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

// The contrast ratio of two colors ([r, g, b]), 1 to 21.
export function ratio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// `fg` with the opacity `alpha` over `bg`, as the page draws it.
function mix(fg, bg, alpha) {
  const out = [];
  for (let i = 0; i < fg.length; i++) out.push(alpha * fg[i] + (1 - alpha) * bg[i]);
  return out;
}

// The first of the colors (hex texts) that is easy to read on `bg`; if none is, the best one.
export function textOn(bg, candidates) {
  const back = parse(bg);
  const usable = [];
  for (const c of candidates) if (parse(c)) usable.push(c);
  if (!back || usable.length === 0) return candidates[0];
  for (const c of usable) if (ratio(parse(c), back) >= GOOD) return c;
  let best = usable[0];
  for (const c of usable) if (ratio(parse(c), back) > ratio(parse(best), back)) best = c;
  return best;
}

// The lowest opacity (0 to 1, two decimals) at which `fg` stays easy to read on all of `surfaces`.
// Dimmed texts (hints, paths ...) use at least this.
export function dimFloor(fg, surfaces) {
  const text = parse(fg);
  const backs = [];
  for (const surface of surfaces) {
    const back = parse(surface);
    if (back) backs.push(back);
  }
  if (!text || backs.length === 0) return 0;
  function fine(alpha) {
    for (const back of backs) if (ratio(mix(text, back, alpha), back) < GOOD) return false;
    return true;
  }
  if (!fine(1)) return 1;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 20; i++) {
    const middle = (low + high) / 2;
    if (fine(middle)) high = middle; else low = middle;
  }
  return Math.ceil(high * 100) / 100;
}

// The colors to add to a scheme: colors = { bg, fg, bar, accent, errorBg, errorFg } (hex texts).
//   accentFg   the letters of a chosen line (on the accent color)
//   errorText  the letters of an error message (on the error background)
//   dim        the lowest opacity of a dimmed text
//   hexLo, hexHi  the colors of the marked bytes of the hex view
// Anything that is not a color (a scheme with another notation) gives {} and the page keeps its own.
export function derive(colors) {
  const all = ["bg", "fg", "bar", "accent", "errorBg", "errorFg"];
  for (const key of all) if (!parse(colors[key])) return {};
  return {
    accentFg: textOn(colors.accent, ["#ffffff", colors.bg, colors.fg, "#000000"]),
    errorText: textOn(colors.errorBg, [colors.errorFg, colors.fg, "#ffffff", "#000000"]),
    dim: dimFloor(colors.fg, [colors.bg, colors.bar]),
    // The marks of the hex view on the background: control characters red, bytes from 80 on orange.
    hexLo: textOn(colors.bg, ["#c40000", "#ff7b7b", "#ff0000", "#ff5555", "#800000", "#ffffff", "#000000"]),
    hexHi: textOn(colors.bg, ["#b85c00", "#ffb454", "#ff9900", "#7a3d00", "#ffffff", "#000000"]),
  };
}
