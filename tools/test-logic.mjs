// Tests of the logic in frontend/js that needs no window:  node tools/test-logic.mjs
// The texts (i18n.js), the settings (settings.js) and the shortcuts (menu.js).
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const js = path.join(root, "frontend", "js");
const { texts, t, setLanguage } = await import(pathToFileURL(path.join(js, "i18n.js")));
const settings = await import(pathToFileURL(path.join(js, "settings", "settings.js")));
let checks = 0;
const ok = (value, message) => { assert.ok(value, message); checks++; };
const eq = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++; };

// The style sheets and pages are files (frontend/templates/); the window reads them when it starts, the tests here do the same
// (before that, asking for one is an error).
const tpl = await import(pathToFileURL(path.join(js, "preview", "template.js")));
const templateFolder = path.join(root, "frontend", "templates");
const readTemplate = async address => readFileSync(path.join(root, "frontend", address), "utf8");
assert.throws(() => tpl.templateText("code-page.html"), /not loaded/, "a template that is not loaded says so");
checks++;
await tpl.loadTemplates(readTemplate);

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
const jsFiles = readdirSync(js, { recursive: true }).map(name => name.split(path.sep).join("/")).filter(name => name.endsWith(".js")).sort();
for (const file of jsFiles) {
  const source = readFileSync(path.join(js, file), "utf8");
  for (const m of source.matchAll(/\bt\("([A-Za-z0-9_]+)"\s*[,)]/g)) used.add(m[1]);
}
ok(used.size > 50, "found the texts the code uses");
// The modules: every one imports what it uses from the others (a missing import only shows when that line runs),
// and no module imports from one that imports it back (a module may only use the ones that are lower in app.js).
{
  const files = jsFiles;
  const sources = new Map(files.map(file => [file, readFileSync(path.join(js, file), "utf8")]));
  // The module that an import names, as a path below frontend/js ("app/tabs.js").
  const target = (file, spec) => path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
  const namespaced = new Set([...sources].flatMap(([file, source]) => [...source.matchAll(/^import \* as \w+ from "(\.[^"]+)";/gm)].map(m => target(file, m[1]))));
  const offers = new Map();
  for (const [file, source] of sources) {
    if (namespaced.has(file)) continue; // used as name.function: no import of single names to forget
    for (const m of source.matchAll(/^export (?:async )?(?:function|const|let|class) ([\w$]+)/gm)) offers.set(m[1], [...(offers.get(m[1]) ?? []), file]);
  }
  const bare = source => source
    .replace(/^import [^;]*;$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/[^\n]*/g, "")
    .replace(/"(?:\\.|[^"\\\n])*"/g, '""')
    .replace(/'(?:\\.|[^'\\\n])*'/g, "''")
    .replace(/`(?:\\.|[^`\\])*`/g, m => [...m.matchAll(/\$\{([^}]*)\}/g)].map(x => x[1]).join(" ; "));
  for (const [file, source] of sources) {
    const code = bare(source);
    const imported = new Set([...source.matchAll(/^import \{([^}]*)\}/gm)].flatMap(m => m[1].split(",").map(x => x.trim().split(" as ").pop())));
    for (const [name, where] of offers) {
      if (where.includes(file) || imported.has(name)) continue;
      const pattern = name === "$" ? "(?<![\\w$.])\\$\\(" : `(?<![\\w$.\\\\-])${name}(?![\\w$-])(?!\\s*:(?!:))`;
      const uses = new RegExp(pattern).test(code) || (name !== "$" && new RegExp(`\\.\\.\\.${name}\\b`).test(code));
      // A parameter or a local variable of that name is not the import.
      const local = new RegExp(`(?:\\b(?:const|let|var)\\s+(?:\\{[^}]*)?\\b${name}\\b|\\([^()]*\\b${name}\\b[^()]*\\)\\s*=>|(?<![\\w$.])${name}\\s*=>|\\bfunction\\s*\\w*\\([^)]*\\b${name}\\b)`).test(code);
      const own = new RegExp(`^(?:export )?(?:async )?(?:function|const|let) ${name.replace(/[$]/g, "\\$&")}(?![\\w$])`, "m").test(code);
      const method = new RegExp(`[{,]\\s*(?:async\\s+)?${name.replace(/[$]/g, "\\$&")}\\s*\\([^)]*\\)\\s*\\{`).test(code); // { open() {} }
      ok(!uses || local || own || method, `${file} uses ${name} (from ${where.join(", ")}) without importing it`);
    }
  }
  // No cycles between the modules.
  const edges = new Map([...sources].map(([file, source]) => [file, [...source.matchAll(/^import [^;]*? from "(\.[^"]+)";/gm)].map(m => target(file, m[1])).filter(name => sources.has(name))]));
  // The folders: app/ and start (app.js) use the others; the others never import from app/ or app.js.
  for (const [file, list] of edges) {
    if (file.startsWith("app/") || file === "app.js") continue;
    for (const name of list) ok(!name.startsWith("app/") && name !== "app.js", `${file} imports ${name}: only app/ may use app/`);
  }
  // Only app/ talks to Go (backend.js). The other folders get what they need from app/start.js (init), so that they
  // can be run and tested without Go.
  for (const [file, list] of edges) {
    if (file.startsWith("app/") || file === "app.js" || file === "backend.js") continue;
    ok(!list.includes("backend.js"), `${file} imports backend.js: only app/ may talk to Go`);
  }
  // Every import names a file that is there.
  for (const [file, source] of sources) {
    for (const m of source.matchAll(/^(?:import|export) [^;]*? from "(\.[^"]+)";/gm)) {
      if (m[1].includes("vendor/")) continue;
      ok(sources.has(target(file, m[1])), `${file} imports ${m[1]}, which is not there`);
    }
  }
  const state = new Map(); // 1: on the way, 2: done
  const walk = (file, way) => {
    if (state.get(file) === 2) return;
    ok(state.get(file) !== 1, `cycle between modules: ${[...way.slice(way.indexOf(file)), file].join(" > ")}`);
    if (state.get(file) === 1) return;
    state.set(file, 1);
    for (const next of edges.get(file) ?? []) walk(next, [...way, file]);
    state.set(file, 2);
  };
  for (const file of files) walk(file, []);
  ok(!sources.get("app.js").includes("let "), "app.js only starts the window");
}

for (const key of used) ok(key in texts.de, `t("${key}") is used but missing`);

// Texts that the code chooses at run time (the names are not written out as t("name")).
for (const key of ["askTrash", "askTrashFolder", "askDeleteForGood", "trash", "trashWindows", "deleteForGood", "cmRevealWindows", "cmRevealMac", "cmRevealLinux", "err_badImage", "err_notRegular"]) {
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

// Texts of the errors that Go reports: err_<code> for every code in internal/problem and the plugin errors
// of internal/plugins (+ "system").
const problem = readFileSync(path.join(root, "internal", "problem", "problem.go"), "utf8");
const codes = [...problem.matchAll(/^\s*[A-Z]\w*\s*=\s*"(\w+)"/gm)].map(m => m[1]);
ok(codes.length >= 5, "found the error codes in internal/problem");
for (const file of ["plugins.go", "install.go"]) {
  const source = readFileSync(path.join(root, "internal", "plugins", file), "utf8");
  codes.push(...[...source.matchAll(/^\s*(?:err|Err)\w+\s*=\s*"(\w+)"/gm)].map(m => m[1]));
}
// "pluginCode" is a question to the user (install a plugin with code?), not an error with a text.
for (const code of [...codes.filter(c => c !== "pluginCode"), "system"]) ok(`err_${code}` in texts.de, `missing: err_${code}`);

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
const fonts = await import(pathToFileURL(path.join(js, "settings", "fonts.js")));
// The line height is in percent of the font size.
const lineHeight = settings.schema.find(item => item.key === "lineHeight");
eq([lineHeight.min, lineHeight.max, defaults.lineHeight], [100, 250, 150], "line height: range and default");
eq(normalize({ lineHeight: 10 }).lineHeight, 100, "line height: at least 100");
eq(normalize({ lineHeight: 999 }).lineHeight, 250, "line height: at most 250");
eq(normalize({ lineHeight: "175" }).lineHeight, 175, "line height: a number as text");
eq(normalize({ lineHeight: "wide" }).lineHeight, 150, "line height: no number, the default");

// Which windows come back at the start (internal/app/launch.go reads the same setting from settings.json).
eq(defaults.restoreWindows, "all", "restoreWindows: default is all");
for (const value of ["all", "last", "none"]) eq(normalize({ restoreWindows: value }).restoreWindows, value, "restoreWindows: " + value);
eq(normalize({ restoreWindows: "some" }).restoreWindows, "all", "restoreWindows: unknown value, the default");
eq(normalize({ restoreWindows: 1 }).restoreWindows, "all", "restoreWindows: no text, the default");
eq(defaults.fontFamily, "", "no font set: the default fonts");
eq(normalize({ fontFamily: "  JetBrains Mono " }).fontFamily, "JetBrains Mono", "spaces are trimmed");
eq(normalize({ fontFamily: "monospace" }).fontFamily, "monospace", "the font of the system");
eq(normalize({ fontFamily: "Noto Sans Mono" }).fontFamily, "Noto Sans Mono", "an own name");
eq(normalize({ fontFamily: 5 }).fontFamily, "", "a font is a text");
eq(normalize({ fontFamily: "a;b{c}" }).fontFamily, "", "a name with signs of CSS is not taken");
eq(normalize({ fontFamily: 'a"b' }).fontFamily, "", "no quotes in a name");
eq(normalize({ fontFamily: "x".repeat(61) }).fontFamily, "", "at most 60 characters");
eq(fonts.validFont("Fira Code") && fonts.validFont("Iosevka-Term") && fonts.validFont("Noto Sans Mono 2.0"), true, "valid names");
eq(fonts.validFont("a,b") || fonts.validFont("") || fonts.validFont("a\\b") || fonts.validFont("a</style>"), false, "invalid names");
ok(fonts.fontNames.every(fonts.validFont) && fonts.fontNames.length >= 8, "the names of the list are valid");
eq(fonts.stack(""), fonts.defaultStack, "empty: the default fonts");
eq(fonts.stack("a;b"), fonts.defaultStack, "an invalid name: the default fonts");
eq(fonts.stack("monospace"), "monospace", "the font of the system");
eq(fonts.stack("JetBrains Mono"), '"JetBrains Mono", ' + fonts.defaultStack, "one name, quoted, default fonts as the end");
eq(fonts.stack("7x Mono").startsWith('"7x Mono"'), true, "a name that starts with a digit is quoted");
eq(defaults.scrollbar, true, "the scroll bar is shown as before");
eq(normalize({ scrollbar: false }).scrollbar, false);
eq(normalize({ scrollbar: 0 }).scrollbar, true, "a switch must be a real boolean");
eq(normalize({ renderWhitespace: "all" }).renderWhitespace, "all");

// What is normalized stays as it is, and every default is allowed.
eq(normalize(normalize({ fontSize: 99, theme: "x" })), normalize({ fontSize: 99, theme: "x" }));
for (const item of settings.schema) {
  if (item.kind === "select") ok(item.options.includes(item.value), `default of ${item.key} is not an option`);
}

// ---------- Color schemes (the plugin vim-colors, made by tools/build-schemes.mjs; schemes.js) ----------

const colors = await import(pathToFileURL(path.join(js, "settings", "schemes.js")));
const loader = await import(pathToFileURL(path.join(root, "tools", "load-plugin-schemes.mjs")));
eq(colors.schemes.length, 0, "without plugins there are no schemes but the standard one");
eq(colors.ids("dark"), [colors.standard], "the standard colors are always there");
const vimRead = loader.vimColors();
eq(vimRead.problems, [], "the plugin vim-colors has no problem");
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
// The settings offer exactly the schemes of their type, by name; the standard one is the default.
for (const [key, type] of [["schemeLight", "light"], ["schemeDark", "dark"]]) {
  const item = settings.schema.find(entry => entry.key === key);
  eq(item.options, colors.ids(type), `${key}: options`);
  eq(item.value, colors.standard, `${key}: default`);
  const others = item.options.filter(id => id !== colors.standard);
  eq(others.map(id => colors.schemeById(id).type), others.map(() => type), `${key}: type`);
  ok(item.options.includes(colors.standard), `${key}: the standard colors are offered`);
  eq(settings.normalize({ [key]: others[1] })[key], others[1]);
  eq(settings.normalize({ [key]: "nonsense" })[key], colors.standard);
}
ok(colors.nameOf("desert") === "desert" && colors.nameOf(colors.standard) === "MonacoFrame", "names of schemes");

// ---------- Shortcuts of the menu ----------

const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
const withPlatform = async (platform, userAgent, tag) => {
  Object.defineProperty(globalThis, "navigator", { value: { platform, userAgent, language: "de" }, configurable: true });
  return import(pathToFileURL(path.join(js, "ui", "menu.js")) + "?" + tag);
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

// ---------- Plugins (pluginparse.js) ----------
{
  const pp = await import(pathToFileURL(path.join(js, "settings", "pluginparse.js")));
  const good = () => { const x = JSON.parse(JSON.stringify(colors.schemes[0])); delete x.plugin; return x; };
  const file = list => JSON.stringify({ schemes: list });
  const one = mutate => { const x = good(); x.id = "mine"; mutate(x); return pp.parseScheme(x, colors.standard); };

  // A scheme of the plugin as it is: nothing changes.
  const first = pp.parseScheme(good(), colors.standard);
  eq(first.scheme, good(), "a good scheme stays as it is");
  const parsed = pp.parseSchemes(file([good(), { ...good(), id: "second" }]), colors.standard);
  eq(parsed.schemes.map(x => x.id), [good().id, "second"]);
  eq(parsed.problems, []);

  // What is not right is left out, with the reason; the others stay.
  ok(one(x => { x.id = "Bad Id"; }).error.startsWith("id:"), "id");
  ok(one(x => { x.id = colors.standard; }).error.includes("standard"), "standard id");
  ok(one(x => { x.name = "  "; }).error.includes("name"), "name");
  ok(one(x => { x.type = "grey"; }).error.includes("type"), "type");
  ok(one(x => { delete x.ui; }).error.includes("ui"), "ui");
  ok(one(x => { x.ui.bg = "red"; }).error.includes("ui.bg"), "ui color");
  ok(one(x => { x.ui.fg = "url(x)"; }).error.includes("ui.fg"), "ui color 2");
  ok(one(x => { delete x.editor; }).error.includes("editor"), "editor");
  ok(one(x => { x.editor.colors["editor.selectionBackground"] = "expression(1)"; }).error.includes("editor.selectionBackground"), "editor color");
  ok(one(x => { x.editor.colors["a b"] = "#ffffff"; }).error.includes("editor.colors"), "editor color key");
  ok(one(x => { delete x.editor.colors["editor.background"]; }).error.includes("editor.background"), "needs a background");
  ok(one(x => { x.editor.rules = "x"; }).error.includes("rules"), "rules");
  ok(one(x => { x.editor.rules.push({ token: "a", foreground: "#fff" }); }).error.includes("rrggbb"), "rule color");
  ok(one(x => { x.editor.rules.push({ token: "a", fontStyle: "blink" }); }).error.includes("fontStyle"), "font style");
  ok(one(x => { x.editor.semantic.Comment = "ff0000 x"; }).error.includes("Comment"), "semantic");
  eq(one(x => { x.editor.rules.push({ token: "a", fontStyle: "bold italic" }); }).error, undefined, "font style is fine");
  eq(one(x => { x.editor.rules.push({ token: "a", fontStyle: "" }); }).error, undefined, "no style is fine");
  eq(one(x => { x.editor.semantic = undefined; }).scheme.editor.semantic, {}, "semantic is optional");
  // Nothing else gets through: the scheme is built again, and a name is made harmless.
  const sneaky = one(x => { x.extra = "<img onerror=x>"; x.editor.extra = 1; x.name = "A\u0000B\n" + "x".repeat(100); });
  ok(!("extra" in sneaky.scheme) && !("extra" in sneaky.scheme.editor), "unknown keys are dropped");
  ok(!/[\u0000-\u001f]/.test(sneaky.scheme.name) && sneaky.scheme.name.length <= 60, "name is cleaned and cut");

  const mixed = pp.parseSchemes(file([good(), { ...good(), type: "x" }, good(), "text", null]), colors.standard);
  eq(mixed.schemes.length, 1);
  eq(mixed.problems.length, 4);
  ok(mixed.problems.some(text => text.includes("used twice")), "same id twice");
  eq(pp.parseSchemes(file([good()]), colors.standard, new Set([good().id])).schemes, [], "the id of another plugin is taken");
  ok(pp.parseSchemes("{", colors.standard).problems[0].startsWith("no valid JSON"), "no JSON");
  ok(pp.parseSchemes("[]", colors.standard).problems[0].includes("list"), "no list");
  ok(pp.parseSchemes('{"schemes":{}}', colors.standard).problems[0].includes("list"), "no list 2");
  const many = Array.from({ length: pp.MAX_SCHEMES + 5 }, (_, i) => ({ ...good(), id: "s" + i }));
  const cut = pp.parseSchemes(file(many), colors.standard);
  eq(cut.schemes.length, pp.MAX_SCHEMES, "at most MAX_SCHEMES");
  ok(cut.problems.some(text => text.includes("rest is left out")), "the cut is told");

  // The plugin shipped with the program: its manifest and the file it names.
  const folder = loader.pluginFolder;
  const manifest = JSON.parse(readFileSync(path.join(folder, "plugin.json"), "utf8"));
  eq([manifest.api, manifest.id, manifest.contributes.schemes], [1, "vim-colors", "schemes.json"], "plugin.json of vim-colors");
  ok(/^[a-z0-9][a-z0-9-]{0,39}$/.test(manifest.id) && manifest.name && manifest.version && manifest.license, "manifest is complete");
  eq(colors.schemes.every(x => x.plugin === "vim-colors"), true, "the schemes know their plugin");
  // Without the plugin only the standard colors are left (a removed plugin).
  colors.setPlugin([]);
  eq(colors.ids("light"), [colors.standard]);
  eq(colors.schemeById("blue"), undefined);
  eq(colors.nameOf("blue"), "blue", "an unknown id shows as it is");
  loader.vimColors();
  ok(colors.schemeById("blue"), "loaded again");
}

// ---------- Format Document (jsonformat.js) ----------
{
  const { formatJson } = await import(pathToFileURL(path.join(js, "editor", "jsonformat.js")));
  eq(formatJson('{"a":1,"b":[1,2,{"c":null}],"d":{},"e":[]}\n').text,
    '{\n  "a": 1,\n  "b": [\n    1,\n    2,\n    {\n      "c": null\n    }\n  ],\n  "d": {},\n  "e": []\n}\n');
  eq(formatJson('[1, "x"]', "\t").text, '[\n\t1,\n\t"x"\n]', "tabs");
  eq(formatJson(" \n 5 ").text, "5", "a plain value; no new line at the end if there was none");
  eq(formatJson("{}\r\n").text, "{}\n", "an empty object, a line end");
  // A mistake of the program is thrown, it is not taken for an error of the text.
  let thrown = null;
  try { formatJson("[1]", null); } catch (error) { thrown = error; }
  ok(thrown instanceof TypeError, "a wrong indent is a mistake of the program, not a message about the text");
  eq(formatJson("[1,]"), { error: 'unexpected "]", a value is needed', line: 1, column: 4 }, "an error of the text has the place");
  // Nothing of the content changes.
  const odd = '{"2":1,"1":2,"1":3,"big":12345678901234567890.123e+5,"s":"\\u00e4\\n\\/","n":-0.0}';
  eq(formatJson(odd).text.replace(/\s+(?=(?:[^"]|"(?:[^"\\]|\\.)*")*$)/g, ""), odd, "same keys in the same order, same numbers and strings");
  eq(JSON.parse(formatJson(odd).text), JSON.parse(odd), "same value");
  const again = formatJson(formatJson(odd).text);
  eq(again.text, formatJson(odd).text, "formatting twice changes nothing");
  // What is no JSON is not touched; the place is told.
  const bad = [['{"a":1,}', 1, 8], ['{"a" 1}', 1, 6], ["[1,2", 1, 5], ["// c\n{}", 1, 1], ["{'a':1}", 1, 2], ['{"a":\n"x\ny"}', 2, 1], ["[1]\n x", 2, 2], ["01", 1, 2], ["", 1, 1], ["[1 2]", 1, 4]];
  for (const [text, line, column] of bad) {
    const result = formatJson(text);
    ok(result.error && result.text === undefined, `no JSON: ${JSON.stringify(text)}`);
    eq([result.line, result.column], [line, column], `place of ${JSON.stringify(text)}`);
  }
  ok(formatJson("[".repeat(500)).error.includes("deeply"), "nested too deeply is an error, not a crash");
  ok(formatJson("[".repeat(150) + "]".repeat(150)).text.startsWith("[\n"), "deep, but within the limit");
  // The language of JSON files (jsonlanguage.js).
  const lang = await import(pathToFileURL(path.join(js, "editor", "jsonlanguage.js")));
  ok(lang.extensions.includes(".json") && lang.extensions.every(e => e.startsWith(".")), "extensions");
}

// ---------- The plugins that come with the program ----------
{
  const { contrast } = await import(pathToFileURL(path.join(js, "settings", "schemebuild.js")));
  const all = loader.bundled();
  eq(all.problems, { "vim-colors": [], "netbeans-earth": [] }, "no problem in any bundled plugin");
  const folders = readdirSync(loader.pluginsFolder, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
  eq(folders, ["netbeans-earth", "vim-colors"], "the bundled plugins (a new one needs a place in this test)");
  for (const id of folders) {
    const manifest = JSON.parse(readFileSync(path.join(loader.pluginsFolder, id, "plugin.json"), "utf8"));
    eq([manifest.api, manifest.id], [1, id], `${id}: plugin.json`);
    ok(manifest.name && manifest.version && manifest.license, `${id}: manifest is complete`);
    eq(typeof manifest.contributes.schemes, "string");
  }
  const earth = colors.schemeById("netbeans-earth");
  ok(earth && earth.plugin === "netbeans-earth", "NetBeans Earth is a scheme");
  eq([earth.name, earth.type, earth.vimScheme], ["NetBeans Earth", "light", "default"]);
  eq([earth.ui.bg, earth.ui.fg], ["#ffffff", "#000000"]);
  ok(contrast(earth.ui.fg, earth.ui.bg) >= 4.5 && earth.ui.bar !== earth.ui.bg, "text and bar can be told apart");
  const token = name => earth.editor.rules.find(rule => rule.token === name);
  eq([token("keyword").foreground, token("string").foreground, token("comment").foreground], ["0a0a7c", "cc7800", "748ab0"], "the palette of the Earth profile");
  eq(token("string.escape").fontStyle, "bold");
  for (const name of ["", "comment", "string", "keyword", "number", "type"]) ok(token(name)?.foreground, `a color for "${name}"`);
  ok(Object.keys(earth.editor.semantic).includes("Normal") && Object.keys(earth.editor.semantic).includes("Statement"), "groups of Vim");
  eq(earth.editor.colors["editor.selectionBackground"], "#b5cce3", "colors of the theme are taken over");
  ok(colors.ids("light").includes("netbeans-earth") && !colors.ids("dark").includes("netbeans-earth"), "listed with the light schemes");
  ok(colors.schemes.length === 35, "34 schemes of Vim and this one");
  loader.vimColors(); // the other tests use only the schemes of Vim
}

// ---------- Color theme list ----------

const themepick = await import(pathToFileURL(path.join(js, "settings", "themepick.js")));
const schemes = await import(pathToFileURL(path.join(js, "settings", "schemes.js")));
const lightItems = themepick.items("light");
const darkItems = themepick.items("dark");
eq(lightItems.map(item => item.id), schemes.ids("light"));
eq(darkItems.map(item => item.id), schemes.ids("dark"));
ok(lightItems.every(item => item.type === "light") && darkItems.every(item => item.type === "dark"), "one look in each list");
ok(lightItems.length >= 10 && darkItems.length >= 20, "all schemes are in");
for (const list of [lightItems, darkItems]) {
  const names = list.map(item => item.name);
  eq(names, [...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true })), "by name");
  ok(list.some(item => item.id === schemes.standard && item.name === "MonacoFrame" && item.kind === ""), "the standard colors are in the list");
}
eq(darkItems.slice(0, 3).map(item => item.name), ["blue", "catppuccin", "darkblue"]);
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

// ---------- Color schemes of the user (schemeimport.js, schemebuild.js) ----------

const si = await import(pathToFileURL(path.join(js, "settings", "schemeimport.js")));
const sb = await import(pathToFileURL(path.join(js, "settings", "schemebuild.js")));
const sch = await import(pathToFileURL(path.join(js, "settings", "schemes.js")));
{
  eq(sb.opaque("#AABBCCDD"), "#aabbcc");
  eq(sb.mix("#000000", "#ffffff", 0.5), "#808080");
  const rl = sb.rulesOf({ Normal: "111111", Comment: "222222 bi", Error: "333333" }, "#ff0000");
  eq(rl.find(x => x.token === "comment"), { token: "comment", foreground: "222222", fontStyle: "bold italic" });
  eq(rl.find(x => x.token === "invalid"), { token: "invalid", foreground: "ff0000" }, "Error has the color of errors");
  eq(rl.find(x => x.token === ""), { token: "", foreground: "111111" });
  ok(!rl.some(x => x.token === "keyword"), "a group without a color gives no rule");
  eq(rl.slice(-2), [{ token: "emphasis", fontStyle: "italic" }, { token: "strong", fontStyle: "bold" }]);

  // Every built-in scheme as a file and back is the same scheme.
  for (const scheme of sch.schemes) {
    const back = si.parseVim(si.vimFile(scheme, scheme.name + " x"), "a.json");
    ok(back.scheme, `${scheme.id}: ${back.error}`);
    eq(back.scheme.type, scheme.type, scheme.id);
    eq(back.scheme.ui, scheme.ui, scheme.id + " ui");
    eq(back.scheme.editor.semantic, scheme.editor.semantic, scheme.id + " semantic");
    eq(back.scheme.editor.rules, scheme.editor.rules, scheme.id + " rules");
    eq(back.scheme.editor.colors, scheme.editor.colors, scheme.id + " colors");
    eq(back.scheme.vimScheme, scheme.name);
  }

  // A file for Vim.
  const desert = sch.schemeById("desert");
  // The plugin of the base is switched off: no mistake, the scheme waits (skip), a base that never was is still a mistake.
  {
    const keep = colors.schemes.slice();
    colors.setPlugin([]);
    colors.setOff(["desert"]);
    const waiting = si.parseVim(JSON.stringify({ base: "desert", name: "Mine" }), "mine.json");
    eq(waiting.skip, true, "base in a plugin that is off: skip");
    ok(waiting.error.includes("switched off"), "and it says why");
    const typo = si.parseVim(JSON.stringify({ base: "dessert", name: "Mine" }), "mine.json");
    ok(typo.error.includes("no color scheme") && !typo.skip, "a wrong base is a mistake");
    colors.setOff([]);
    colors.setPlugin(keep);
    eq(si.parseVim(JSON.stringify({ base: "desert", name: "Mine" }), "mine.json").skip, undefined, "on again: it works");
  }
  let r = si.parseVim(JSON.stringify({ base: "desert", name: "Mine", syntax: { Comment: "#FF0000 iu" } }), "mine.json");
  eq(r.scheme.id, "own:vim/mine");
  eq(r.scheme.name, "Mine");
  eq(r.scheme.type, desert.type);
  eq(r.scheme.editor.semantic.Comment, "ff0000 iu");
  eq(r.scheme.editor.semantic.Statement, desert.editor.semantic.Statement, "the rest comes from the base");
  eq(r.scheme.editor.rules.find(x => x.token === "comment"), { token: "comment", foreground: "ff0000", fontStyle: "italic underline" });
  eq(r.scheme.ui, desert.ui, "same colors, same window");
  eq(si.parseVim(JSON.stringify({ type: "dark", syntax: { Comment: "00ff00 UB" } }), "f.json").scheme.editor.semantic.Comment, "00ff00 bu", "the flags are always in the order b, i, u");
  eq(r.scheme.editor.inherit, false);
  eq(r.scheme.own.kind, "vim");
  eq(si.parseVim("{}", "plain.json").error, 'type: "light" or "dark" is needed (or a base)');
  r = si.parseVim(JSON.stringify({ type: "dark", colors: { background: "#102030", foreground: "#eeeeee", selection: "#11223344" } }), "plain.json");
  eq(r.scheme.name, "plain", "the name of the file");
  eq([r.scheme.ui.bg, r.scheme.ui.fg], ["#102030", "#eeeeee"]);
  eq(r.scheme.editor.semantic.Normal, "eeeeee");
  eq(r.scheme.editor.colors["editor.selectionBackground"], "#11223344");
  eq(r.scheme.editor.inherit, true, "without a base Monaco's colors fill the gaps");
  eq(r.scheme.vimScheme, "default");
  // Another background: the window follows; the window can be set as well.
  r = si.parseVim(JSON.stringify({ base: "desert", colors: { background: "#ffffff", foreground: "#000000" }, window: { bar: "#abcdef" } }), "w.json");
  eq(r.scheme.ui.bg, "#ffffff");
  eq(r.scheme.ui.bar, "#abcdef");
  ok(r.scheme.ui.accent !== desert.ui.accent || r.scheme.ui.line !== desert.ui.line, "the window was derived again");
  eq(r.scheme.editor.semantic.Normal, "000000", "a new text color is the color of Normal");
  r = si.parseVim(JSON.stringify({ base: "desert", colors: { foreground: "#000000" }, syntax: { Normal: "123456" } }), "w.json");
  eq(r.scheme.editor.semantic.Normal, "123456", "unless the file says it");
  // Mistakes name the place.
  const bad = (data, text) => eq(si.parseVim(typeof data === "string" ? data : JSON.stringify(data), "x.json").error?.startsWith(text), true, text + " <- " + si.parseVim(typeof data === "string" ? data : JSON.stringify(data), "x.json").error);
  bad("{ nope", "no valid JSON");
  bad("[1]", "a JSON object");
  bad({ base: "nothing" }, 'base: no color scheme "nothing"');
  bad({ type: "blue" }, "type:");
  bad({ type: "dark", colors: { background: "red" } }, "colors.background: no color");
  bad({ type: "dark", colors: { sky: "#000000" } }, "colors.sky: unknown");
  bad({ type: "dark", colors: [] }, "colors: an object");
  bad({ type: "dark", syntax: { Comment: "nope" } }, "syntax.Comment:");
  bad({ type: "dark", syntax: { Comment: "ffffff x" } }, "syntax.Comment:");
  bad({ type: "dark", syntax: { "bad name": "ffffff" } }, "syntax.bad name: not the name");
  bad({ type: "dark", window: { bar: "x" } }, "window.bar:");
  bad({ type: "dark", window: { nothing: "#000000" } }, "window.nothing: unknown");

  // A file for Monaco.
  r = si.parseMonaco("{}", "m.json");
  eq([r.scheme.type, r.scheme.ui.bg, r.scheme.editor.base, r.scheme.editor.inherit], ["dark", "#1e1e1e", "vs-dark", true]);
  ok(!("semantic" in r.scheme.editor), "no groups of Vim");
  eq(si.parseMonaco(JSON.stringify({ base: "hc-light" }), "m.json").scheme.type, "light");
  eq(si.parseMonaco(JSON.stringify({ base: "vs" }), "m.json").scheme.ui.bg, "#ffffff");
  r = si.parseMonaco(JSON.stringify({ base: "vs", inherit: false, rules: [{ token: "comment", foreground: "#00AA00", fontStyle: "italic  bold" }, { token: "" }],
    colors: { "editor.background": "#fa0", "editorCursor.foreground": "#11223344" }, window: { accent: "#ff00ff" }, name: "Paper" }), "p.json");
  eq(r.scheme.name, "Paper");
  eq(r.scheme.id, "own:monaco/p");
  eq(r.scheme.editor.rules, [{ token: "comment", foreground: "00aa00", fontStyle: "italic bold" }, { token: "" }]);
  eq(r.scheme.editor.inherit, false);
  eq(si.parseMonaco(JSON.stringify({ rules: [{ token: "a", fontStyle: " underline  strikethrough " }] }), "f.json").scheme.editor.rules, [{ token: "a", fontStyle: "underline strikethrough" }], "blanks around the words of a font style go");
  eq(r.scheme.ui.bg, "#ffaa00", "a short color");
  eq(r.scheme.ui.accent, "#ff00ff");
  const bad2 = (data, text) => { const e = si.parseMonaco(JSON.stringify(data), "x.json").error; ok(e && e.startsWith(text), text + " <- " + e); };
  bad2({ base: "dark" }, "base:");
  bad2({ inherit: "yes" }, "inherit:");
  bad2({ rules: {} }, "rules: a list");
  bad2({ rules: [{ foreground: "ffffff" }] }, 'rules[0]: "token"');
  bad2({ rules: [{ token: "a", foreground: "fff" }] }, "rules[0].foreground");
  bad2({ rules: [{ token: "a", fontStyle: "huge" }] }, "rules[0].fontStyle");
  bad2({ rules: Array.from({ length: 501 }, () => ({ token: "a" })) }, "rules: more than 500");
  bad2({ colors: { "editor.background": "blue" } }, "colors.editor.background: no color");
  bad2({ colors: { "bad key": "#000000" } }, "colors.bad key: not the name");

  // A copy of the current scheme as a new file.
  const ui = { bg: "#1e1e1e", fg: "#d4d4d4", bar: "#252526", line: "#3c3c3c", accent: "#3794ff", errorBg: "#5a1d1d", errorFg: "#f48771" };
  let copy = si.copyOf(null, true, ui, "MonacoFrame custom");
  eq([copy.kind, copy.stem], ["monaco", "monacoframe"]);
  r = si.parseMonaco(copy.text, "monacoframe-custom.json");
  eq([r.scheme.name, r.scheme.type, r.scheme.ui], ["MonacoFrame custom", "dark", ui], "the standard colors come back");
  copy = si.copyOf(null, false, { ...ui, bg: "#ffffff", fg: "#1f1f1f" }, "x");
  eq(JSON.parse(copy.text).base, "vs");
  copy = si.copyOf(desert, true, ui, "desert custom");
  eq([copy.kind, copy.stem, JSON.parse(copy.text).base], ["vim", "desert", "desert"]);
  const own = si.parseVim(copy.text, "desert-custom.json").scheme;
  copy = si.copyOf(own, true, ui, "desert custom 2");
  eq([copy.kind, copy.stem, JSON.parse(copy.text).name, JSON.parse(copy.text).base], ["vim", "desert-custom", "desert custom 2", "desert"], "a scheme of the user: its own file");
  const monacoOwn = si.parseMonaco(JSON.stringify({ base: "vs", rules: [] }), "mm.json").scheme;
  eq(si.copyOf(monacoOwn, false, ui, "n").kind, "monaco");

  // The name of a new file comes from the name that the user typed.
  eq(si.fileNameOf("My Desert"), "My-Desert.json");
  eq(si.fileNameOf("  a   b  "), "a-b.json");
  eq(si.fileNameOf('a/b\\c:d*e?f"g<h>i|j'), "abcdefghij.json");
  eq(si.fileNameOf("..hidden."), "hidden.json");
  eq(si.fileNameOf("Über-Grün"), "Über-Grün.json");
  eq([si.fileNameOf(""), si.fileNameOf("  "), si.fileNameOf("///"), si.fileNameOf("...")], ["", "", "", ""]);
  eq(si.fileNameOf("x".repeat(100)).length, 65);
  eq(si.stem("a.b.json"), "a.b");
  // Where the files are.
  ok(si.inFolder("/home/u/.monacoframe/themes", "/home/u/.monacoframe/themes/vim/a.json", false));
  ok(!si.inFolder("/home/u/.monacoframe/themes", "/home/u/.monacoframe/themes2/vim/a.json", false));
  ok(!si.inFolder("/home/u/.monacoframe/themes", "/home/u/.monacoframe/themes/vim/a.txt", false));
  ok(!si.inFolder("", "/a.json", false) && !si.inFolder("/a", "", false));
  ok(si.inFolder("C:\\Users\\U\\.monacoframe\\themes", "c:\\users\\u\\.monacoframe\\themes\\monaco\\a.JSON", true));
  ok(!si.inFolder("C:\\Users\\U\\.monacoframe\\themes", "c:\\users\\u\\.monacoframe\\themes\\monaco\\a.JSON", false));

  // The list of schemes (schemes.js) with schemes of the user.
  const lightBefore = sch.ids("light");
  const mine = si.parseVim(JSON.stringify({ base: "morning", name: "Zeta" }), "zeta.json").scheme;
  const mono = si.parseMonaco(JSON.stringify({ base: "vs", name: "Alpha" }), "alpha.json").scheme;
  sch.setOwn([mine, mono]);
  eq([sch.ids("light")[0], sch.ids("light").at(-1)], ["own:monaco/alpha", "own:vim/zeta"], "by name, with the others");
  eq(sch.ids("light").length, lightBefore.length + 2);
  eq(sch.ids("dark").some(id => id.startsWith("own:")), false, "the type decides the list");
  eq([sch.nameOf("own:vim/zeta"), sch.schemeById("own:monaco/alpha").own.kind], ["Zeta", "monaco"]);
  eq(themepick.items("light").filter(item => item.kind).map(item => [item.id, item.kind]), [["own:monaco/alpha", "monaco"], ["own:vim/zeta", "vim"]]);
  // The settings accept them while they exist, and give the standard colors when not.
  eq(settings.normalize({ schemeLight: "own:vim/zeta" }).schemeLight, "own:vim/zeta");
  eq(settings.normalize({ schemeDark: "own:vim/zeta" }).schemeDark, sch.standard, "a light scheme is no dark one");
  sch.setOwn([]);
  eq(settings.normalize({ schemeLight: "own:vim/zeta" }).schemeLight, sch.standard, "the file is gone");
  eq(sch.ids("light"), lightBefore);
  eq(sch.schemeById("own:vim/zeta"), undefined);
}

// ---------- Plugins at run time (plugins.js) and the order of the schemes (schemes.js) ----------

{
  const plugins = await import(pathToFileURL(path.join(js, "settings", "plugins.js")));
  const savedSchemes = [...sch.schemes];
  const savedOff = [...sch.off];
  const scheme = (id, name, type) => ({ id, name, type,
    ui: { bg: "#101010", fg: "#eeeeee", bar: "#202020", line: "#333333", accent: "#ff8800", errorBg: "#400000", errorFg: "#ff6666" },
    editor: { colors: { "editor.background": "#101010", "editor.foreground": "#eeeeee" }, rules: [], semantic: {} } });
  const plugin = (id, extra) => ({ id, name: id, version: "1", description: "d", license: "MIT", source: "s", dir: `/p/${id}`, ...extra });
  const ties = JSON.stringify({ schemes: [scheme("t-b", "Same", "dark"), scheme("t-a", "same", "dark"), scheme("t-c", "SAME", "dark"),
    scheme("n10", "N 10", "dark"), scheme("n2", "N 2", "dark")] });
  const answer = { dir: "/p", plugins: [
    plugin("a", { schemes: ties, colorizer: "c.js", stamp: 7 }),
    plugin("off", { disabled: true, colorizer: "o.js", err: "bad", detail: "not shown" }),
    plugin("broken", { err: "bad", detail: "why not", colorizer: "b.js" }),
    plugin("plain", {}),
  ] };
  plugins.init(async () => answer);
  await plugins.load();
  eq(plugins.all().map(item => [item.id, item.schemes, item.disabled]), [["a", 5, false], ["off", 0, true], ["broken", 0, false], ["plain", 0, false]]);
  eq(plugins.folder(), "/p");
  eq(plugins.colorizer(), { id: "a", url: "/plugins/a/c.js?v=7" }, "the first plugin that is on and in order");
  eq(plugins.summary(), "broken: why not", "a plugin that is off says nothing");
  plugins.fail("a", "module did not load");
  plugins.fail("nobody", "text");
  plugins.fail("plain", "");
  eq(plugins.summary(), "a: module did not load (+1)", "the first problem and the number of the others");
  eq(sch.ids("dark").filter(id => id.startsWith("t-")), ["t-a", "t-b", "t-c"], "the same name: by id");
  eq(sch.ids("dark").filter(id => /^n\d+$/.test(id)), ["n2", "n10"], "numbers as numbers");
  // A plugin that is off: known, but not used.
  plugins.init(async () => ({ plugins: [plugin("off", { disabled: true, colorizer: "o.js", schemes: JSON.stringify({ schemes: [scheme("hidden", "Hidden", "dark")] }) })] }));
  await plugins.load();
  eq([sch.schemeById("hidden"), sch.off.has("hidden"), sch.ids("dark").includes("hidden")], [undefined, true, false]);
  eq(plugins.colorizer(), { id: "", url: "" });
  // Go cannot read the plugins: what was there stays.
  plugins.init(async () => { throw new Error("no"); });
  await plugins.load();
  plugins.init(async () => ({ err: "no" }));
  await plugins.load();
  eq(plugins.all().map(item => item.id), ["off"]);
  sch.setPlugin(savedSchemes);
  sch.setOff(savedOff);
}

// ---------- Manual (frontend/manual/manual.<language>.md, Help > Manual) ----------

{
  const { slug, render } = await import(pathToFileURL(path.join(js, "preview", "markdown.js")));
  const outline = {};
  for (const lang of ["en", "de"]) {
    const text = readFileSync(path.join(root, "frontend", "manual", `manual.${lang}.md`), "utf8");
    const lines = text.split("\n");
    const seen = new Map();
    const ids = [];
    const levels = [];
    let fenced = false;
    for (const line of lines) {
      if (line.startsWith("```")) fenced = !fenced;
      const h = !fenced && /^(#{1,6}) (.*)$/.exec(line);
      if (h) { ids.push(slug(h[2], seen)); levels.push(h[1].length); }
    }
    ok(!fenced, `${lang}: every code block is closed`);
    eq(levels.filter(l => l === 1).length, 1, `${lang}: one title`);
    const links = [...text.matchAll(/\]\(#([^)]+)\)/g)].map(m => m[1]);
    ok(links.length >= 13, `${lang}: has a contents list`);
    for (const link of links) ok(ids.includes(link), `${lang}: link #${link} has no heading`);
    ok(!/<[a-z][^>]*>/i.test(text.replace(/`[^`]*`/g, "").replace(/```[\s\S]*?```/g, "")), `${lang}: no HTML in the text`);
    const html = render(text);
    ok(html.includes('<h2 id="' + ids[1] + '"'), `${lang}: headings get ids`);
    outline[lang] = { levels, tables: (text.match(/^\| --- /gm) || []).length, fences: (text.match(/^```/gm) || []).length, links: links.length };
  }
  eq(outline.de, outline.en, "the German manual has the structure of the English one (headings, tables, code blocks, links)");
}

