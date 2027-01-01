// fonts.js: the font of the editor (setting fontFamily), the same way as in VimFrame: a list of well
// known fonts, "the font of the system" and an own name. Pure, no DOM. The CSS list always ends with the
// default fonts, so a font that is not installed does not give a proportional one.

// The fonts without a setting, also the end of every list. The same as the hex view had before.
export const defaultStack = 'Consolas, Menlo, Monaco, "DejaVu Sans Mono", "Droid Sans Mono", "Courier New", monospace';

// The fonts of the list on the settings page. "" is the default; "monospace" stands for the font of the
// system and is labeled there.
export const fontNames = ["Cascadia Code", "Consolas", "JetBrains Mono", "Fira Code", "Source Code Pro",
  "DejaVu Sans Mono", "Menlo", "Courier New"];

// Letters, digits, space and a few signs: no quotes, no backslash, nothing that could end the font name
// in a style sheet or a page.
const namePattern = /^[\p{L}\p{N} ._+-]{1,60}$/u;

// validFont tells if a font name may be used.
export function validFont(name) {
  return name === "monospace" || (typeof name === "string" && namePattern.test(name));
}

// stack: the value of the setting as the CSS list for font-family.
export function stack(name) {
  if (!name || typeof name !== "string" || !validFont(name)) return defaultStack;
  if (name === "monospace") return "monospace";
  return `"${name}", ${defaultStack}`;
}
