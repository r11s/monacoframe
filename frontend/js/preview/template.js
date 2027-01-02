// template.js: pages that are made from a file of frontend/templates/. The file is the page with places in it
// ({{name}}); fill() puts the values in. The files are read once, when the window starts (loadTemplates), so that
// the functions that make a page stay plain functions without waiting.
//
// A value goes in as it is: what has to be escaped is escaped by the one who makes the value (HTML and CSS need
// different escapes, so the template cannot know).

// The files of frontend/templates/ (<name>.html). Add a name here when a file is added there.
export const TEMPLATE_NAMES = ["code-page"];

const PLACE = /\{\{(\w+)\}\}/g;
const loaded = new Map();

async function fetchText(address) {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`template ${address}: ${response.status}`);
  return response.text();
}

// Reads all the files. `readText(address)` gives the text of "templates/<name>.html" (the window: fetch; a test: a file).
export async function loadTemplates(readText = fetchText) {
  for (const name of TEMPLATE_NAMES) loaded.set(name, await readText(`templates/${name}.html`));
}

// The text of a template; a program mistake (not loaded) is an error that says so.
export function templateText(name) {
  if (!loaded.has(name)) throw new Error(`template ${name} is not loaded`);
  return loaded.get(name);
}

// fill(template, values) replaces every {{name}} with its value. The template is read once from the front to the end:
// a {{name}} inside a value stays as it is (the text of a file must not be able to fill a place). A place without a
// value, a value without a place and a "{{" that is no place are mistakes of the program: they throw.
export function fill(template, values) {
  const used = new Set();
  function valueFor(whole, name) {
    if (!Object.hasOwn(values, name)) throw new Error(`template: no value for {{${name}}}`);
    used.add(name);
    return String(values[name]);
  }
  if (template.replace(PLACE, "").includes("{{")) throw new Error("template: a {{ that is no place like {{name}}");
  const text = template.replace(PLACE, valueFor);
  for (const name of Object.keys(values)) {
    if (!used.has(name)) throw new Error(`template: no place for the value ${name}`);
  }
  return text;
}