// ---------- Links of a page in the browser (previewlib.js liveLinks) ----------
{
  const { liveLinks } = await import(pathToFileURL(path.join(js, "preview", "previewlib.js")));
  const page = '<a rel="noopener noreferrer" title="#x" data-link="" data-href="#x">a</a><a title="u" data-link="" data-href="https://example.org/?a=1&amp;b=2">b</a><a data-link="" data-href="other.md">c</a><p>data-href="#no"</p>';
  const out = liveLinks(page);
  ok(out.includes('title="#x" href="#x">a'), "a link inside the page");
  ok(out.includes('title="u" href="https://example.org/?a=1&amp;b=2" target="_blank">b'), "a web link opens in a new tab");
  ok(out.includes('data-link="" data-href="other.md">c'), "a file link stays as it is");
  ok(out.includes('<p>data-href="#no"</p>'), "text is not touched");
}

// ---------- Pictures ----------

const picture = await import(pathToFileURL(path.join(js, "editor", "picture.js")));
eq(picture.typeName("image/png"), "PNG");
eq(picture.typeName("image/jpeg"), "JPEG");
eq(picture.typeName("image/x-icon"), "ICO");
eq(picture.typeName("image/webp"), "WEBP");
eq(picture.typeName("image/avif"), "AVIF");
eq(picture.typeName("image/svg+xml"), "SVG");
eq(picture.sizeText(0), "0 B");
eq(picture.sizeText(900), "900 B");
eq(picture.sizeText(1024), "1.0 KB");
eq(picture.sizeText(12800), "13 KB");
eq(picture.sizeText(3.2 * 1024 * 1024), "3.2 MB");
eq(picture.sizeText(5 * 1024 ** 3), "5.0 GB");
eq(picture.sizeText(-1), "");
eq(picture.sizeText(NaN), "");
const blob = picture.toBlob(Buffer.from([1, 2, 3, 250]).toString("base64"), "image/png");
eq(blob.size, 4);
eq(blob.type, "image/png");
eq([...new Uint8Array(await blob.arrayBuffer())], [1, 2, 3, 250]);

