// Tests of the logic in frontend/js that needs no window:  node tools/test-logic.mjs
// The texts (i18n.js), the settings (settings.js) and the shortcuts (menu.js).
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const js = path.join(root, "frontend", "js");
const { texts, t, setLanguage } = await import(pathToFileURL(path.join(js, "i18n.js")));
const settings = await import(pathToFileURL(path.join(js, "settings.js")));
let checks = 0;
const ok = (value, message) => { assert.ok(value, message); checks++; };
const eq = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++; };

// ---------- Texts ----------

const keys = language => Object.keys(texts[language]).sort();
eq(keys("de"), keys("en"), "German and English have the same keys");

const placeholders = text => [...text.matchAll(/\{(\d+)\}/g)].map(m => m[1]).sort();
for (const key of Object.keys(texts.de)) {
  ok(texts.de[key].trim() !== "" && texts.en[key].trim() !== "", `empty text: ${key}`);
  eq(placeholders(texts.de[key]), placeholders(texts.en[key]), `placeholders differ: ${key}`);
}

// Every text that the code asks for with t("name") exists.
const used = new Set();
for (const file of readdirSync(js).filter(name => name.endsWith(".js"))) {
  const source = readFileSync(path.join(js, file), "utf8");
  for (const m of source.matchAll(/\bt\("([A-Za-z0-9_]+)"\s*[,)]/g)) used.add(m[1]);
}
ok(used.size > 50, "found the texts the code uses");
for (const key of used) ok(key in texts.de, `t("${key}") is used but missing`);

// Texts that the code chooses at run time (the names are not written out as t("name")).
for (const key of ["askTrash", "askTrashFolder", "askDeleteForGood", "trash", "trashWindows", "deleteForGood", "cmRevealWindows", "cmRevealMac", "cmRevealLinux"]) {
  ok(key in texts.de && key in texts.en, `missing: ${key}`);
}

// Texts that are put together: set_<setting>, d_<setting>, opt_<setting>_<option>, cat_<category>.
for (const cat of settings.categories) ok(`cat_${cat}` in texts.de, `missing: cat_${cat}`);
for (const item of settings.schema) {
  ok(settings.categories.includes(item.cat), `${item.key} has no valid category`);
  ok(`set_${item.key}` in texts.de, `missing: set_${item.key}`);
  ok(`d_${item.key}` in texts.de, `missing: d_${item.key}`);
  for (const option of item.label ? [] : item.options ?? []) ok(`opt_${item.key}_${option}` in texts.de, `missing: opt_${item.key}_${option}`);
}

// Texts of the errors that Go reports: err_<code> for every code in model.go (+ "system").
const model = readFileSync(path.join(root, "model.go"), "utf8");
const codes = [...model.matchAll(/^\s*err\w+\s*=\s*"(\w+)"/gm)].map(m => m[1]);
ok(codes.length >= 5, "found the error codes in model.go");
for (const code of [...codes, "system"]) ok(`err_${code}` in texts.de, `missing: err_${code}`);

// Menu labels: each has one letter for Alt, and no two menus share it.
for (const language of ["de", "en"]) {
  setLanguage(language);
  const letters = ["menuFile", "menuEdit", "menuView", "menuGo", "menuHelp"].map(key => {
    const match = t(key).match(/&(.)/);
    ok(match, `${language}: no & in ${key}`);
    return match[1].toLowerCase();
  });
  eq(new Set(letters).size, letters.length, `${language}: Alt letters are not unique: ${letters}`);
}

// t() fills in the arguments and falls back to the key.
setLanguage("en");
eq(t("moreFiles", 3), "… and 3 more");
eq(t("noSuchText"), "noSuchText");
setLanguage("de");
eq(t("moreFiles", 3), "… und 3 weitere");

// ---------- Settings ----------

const { defaults, normalize, load } = settings;
eq(normalize(undefined), defaults);
eq(normalize(null), defaults);
eq(normalize("text"), defaults);
eq(normalize({}), defaults);
eq(load(""), defaults, "no file: defaults");
eq(load("{ damaged"), defaults, "damaged file: defaults");
eq(load("[1,2]"), defaults, "wrong type: defaults");
eq(load('{"fontSize":20}'), { ...defaults, fontSize: 20 }, "partly given");
ok(!("bogus" in normalize({ bogus: 1 })), "unknown settings are dropped");

