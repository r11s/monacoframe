// Tests of the window in a real browser (Chromium): node tools/browser/run.mjs [part of a file name]
// They need Playwright, which is not part of the normal tests:  npm install   and   npx playwright install chromium
// Each *.test.mjs here exports a function (ctx) that opens pages with openPage() and checks what the window shows.
// Wails is not there: mock-wails.js answers the calls of frontend/js/backend.js.
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { serve } from "./lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
let chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  console.error("Playwright is not installed. Run:  npm install  and  npx playwright install chromium");
  process.exit(2);
}

const only = process.argv[2] || "";
const files = readdirSync(here).filter(name => name.endsWith(".test.mjs") && name.includes(only)).sort();
const server = await serve();
const browser = await chromium.launch();
const ctx = { browser, base: server.url };
// The files run side by side (each has its own pages); the report comes in the order of the names.
const results = new Array(files.length);
let next = 0;
async function worker() {
  while (next < files.length) {
    const i = next++;
    const began = Date.now();
    try {
      const test = (await import(pathToFileURL(path.join(here, files[i])))).default;
      await test(ctx);
      results[i] = { ok: true, text: `ok    ${files[i]} (${Date.now() - began} ms)` };
    } catch (e) {
      results[i] = { ok: false, text: `FAIL  ${files[i]}\n${String(e.stack || e).split("\n").slice(0, 12).join("\n")}` };
    }
  }
}
await Promise.all(Array.from({ length: Math.min(4, files.length) }, worker));
let failed = 0;
for (const r of results) {
  console.log(r.text);
  if (!r.ok) failed++;
}
await browser.close();
server.close();
console.log(failed ? `browser tests: ${failed} of ${files.length} files failed` : `browser tests: ok (${files.length} files)`);
process.exit(failed ? 1 : 0);