// ---------- Hex view ----------

const hexdump = await import(pathToFileURL(path.join(js, "editor", "hexdump.js")));
const stripTags = html => html.replace(/<[^>]*>/g, "").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
const pdf = Uint8Array.from([..."%PDF-1.7"].map(c => c.charCodeAt(0)).concat([0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a, 0x31]));
eq(stripTags(hexdump.lines(pdf, 0, 8)), "00000000  25 50 44 46 2d 31 2e 37  0a 25 e2 e3 cf d3 0a 31  |%PDF-1.7.%.....1|");
eq(stripTags(hexdump.lines(Uint8Array.from([0x41, 0x3c, 0x26, 0x3e]), 0x10, 8)), "00000010  41 3c 26 3e                                       |A&lt;&amp;&gt;|".replace("&lt;", "<").replace("&amp;", "&").replace("&gt;", ">"));
// The ASCII column escapes < > & in the HTML itself.
ok(hexdump.lines(Uint8Array.from([0x3c, 0x26, 0x3e]), 0, 8).includes("|&lt;&amp;&gt;|"), "escaped");
// Several lines, an address of the offset, and the width of the address.
const twoLines = hexdump.lines(new Uint8Array(20), 0x20, 8).split("\n");
eq(twoLines.length, 2);
ok(twoLines[0].startsWith("00000020  ") && twoLines[1].startsWith("00000030  "));
ok(hexdump.lines(new Uint8Array(1), 0, 12).startsWith("000000000000  "));
eq(hexdump.addressWidth(100), 8);
eq(hexdump.addressWidth(2 ** 40), 11);
// Colors: control characters "lo" (a line feed is plain), bytes from 80 "hi"; neighbours share one <b>.
eq([0, 9, 10, 13, 31, 32, 126, 127, 128, 255].map(hexdump.kindOfByte), ["lo", "lo", "", "lo", "lo", "", "", "lo", "hi", "hi"]);
const marked = hexdump.lines(Uint8Array.from([0x80, 0x81, 0x82, 0x41, 0x00]), 0, 8);
eq(marked.match(/<b class="hi">/g).length, 2, "one <b> for the run of 80 81 82 in the hex part and one in the text part");
ok(marked.includes('<b class="hi">80 81 82 </b>41 <b class="lo">00 </b>'));
eq(hexdump.sectionCount(0), 1);
eq(hexdump.sectionCount(1), 1);
eq(hexdump.sectionCount(65536), 1);
eq(hexdump.sectionCount(65537), 2);
eq(hexdump.SECTION, 65536);
const goSource = readFileSync(path.join(root, "internal", "files", "hex.go"), "utf8");
eq(Number(goSource.match(/const sectionSize = (\d+) << 10/)[1]) * 1024, hexdump.SECTION, "Go and JavaScript use the same section size");