// Numbers: rounded, kept between the limits, anything else is the default.
const font = settings.schema.find(item => item.key === "fontSize");
const tab = settings.schema.find(item => item.key === "tabSize");
eq(normalize({ fontSize: 1 }).fontSize, font.min);
eq(normalize({ fontSize: 999 }).fontSize, font.max);
eq(normalize({ fontSize: 15.6 }).fontSize, 16);
eq(normalize({ fontSize: "18" }).fontSize, 18, "a number as text");
for (const bad of ["x", "", null, undefined, NaN, Infinity, {}, []]) {
  eq(normalize({ fontSize: bad }).fontSize, defaults.fontSize, `fontSize ${JSON.stringify(bad)}`);
}
eq(normalize({ tabSize: 0 }).tabSize, tab.min);
eq(normalize({ tabSize: 100 }).tabSize, tab.max);

// Choices and switches.
eq(normalize({ theme: "dark" }).theme, "dark");
eq(normalize({ theme: "pink" }).theme, defaults.theme);
eq(normalize({ language: "fr" }).language, defaults.language);
eq(normalize({ wordWrap: "on" }).wordWrap, "on");
eq(normalize({ wordWrap: true }).wordWrap, defaults.wordWrap);
eq(normalize({ minimap: false }).minimap, false);
eq(normalize({ minimap: "false" }).minimap, defaults.minimap, "a switch must be a real boolean");
eq(normalize({ renderWhitespace: "all" }).renderWhitespace, "all");

// What is normalized stays as it is, and every default is allowed.
eq(normalize(normalize({ fontSize: 99, theme: "x" })), normalize({ fontSize: 99, theme: "x" }));
for (const item of settings.schema) {
  if (item.kind === "select") ok(item.options.includes(item.value), `default of ${item.key} is not an option`);
}

// ---------- Color schemes (schemes.js, made by tools/build-schemes.mjs) ----------

const colors = await import(pathToFileURL(path.join(js, "schemes.js")));
const hexColor = /^#[0-9a-f]{6}$/;
ok(colors.schemes.length >= 30, "the color schemes are there");
const seen = new Set();
for (const scheme of colors.schemes) {
  ok(!seen.has(scheme.id) && scheme.id !== colors.standard, `scheme id is used twice: ${scheme.id}`);
  seen.add(scheme.id);
  ok(scheme.type === "light" || scheme.type === "dark", `${scheme.id}: type`);
  for (const key of ["bg", "fg", "bar", "line", "accent", "errorBg", "errorFg"]) {
    ok(hexColor.test(scheme.ui[key]), `${scheme.id}: ui.${key} is no color: ${scheme.ui[key]}`);
  }
  ok(scheme.ui.bg !== scheme.ui.fg && scheme.ui.bar !== scheme.ui.bg, `${scheme.id}: bar and text are told apart`);
  for (const token of ["", "comment", "string", "keyword", "number", "type"]) {
    ok(scheme.editor.rules.some(rule => rule.token === token && /^[0-9a-f]{6}$/.test(rule.foreground || "")), `${scheme.id}: no color for the token "${token}"`);
  }
  ok(hexColor.test(scheme.editor.colors["editor.background"].slice(0, 7)), `${scheme.id}: editor.background`);
}
// The settings offer exactly the schemes of their type, the standard one first and as the default.
for (const [key, type] of [["schemeLight", "light"], ["schemeDark", "dark"]]) {
  const item = settings.schema.find(entry => entry.key === key);
  eq(item.options, colors.ids(type), `${key}: options`);
  eq(item.value, colors.standard, `${key}: default`);
  eq(item.options.slice(1).map(id => colors.find(id).type), item.options.slice(1).map(() => type), `${key}: type`);
  eq(settings.normalize({ [key]: item.options[1] })[key], item.options[1]);
  eq(settings.normalize({ [key]: "nonsense" })[key], colors.standard);
}
ok(colors.nameOf("desert") === "desert" && colors.nameOf(colors.standard) === "MonacoFrame", "names of schemes");

// ---------- Shortcuts of the menu ----------

