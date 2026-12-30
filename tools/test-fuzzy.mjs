// Tests of frontend/js/ui/fuzzy.js:  node tools/test-fuzzy.mjs
import assert from "node:assert/strict";
import { match, search } from "../frontend/js/ui/fuzzy.js";

const files = [
  "README.md", "controller.go", "model.go", "model_test.go", "main.go", "session.go", "settings.go",
  "frontend/index.html", "frontend/style.css", "frontend/js/app.js", "frontend/js/backend.js",
  "frontend/js/editor/view.js", "frontend/js/settings/settings.js", "frontend/js/ui/quickopen.js",
  "frontend/vendor/monaco/monaco.js", "icon/monacoframe.png", "tools/build-monaco.mjs",
];
const top = (q, n = 1) => search(q, files, n).map(r => r.path);

// No match, case, spaces
assert.equal(match("xyz", "model.go"), null);
assert.equal(match("MODEL", "model.go") !== null, true);
assert.equal(match("m o d", "model.go") !== null, true);
assert.equal(match("", "anything").score, 0);
assert.equal(match("og", "go.mod"), null, "the order of the letters counts");

// The name beats the folders
assert.deepEqual(top("ctrl"), ["controller.go"]);
assert.deepEqual(top("model"), ["model.go"]);
assert.deepEqual(top("model_t"), ["model_test.go"]);
assert.deepEqual(top("app"), ["frontend/js/app.js"]);
assert.deepEqual(top("fjs", 3).includes("frontend/js/app.js"), true);
assert.deepEqual(top("settings"), ["settings.go"]);
assert.deepEqual(top("quick"), ["frontend/js/ui/quickopen.js"]);
assert.deepEqual(top("readme"), ["README.md"]);
assert.deepEqual(top("style"), ["frontend/style.css"]);
assert.deepEqual(top("view"), ["frontend/js/editor/view.js"]);
assert.deepEqual(top("mf"), ["icon/monacoframe.png"]);

// A folder in the query narrows down
assert.deepEqual(top("js/set"), ["frontend/js/settings/settings.js"]);
assert.deepEqual(top("go/set"), []);

// Highlighted letters are really the letters of the query
const m = match("ctl", "controller.go");
assert.equal(m.indexes.map(i => "controller.go"[i]).join(""), "ctl");

// Equal scores keep the order of the list
assert.deepEqual(search("a", ["a1", "a2", "a3"], 10).map(r => r.path), ["a1", "a2", "a3"]);

// The limit
assert.equal(search("o", files, 3).length, 3);

// 20000 files stay fast
const many = Array.from({ length: 20000 }, (_, i) => `src/module${i % 97}/component_${i}/index.ts`);
const t0 = performance.now();
search("mod5 comp12", many, 50);
const ms = performance.now() - t0;
console.log(`20000 files: ${ms.toFixed(0)} ms`);
assert.ok(ms < 400, "too slow: " + ms);
console.log("fuzzy: ok");