// ---------- Contrast ----------

const contrast = await import(pathToFileURL(path.join(js, "ui", "contrast.js")));
const rgbOf = contrast.parse;
eq(rgbOf("#fff"), [255, 255, 255]);
eq(rgbOf("#0066B8"), [0, 102, 184]);
eq(rgbOf("red"), null);
eq(rgbOf("#12345"), null);
ok(Math.abs(contrast.ratio([0, 0, 0], [255, 255, 255]) - 21) < 1e-9, "black on white is 21");
eq(contrast.ratio([10, 20, 30], [10, 20, 30]), 1);
// White on white: the letters become something else.
eq(contrast.derive({ bg: "#333333", fg: "#ffffff", bar: "#454545", accent: "#ffffff", errorBg: "#662626", errorFg: "#ffffff" }).accentFg, "#333333");
eq(contrast.derive({ bg: "#ffffff", fg: "#000000", bar: "#e8e8e8", accent: "#0066b8", errorBg: "#fde7e9", errorFg: "#a1260d" }).accentFg, "#ffffff");
eq(contrast.derive({ bg: "#ffffff", fg: "#000000", bar: "#e8e8e8", accent: "#0066b8", errorBg: "#fde7e9", errorFg: "#a1260d" }).errorText, "#a1260d");
eq(contrast.derive({ bg: "#ffffff", fg: "#000000", bar: "#e8e8e8", accent: "nonsense", errorBg: "#fde7e9", errorFg: "#a1260d" }), {});
eq(contrast.dimFloor("#ffffff", ["#ffffff"]), 1, "nothing to see: no dimming");
const gray = contrast.dimFloor("#000000", ["#ffffff"]);
ok(gray > 0.5 && gray < 0.6, "black on white: about #767676 is the lightest gray that is readable");