const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
const withPlatform = async (platform, userAgent, tag) => {
  Object.defineProperty(globalThis, "navigator", { value: { platform, userAgent, language: "de" }, configurable: true });
  return import(pathToFileURL(path.join(js, "menu.js")) + "?" + tag);
};

const pc = await withPlatform("Win32", "Windows", "pc");
ok(!pc.isMac);
setLanguage("de");
eq(pc.shortcut(""), "");
eq(pc.shortcut("Mod+N"), "Strg+N");
eq(pc.shortcut("Mod+Shift+S"), "Strg+Umschalt+S");
eq(pc.shortcut("Mod+Plus"), "Strg++");
eq(pc.shortcut("Mod+-"), "Strg+-");
eq(pc.shortcut("Alt+Up"), "Alt+↑");
eq(pc.shortcut("Ctrl+Shift+Tab"), "Strg+Umschalt+Tab");
eq(pc.shortcut("Alt+F4"), "Alt+F4");
eq(pc.shortcut("Mod+K Mod+T"), "Strg+K Strg+T");
setLanguage("en");
eq(pc.shortcut("Mod+Shift+S"), "Ctrl+Shift+S");
eq(pc.shortcut("Shift+Alt+Down"), "Shift+Alt+↓");

const mac = await withPlatform("MacIntel", "Macintosh; Intel Mac OS X", "mac");
ok(mac.isMac);
eq(mac.shortcut("Mod+N"), "⌘N");
eq(mac.shortcut("Mod+Shift+Z"), "⇧⌘Z");
eq(mac.shortcut("Alt+Mod+F"), "⌥⌘F");
eq(mac.shortcut("Ctrl+Tab"), "⌃Tab");
eq(mac.shortcut("Mod+Plus"), "⌘+");
eq(mac.shortcut("Mod+K Mod+T"), "⌘K ⌘T");

// ---------- Color theme list ----------

const themepick = await import(pathToFileURL(path.join(js, "themepick.js")));
const schemes = await import(pathToFileURL(path.join(js, "schemes.js")));
const lightFirst = themepick.items("light");
const darkFirst = themepick.items("dark");
eq(lightFirst.length, darkFirst.length);
eq(lightFirst.length, schemes.ids("light").length + schemes.ids("dark").length);
ok(lightFirst.slice(0, schemes.ids("light").length).every(item => item.type === "light"), "light themes first");
ok(darkFirst.slice(0, schemes.ids("dark").length).every(item => item.type === "dark"), "dark themes first");
eq(lightFirst[0], { type: "light", id: schemes.standard, name: "MonacoFrame" });
eq(darkFirst[0], { type: "dark", id: schemes.standard, name: "MonacoFrame" });
ok(lightFirst.every(item => schemes.ids(item.type).includes(item.id)), "every theme is a known scheme");
eq(themepick.current({ schemeLight: "morning", schemeDark: "desert" }, false), { type: "light", id: "morning" });
eq(themepick.current({ schemeLight: "morning", schemeDark: "desert" }, true), { type: "dark", id: "desert" });
const light = { type: "light", id: "morning" };
const dark = { type: "dark", id: "desert" };
// The theme of the look that is shown: only its scheme is set.
eq(themepick.patch(dark, { theme: "dark" }, false), { schemeDark: "desert" });
eq(themepick.patch(light, { theme: "light" }, true), { schemeLight: "morning" });
eq(themepick.patch(dark, { theme: "system" }, true), { schemeDark: "desert" });
eq(themepick.patch(light, { theme: "system" }, false), { schemeLight: "morning" });
// The other look: the look changes as well (also from "like the system", else nothing would change).
eq(themepick.patch(light, { theme: "dark" }, false), { schemeLight: "morning", theme: "light" });
eq(themepick.patch(dark, { theme: "light" }, true), { schemeDark: "desert", theme: "dark" });
eq(themepick.patch(light, { theme: "system" }, true), { schemeLight: "morning", theme: "light" });
eq(themepick.patch(dark, { theme: "system" }, false), { schemeDark: "desert", theme: "dark" });

eq(pc.plain("&Datei"), "Datei");
eq(pc.plain("Datei"), "Datei");

if (originalNavigator) Object.defineProperty(globalThis, "navigator", originalNavigator);
console.log(`logic: ok (${checks} checks)`);
