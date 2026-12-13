// fonts.js: the font of the editor (setting fontFamily). The user writes the names of fonts that are
// installed on the computer, like "JetBrains Mono, Cascadia Code"; stack() makes the CSS list out of
// that. Pure, no DOM. The list always ends with the default fonts, so a name that is not installed
// does no harm.

// The fonts without a setting, also the end of every list. The same as the hex view had before.
export const defaultStack = 'Consolas, Menlo, Monaco, "DejaVu Sans Mono", "Droid Sans Mono", "Courier New", monospace';

const maxLength = 200;

// The words of CSS that are no font names and must stay without quotes.
const generic = new Set(["monospace", "serif", "sans-serif", "cursive", "fantasy", "system-ui", "ui-monospace", "ui-sans-serif", "ui-serif"]);

// clean makes the text of the setting safe: only text, no control characters and nothing that
// could end a CSS rule or a page (; { } < > \), one line, at most 200 characters.
export function clean(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f;{}<>\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLength).trim();
}

// stack: the value of the setting as the CSS list for font-family.
export function stack(value) {
  const names = clean(value).split(",")
    .map(name => name.replace(/["'`]/g, "").trim())
    .filter(Boolean)
    .map(name => (generic.has(name.toLowerCase()) ? name.toLowerCase() : `"${name}"`));
  return names.length ? [...names, defaultStack].join(", ") : defaultStack;
}