// The colors of every scheme (and of style.css) give readable text for all that appearance.js derives.
const css = readFileSync(path.join(root, "frontend", "style.css"), "utf8");
const cssColors = block => Object.fromEntries([...block.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{3,6});/gi)].map(m => [m[1], m[2]]));
const lightCss = cssColors(css.match(/:root\s*\{([^}]*)\}/)[1]);
const darkCss = cssColors(css.match(/:root\[data-theme="dark"\]\s*\{([^}]*)\}/)[1]);
const sets = [["MonacoFrame light", lightCss], ["MonacoFrame dark", darkCss],
  ...schemes.schemes.map(x => [x.id, { bg: x.ui.bg, fg: x.ui.fg, bar: x.ui.bar, accent: x.ui.accent, "error-bg": x.ui.errorBg, "error-fg": x.ui.errorFg }])];
for (const [name, c] of sets) {
  const colors = { bg: c.bg, fg: c.fg, bar: c.bar, accent: c.accent, errorBg: c["error-bg"], errorFg: c["error-fg"] };
  const d = contrast.derive(colors);
  ok(d.accentFg && d.errorText, `${name}: colors for contrast`);
  const p = rgbOf;
  ok(contrast.ratio(p(d.accentFg), p(colors.accent)) >= 4.5, `${name}: chosen line is readable`);
  ok(contrast.ratio(p(d.errorText), p(colors.errorBg)) >= 4.5, `${name}: error text is readable`);
  ok(d.dim >= 0 && d.dim <= 1, `${name}: dim`);
  ok(contrast.ratio(p(d.hexLo), p(colors.bg)) >= 4.5, `${name}: hex control characters are readable`);
  ok(contrast.ratio(p(d.hexHi), p(colors.bg)) >= 4.5, `${name}: hex high bytes are readable`);
  // The dimmest text (the floor, as opacity over the background and over the bar) is still readable.
  for (const surface of [colors.bg, colors.bar]) {
    const f = p(colors.fg), b = p(surface);
    const dimmed = f.map((v, i) => d.dim * v + (1 - d.dim) * b[i]);
    ok(contrast.ratio(dimmed, b) >= 4.5 - 1e-9, `${name}: dimmed text on ${surface} is readable`);
  }
}

