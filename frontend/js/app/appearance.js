// appearance.js: light or dark, the color scheme and the colors that are derived from it.

import * as colors from "../settings/schemes.js";
import { derive } from "../ui/contrast.js";
import { stack as fontStack } from "../settings/fonts.js";
import * as view from "../editor/view.js";
import { previewSoon } from "./previewglue.js";

export const darkQuery = matchMedia("(prefers-color-scheme: dark)");

// Dark colors? The setting, or the system if the setting says so.
export function wantsDark(values) {
  return values.theme === "dark" || (values.theme === "system" && darkQuery.matches);
}

// The variables of style.css that a color scheme sets (schemes.js: ui).
const colorVariables = { bg: "--bg", fg: "--fg", bar: "--bar", line: "--line", accent: "--accent", errorBg: "--error-bg", errorFg: "--error-fg" };

// Light or dark, and the color scheme of that look. The standard scheme is the colors of style.css.
export function applyAppearance(values) {
  const dark = wantsDark(values);
  const scheme = colors.schemeById(dark ? values.schemeDark : values.schemeLight);
  const root = document.documentElement;
  root.dataset.theme = dark ? "dark" : "light";
  root.style.setProperty("--editor-font-size", `${values.fontSize}px`); // the hex view has the size and the font of the editor
  root.style.setProperty("--editor-font-family", fontStack(values.fontFamily));
  root.style.setProperty("--editor-line-height", String(values.lineHeight / 100));
  for (const [key, variable] of Object.entries(colorVariables)) {
    if (scheme) root.style.setProperty(variable, scheme.ui[key]);
    else root.style.removeProperty(variable);
  }
  // The letters that are readable on these colors (contrast.js): a scheme of Vim does not care for our window.
  const computed = getComputedStyle(root);
  function read(name) {
    return computed.getPropertyValue(name).trim();
  }
  const safe = derive({ bg: read("--bg"), fg: read("--fg"), bar: read("--bar"), accent: read("--accent"),
    errorBg: read("--error-bg"), errorFg: read("--error-fg") });
  for (const [key, variable] of Object.entries({ accentFg: "--accent-fg", errorText: "--error-text", dim: "--dim", hexLo: "--hex-lo", hexHi: "--hex-hi" })) {
    if (key in safe) root.style.setProperty(variable, String(safe[key]));
    else root.style.removeProperty(variable);
  }
  view.setColors(dark, scheme, values.vimColoring);
  previewSoon();
}
