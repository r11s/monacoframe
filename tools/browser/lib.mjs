// Helpers of the browser tests: a small web server for frontend/, the page with the stand-in for Wails, and checks.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.join(here, "..", "..", "frontend");
const mock = await readFile(path.join(here, "mock-wails.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".ttf": "font/ttf", ".md": "text/markdown" };

// serve starts the web server for frontend/ on a free port.
export async function serve() {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const file = path.join(frontend, path.normalize(decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname)));
    if (!file.startsWith(frontend)) { res.writeHead(403).end(); return; }
    try {
      const data = await readFile(file);
      res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" }).end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}

// A page with the window of MonacoFrame. options: width, height, scheme, lang, files ({ path: text }), startFiles, startFolder,
// settings (object), session (object), mock (JavaScript that is added to mock-wails.js: it can change s before the window starts),
// wait (ms after loading).
export async function openPage(ctx, options = {}) {
  const { browser, base } = ctx;
  const context = await browser.newContext({
    viewport: { width: options.width || 1100, height: options.height || 720 },
    locale: options.lang || "en-US",
    // The tests use "/" paths and the keys of Linux, whatever system they run on (isWindows in state.js reads the user agent).
    userAgent: options.userAgent || "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
    colorScheme: options.scheme || "light",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  const setup = [
    options.files && `s.fs = ${JSON.stringify(options.files)};`,
    options.startFiles && `s.startFiles = ${JSON.stringify(options.startFiles)};`,
    options.startFolder && `s.startFolder = ${JSON.stringify(options.startFolder)};`,
    options.settings && `s.settings = ${JSON.stringify(JSON.stringify(options.settings))};`,
    options.session && `s.session = ${JSON.stringify(JSON.stringify(options.session))};`,
    options.mock || "",
  ].filter(Boolean).join("\n");
  await page.route("**/wails/runtime.js", route => route.fulfill({ contentType: "text/javascript", body: mock + "\n" + setup }));
  await page.goto(base);
  await page.waitForTimeout(options.wait ?? 900);
  const h = {
    page, errors, context,
    text: selector => page.evaluate(s => document.querySelector(s)?.textContent, selector),
    visible: selector => page.evaluate(s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, selector),
    calls: () => page.evaluate("__s.calls.map(c => c[0])"),
    callsFull: () => page.evaluate("__s.calls"),
    state: () => page.evaluate("({ fs: __s.fs, saved: __s.saved, session: __s.session, settings: __s.settings, title: __s.title, closed: __s.closed, recent: __s.recent })"),
    // the tab bar as text: "name", "● name" is not used; the classes tell: active, dirty
    tabs: () => page.evaluate(() => [...document.querySelectorAll("#tabs .tab")].map(e => ({
      name: e.querySelector(".tab-name").textContent, active: e.classList.contains("active"), dirty: e.classList.contains("dirty"),
    }))),
    // the texts of the models of Monaco (the open files), in the order they were made
    models: () => page.evaluate(async () => { const m = (await import("/vendor/monaco/monaco.js")).default; return m.editor.getModels().map(x => x.getValue()); }),
    // the text of the model that the editor shows
    shown: () => page.evaluate(async () => { const m = (await import("/vendor/monaco/monaco.js")).default; return m.editor.getEditors()[0]?.getModel()?.getValue() ?? null; }),
    emit: async (name, data) => { await page.evaluate(([n, d]) => window.__emit(n, d), [name, data]); await page.waitForTimeout(150); },
    click: async (selector, wait = 150) => { await page.click(selector); await page.waitForTimeout(wait); },
    // types at the start of the text of the editor (the focus goes to it first)
    type: async text => { await page.click("#editor .monaco-editor .view-lines"); await page.keyboard.press("Control+Home"); await page.keyboard.type(text); await page.waitForTimeout(150); },
    key: async (keys, wait = 150) => { await page.keyboard.press(keys); await page.waitForTimeout(wait); },
    settle: (ms = 150) => page.waitForTimeout(ms),
    close: () => context.close(),
  };
  return h;
}

// Two lists are equal, with the message that names the place of the check.
export const same = (actual, expected, message) => assert.deepEqual(actual, expected, message);
export const ok = (value, message) => assert.ok(value, message);
export const is = (actual, expected, message) => assert.equal(actual, expected, message);
export const noErrors = h => assert.deepEqual(h.errors, [], "errors in the page");