// ---------- Preview (previewlib.js, markdown.js) ----------

const pv = await import(pathToFileURL(path.join(js, "preview", "previewlib.js")));
for (const [name, kind] of [["a.md", "markdown"], ["A.MARKDOWN", "markdown"], ["x.mkd", "markdown"], ["p.html", ""], ["p.HTM", ""], ["p.xhtml", ""], ["logo.svg", "svg"], ["LOGO.SVG", "svg"], ["a.svgz", ""], ["a.txt", ""], ["md", ""], ["a.md.bak", ""], ["", ""], [undefined, ""]]) {
  eq(pv.kindOf(name), kind, `kindOf(${name})`);
}
eq(pv.linkTarget("/p/doc.md", "#top"), { type: "anchor", id: "top" });
eq(pv.linkTarget("/p/doc.md", "#%C3%9Cber-uns"), { type: "anchor", id: "Über-uns" });
eq(pv.linkTarget("/p/doc.md", "https://example.com/x?a=1"), { type: "web", url: "https://example.com/x?a=1" });
eq(pv.linkTarget("/p/doc.md", "mailto:a@b.c"), { type: "web", url: "mailto:a@b.c" });
eq(pv.linkTarget("/p/doc.md", "javascript:alert(1)"), { type: "none" });
eq(pv.linkTarget("/p/doc.md", "//evil.test/x"), { type: "none" });
eq(pv.linkTarget("/p/doc.md", ""), { type: "none" });
eq(pv.linkTarget("", "other.md"), { type: "none" }, "a file with no name yet has no neighbours");
eq(pv.linkTarget("/p/doc.md", "other.md"), { type: "file", path: "/p/other.md" });
eq(pv.linkTarget("/p/doc.md", "sub/o%20k.md#part?x"), { type: "file", path: "/p/sub/o k.md" });
eq(pv.linkTarget("/p/q/doc.md", "../up.md"), { type: "file", path: "/p/up.md" });
eq(pv.linkTarget("/p/q/doc.md", "/root.md"), { type: "file", path: "/root.md" });
eq(pv.linkTarget("C:\\work\\doc.md", "sub/a.md"), { type: "file", path: "C:\\work\\sub\\a.md" });
eq(pv.linkTarget("C:\\work\\p\\doc.md", "../a.md"), { type: "file", path: "C:\\work\\a.md" });
eq(pv.linkTarget("C:\\work\\doc.md", "/a.md"), { type: "file", path: "C:\\a.md" });
ok(pv.isDark("#1e1e1e") && !pv.isDark("#ffffff"), "isDark");
const previewCss = pv.markdownCss({ bg: "#101010", fg: "#eeeeee", bar: "#222222", line: "#444444", link: "#66aaff" }, 16);
ok(previewCss.includes("background: #101010") && previewCss.includes("16px") && previewCss.includes("color-scheme: dark"), "markdown style sheet");
ok(pv.printCss().includes("@media print") && pv.printCss().includes("#fff") && pv.printCss().includes("break-inside: avoid"), "print rules");
ok(pv.svgCss().includes("conic-gradient") && pv.svgCss().includes("object-fit: contain"), "the style sheet of an SVG page");
ok(previewCss.includes("color-scheme: dark") && previewCss.includes("background: #101010") && previewCss.includes("color: #66aaff") && previewCss.includes("font: 16px/1.6") && !previewCss.includes("{{"), "the style sheet of Markdown: scheme, colors and size are in");
ok(pv.markdownCss({ bg: "#fff", fg: "#000", bar: "#eee", line: "#ccc", link: "#00f" }, 999).includes("40px"), "font size is limited");

const md = await import(pathToFileURL(path.join(js, "preview", "markdown.js")));
{
  const html = md.render("# Titel!\n\nText [l](a.md) ![b](p.png)\n\n<script>alert(1)</script>\n\n## Über uns\n\n## Über uns\n\n```\ncode\n```\n");
  ok(html.includes('<h1 id="titel">Titel!</h1>'), "heading with id");
  ok(html.includes('id="über-uns"') && html.includes('id="über-uns-1"'), "same headings get different ids");
  ok(html.includes('<a href="a.md">l</a>') && html.includes('<img src="p.png" alt="b">'), "links and images");
  ok(!/<script/i.test(html) && html.includes("&lt;script&gt;"), "HTML in the text is shown as text");
  ok(html.startsWith('<span data-line="0" data-end="1"></span>'), "blocks know their lines");
  ok(!html.includes("<div"), "no wrapper around a block (HTML that is opened in one block and closed in another)");
  ok(html.includes('data-line="2"') && html.includes('data-line="8"'), "lines of later blocks");
  eq(md.render("").length, 0, "empty text");
  // With a sanitizer the HTML of the text is handed to it; without, it is text.
  const raw = '<p align="center"><img src="a.png"></p>\n\n<details>\n\ntext\n\n</details>\n';
  ok(md.render(raw).includes("&lt;p align"), "HTML without a sanitizer is text");
  let handed = "";
  md.render(raw, h => { handed = h; return h; });
  ok(handed.includes('<p align="center"><img src="a.png"></p>') && handed.includes("<details>") && handed.includes("</details>"), "HTML with a sanitizer is passed on");
  eq(md.render("a **b**", h => h.toUpperCase()), '<SPAN DATA-LINE="0" DATA-END="1"></SPAN><P>A <STRONG>B</STRONG></P>\n', "the result of the sanitizer is the result");
  ok(md.allowedTags.includes("details") && !md.allowedTags.includes("script") && !md.allowedTags.includes("style") && !md.allowedTags.includes("iframe") && !md.allowedTags.includes("form"), "the list of tags");
  ok(!md.allowedAttributes.some(a => a.startsWith("on") || a === "style" || a === "action"), "the list of attributes");
}
eq(md.slug("Hallo Welt!", new Map()), "hallo-welt");

// Front matter (markdown.js): the block of fields at the top is cut out and shown in a folded box.
{
  const fm = md.frontMatter;
  const y = fm('---\ntitle: "Mein Beitrag"\ndate: 2026-12-24\n---\n# Hallo\n');
  eq([y.kind, y.inner, y.lines, y.rest], ["yaml", 'title: "Mein Beitrag"\ndate: 2026-12-24', 4, "# Hallo\n"], "front matter: YAML");
  eq(fm('+++\ntitle = "X"\n+++\n\nText').kind, "toml", "front matter: TOML");
  eq(fm('{\n  "title": "J"\n}\nText').kind, "json", "front matter: JSON");
  eq(fm('{\n  "title": J\n}\nText'), null, "front matter: invalid JSON is text");
  eq(fm("---\nno end\n# Hallo"), null, "front matter: never closed is text");
  eq(fm("Text\n---\na: b\n---\n"), null, "front matter: only at the very start");
  eq(fm("---\n\nText after a line\n"), null, "front matter: a lone line is no front matter");
  eq(fm("---\r\na: 1\r\n---\r\nx").inner, "a: 1", "front matter: CRLF");
  eq(fm("\uFEFF---\na: 1\n---").kind, "yaml", "front matter: BOM");
  eq(fm("---\na: 1\n...\nx").rest, "x", "front matter: closed by ...");
  const html = md.render('---\ntitle: "A <b>"\n---\n\n# Hi\n\nText\n');
  ok(html.includes('<details class="front-matter"><summary>Front Matter · A &lt;b&gt;</summary>') && !html.includes("<b>"), "front matter box: folded, escaped, with the title");
  ok(html.includes('<h1 id="hi">') && html.includes('data-line="4"') && html.includes('data-line="6"'), "front matter: the lines of the text keep their numbers");
  ok(!md.render("# Hi\n").includes("front-matter"), "no front matter: no box");
}



// ---------- SVG (svgprofile.js, previewlib.js) ----------

const sv = await import(pathToFileURL(path.join(js, "preview", "svgprofile.js")));
{
  const logo = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg
   width="64"
   height="64"
   viewBox="0 0 64 64"
   version="1.1"
   inkscape:version="1.4.3"
   sodipodi:docname="se_logo.svg"
   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
   xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
   xmlns="http://www.w3.org/2000/svg"
   xmlns:svg="http://www.w3.org/2000/svg">
  <sodipodi:namedview id="namedview1" pagecolor="#ffffff" />
  <defs id="defs1" />
  <path fill="currentColor" d="M 4,4 H 60 V 60 H 4 Z" id="path1" />
</svg>
`;
  const r = sv.cleanSvg(logo);
  ok(r.ok && !r.dangerous && r.changed && r.found.other >= 3, "svg: Inkscape data is removed, no warning");
  ok(r.text.includes('<path fill="currentColor" d="M 4,4 H 60 V 60 H 4 Z"') && !r.text.includes("sodipodi") && !r.text.includes("inkscape"), "svg: the picture stays, editor data goes");
  ok(r.text.includes('xmlns="http://www.w3.org/2000/svg"'), "svg: the namespace stays");
  const again = sv.cleanSvg(r.text);
  ok(again.text === r.text && !again.changed, "svg: cleaning is idempotent");

  const bad = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" onload="x()" width="10">
  <script>alert(1)</script>
  <a xlink:href="https://evil.test/"><rect x="1" y="1" width="5" height="5" fill="url(http://evil.test/a#f)"/></a>
  <foreignObject><iframe src="http://x"/></foreignObject>
  <image href="http://evil.test/p.png" width="3"/>
  <image href="data:image/png;base64,AAAA" width="3"/>
  <use href="#a"/><use href="java&#x09;script:alert(1)"/>
  <style>@import url(http://evil.test/x.css); rect{fill:red}</style>
  <style>rect{fill:url(#g)}</style>
  <animate attributeName="href" to="javascript:alert(1)"/>
  <rect style="fill:url(https://x/y)" onclick="1" data-x="1"/>
  <text>Hi <tspan>there</tspan></text>
</svg>`;
  const b = sv.cleanSvg(bad);
  ok(b.ok && b.dangerous, "svg: hostile sample is dangerous");
  const out = b.text;
  ok(!/script|onload|onclick|foreignObject|iframe|evil\.test|javascript|@import|<animate|data-x/i.test(out), "svg: nothing hostile is left");
  ok(out.includes('href="#a"') && out.includes("data:image/png;base64,AAAA") && out.includes("rect{fill:url(#g)}") && out.includes("<tspan>there</tspan>"), "svg: harmless parts stay");
  ok(!out.includes("<a ") && out.includes("<rect"), "svg: a link is unwrapped, its content stays");
  const kinds = sv.dangers(b.found).map(d => d[0]);
  ok(["script", "handler", "foreign", "external"].every(k => kinds.includes(k)), "svg: the danger kinds are named");
  const twice = sv.cleanSvg(out);
  ok(!twice.changed && !twice.dangerous, "svg: a cleaned text is clean");
  ok(sv.cleanSvg("<svg><rect></svg>").ok === false && sv.cleanSvg("<svg").ok === false && sv.cleanSvg("plain text").ok === false && sv.cleanSvg("").ok === false, "svg: broken text is no SVG");
  ok(sv.tokenize(logo).map(t => t.raw).join("") === logo, "svg: the tokens give the text back");
  eq(sv.dangers(sv.cleanSvg('<svg xmlns="http://www.w3.org/2000/svg"><animate attributeName="x" to="3"/></svg>').found), [], "svg: animation alone is no warning");
}
{
  const url = pv.svgDataUrl("<svg xmlns=\"http://www.w3.org/2000/svg\"><text>Grüße €</text></svg>");
  ok(url.startsWith("data:image/svg+xml;base64,"), "svg data address");
  eq(Buffer.from(url.split(",")[1], "base64").toString("utf8"), "<svg xmlns=\"http://www.w3.org/2000/svg\"><text>Grüße €</text></svg>", "svg data address: UTF-8 survives");
  const page = pv.svgPage("<svg/>", 'a"<b>');
  ok(page.includes("img-src data:") && page.includes("default-src 'none'") && page.includes('alt="a&quot;&lt;b&gt;"') && !page.includes("<svg"), "svg page: strict policy, escaped alt, the text only as data");
}

// ---------- Templates (template.js, frontend/templates/) ----------

const throwsWith = (run, pattern, message) => { assert.throws(run, pattern, message); checks++; };
{
  eq(tpl.fill("a {{x}} b {{y}} {{x}}", { x: 1, y: "two" }), "a 1 b two 1", "places are filled, also the same one twice");
  eq(tpl.fill("{{a}}{{b}}", { a: "{{b}}", b: "B" }), "{{b}}B", "one pass: a place in a value stays");
  eq(tpl.fill("<{{a}}>", { a: "$& $1 $` $'" }), "<$& $1 $` $'>", "the signs of replace() mean nothing in a value");
  eq(tpl.fill("a { b: {{x}}; }\n{{ink}}}", { x: 1, ink: "" }), "a { b: 1; }\n}", "one brace of CSS is no place; a place before a closing brace");
  eq(tpl.fill("a { b: {{x}}; }\n{{ink}}}", { x: 1, ink: "c {}\n" }), "a { b: 1; }\nc {}\n}", "the place with a value");
  throwsWith(() => tpl.fill("{{a}} {{b}}", { a: 1 }), /no value for \{\{b\}\}/, "a place without a value");
  throwsWith(() => tpl.fill("{{a}}", { a: 1, z: 2 }), /no place for the value z/, "a value without a place");
  throwsWith(() => tpl.fill("{{ a }}", { a: 1 }), /no place like/, "a {{ that is no place");
  throwsWith(() => tpl.fill("{{constructor}}", {}), /no value for/, "the names of Object are no values");

  const files = readdirSync(templateFolder).filter(name => name.endsWith(".html") || name.endsWith(".css")).sort();
  eq([...tpl.TEMPLATE_FILES].sort(), files, "TEMPLATE_FILES and the files of frontend/templates/ are the same");
  for (const name of files) {
    const text = tpl.templateText(name);
    const names = [...new Set([...text.matchAll(/\{\{(\w+)\}\}/g)].map(found => found[1]))];
    const values = Object.fromEntries(names.map(place => [place, "x"]));
    ok(!tpl.fill(text, values).includes("{{"), `${name}: every place is filled, no {{ is left`);
    if (name.endsWith(".html")) ok(text.startsWith("<!DOCTYPE html>") && text.endsWith("</html>\n"), `${name}: a whole page`);
    if (name.endsWith(".css")) ok(text.endsWith("}\n") && !text.includes("<"), `${name}: a style sheet`);
  }
  let message = "";
  try { await tpl.loadTemplates(async () => { throw new Error("gone"); }); } catch (error) { message = String(error); }
  ok(message.includes("gone"), "a file that cannot be read stops the start with its error");
  await tpl.loadTemplates(readTemplate);
}

// ---------- Page for printing (export.js) ----------

const ex = await import(pathToFileURL(path.join(js, "preview", "export.js")));
const tablabels = await import(pathToFileURL(path.join(js, "ui", "tablabels.js")));
{
  const h = tablabels.hints;
  eq(h([]), [], "no tabs");
  eq(h(["/p/a.go", "/p/b.go", ""]), ["", "", ""], "different names: no hint");
  eq(h(["/p/src/main.go", "/p/cmd/main.go"]), ["src", "cmd"], "the folder of two files of the same name");
  eq(h(["/p/src/main.go", "/p/cmd/main.go", "/p/x.txt"]), ["src", "cmd", ""], "only the files with a double name");
  eq(h(["/a/src/main.go", "/b/src/main.go"]), ["a/src", "b/src"], "as many folders as it takes");
  eq(h(["/x/main.go", "/y/x/main.go"]), ["x", "y/x"], "different depth");
  eq(h(["C:\\work\\a\\main.go", "C:\\work\\b\\main.go"]), ["a", "b"], "Windows paths");
  eq(h(["/p/a.txt", "", "/q/a.txt", ""]), ["p", "", "q", ""], "texts without a file are skipped");
  eq(h(["/p/A.txt", "/q/a.txt"]), ["", ""], "a different case is a different name");
  eq(h(["/a/main.go", "/b/main.go", "/c/main.go"]), ["a", "b", "c"], "three files");
}
{
  const page = ex.codePage({ title: "x", lines: [], fontFamily: fonts.stack("JetBrains Mono") }); // fonts: see above
  ok(page.includes('font: 14px/1.45 "JetBrains Mono", Consolas'), "the font is in the print page");
  ok(ex.codePage({ title: "x", lines: [], fontFamily: "a}</style><script>" }).indexOf("<script>") < 0, "a font can not break the page");
}
{
  const lines = [
    [{ text: "func ", color: "#aa0000", bold: true }, { text: "main() <x> & y" }],
    [],
    [{ text: "// c", color: "#aa0000", bold: true }],
  ];
  const page = ex.codePage({ title: "a<b>.go", lines, colors: { bg: "#ffffff", fg: "#111111", number: "#999999" }, fontSize: 14, tabSize: 8 });
  ok(page.startsWith("<!DOCTYPE html>") && page.includes("<title>a&lt;b&gt;.go</title>"), "title is escaped");
  ok(page.includes('<span class="n">1</span>') && page.includes('<span class="n">3</span>') && !page.includes('<span class="n">4</span>'), "line numbers");
  ok(page.includes("main() &lt;x&gt; &amp; y"), "text is escaped");
  eq(page.match(/\.s0\{/g).length, 1, "the same style has one class");
  ok(page.includes(".s0{color:#aa0000;font-weight:bold}") && page.includes('class="s0">func </span>') && page.includes('class="s0">// c</span>'), "classes");
  ok(page.includes("tab-size: 8") && page.includes("@media print") && !page.includes(".c span { color: #000"), "light scheme keeps the colors on paper");
  ok(ex.codePage({ title: "x", lines, dark: true }).includes(".c span { color: #000 !important; }"), "dark scheme: black on paper");
  ok(!/<script/i.test(page), "no script");
  eq(ex.codePage({ title: "x", lines: [] }).includes('<div class="code">'), true, "empty text");
}

// ---------- clamp ----------

const { clamp } = await import(pathToFileURL(path.join(js, "clamp.js")));
const clampCases = [
  { name: "inside", value: 5, low: 0, high: 10, want: 5 },
  { name: "below", value: -3, low: 0, high: 10, want: 0 },
  { name: "above", value: 12, low: 0, high: 10, want: 10 },
  { name: "on the low limit", value: 0, low: 0, high: 10, want: 0 },
  { name: "on the high limit", value: 10, low: 0, high: 10, want: 10 },
  { name: "high smaller than low", value: 5, low: 0, high: -2, want: 0 },
  { name: "high smaller than low, value below", value: -5, low: 0, high: -2, want: 0 },
  { name: "empty list: index 0 of 0 entries", value: 0, low: 0, high: -1, want: 0 },
  { name: "decimal", value: 0.5, low: 0, high: 1, want: 0.5 },
  { name: "equal limits", value: 7, low: 3, high: 3, want: 3 },
];
for (const item of clampCases) eq(clamp(item.value, item.low, item.high), item.want, `clamp: ${item.name}`);
ok(Number.isNaN(clamp(NaN, 0, 10)), "clamp: a value that is not a number stays as it is");

// ---------- state.js: paths and tabs ----------

const appState = await import(pathToFileURL(path.join(js, "app", "state.js")));
const folderNameCases = [
  { name: "unix", path: "/home/u/proj", want: "proj" },
  { name: "windows with a closing slash", path: "C:\\work\\monacoframe\\", want: "monacoframe" },
  { name: "root", path: "/", want: "/" },
  { name: "empty", path: "", want: "" },
  { name: "a name only", path: "a", want: "a" },
];
for (const item of folderNameCases) eq(appState.folderName(item.path), item.want, `folderName: ${item.name}`);

const sameFolderCases = [
  { name: "a closing slash does not matter", a: "/a/b/", b: "/a/b", want: true },
  { name: "other folder", a: "/a/b", b: "/a/c", want: false },
  { name: "the case matters outside Windows", a: "/A", b: "/a", want: false },
];
for (const item of sameFolderCases) eq(appState.sameFolder(item.a, item.b), item.want, `sameFolder: ${item.name}`);

const tabList = [{ path: "/a" }, { path: "" }, { path: "/b" }];
appState.state.tabs = tabList;
const tabOfPathCases = [
  { name: "found", path: "/b", except: null, want: tabList[2] },
  { name: "not there", path: "/x", except: null, want: undefined },
  { name: "the tab itself is left out", path: "/a", except: tabList[0], want: undefined },
  { name: "another tab is not left out", path: "/a", except: tabList[2], want: tabList[0] },
  { name: "a tab without a file never matches", path: "", except: null, want: undefined },
];
for (const item of tabOfPathCases) ok(appState.tabOfPath(item.path, item.except) === item.want, `tabOfPath: ${item.name}`);
appState.state.tabs = [];

eq(pc.plain("&Datei"), "Datei");
eq(pc.plain("Datei"), "Datei");

if (originalNavigator) Object.defineProperty(globalThis, "navigator", originalNavigator);
console.log(`logic: ok (${checks} checks)`);
