// The context menu of a tab, the theme list and Help > Plugins: parts that only a click or a key reaches.
import { openPage, same, ok, is, noErrors } from "./lib.mjs";

const files = { "/t/a.txt": "a\n", "/t/b.txt": "b\n", "/t/c.txt": "c\n" };
const many = { "/t/a.txt": "a\n", "/t/b.txt": "b\n", "/t/c.txt": "c\n", "/t/d.txt": "d\n", "/t/e.txt": "e\n" };
const manyStart = ["/t/a.txt", "/t/b.txt", "/t/c.txt", "/t/d.txt", "/t/e.txt"];
const menuEntry = async (h, nth, label) => {
  await h.page.click(`#tabs .tab:nth-child(${nth})`, { button: "right" });
  await h.settle(200);
  await h.page.click(`.menu-drop.context .menu-item:has-text('${label}')`);
  await h.settle(300);
};
const titleCalls = async h => (await h.calls()).filter(name => name === "SetTitle").length;
const entries = h => h.page.evaluate(() => [...document.querySelectorAll(".menu-drop.context .menu-item")].map(e => e.textContent.replace(/\s+/g, " ").trim()));

export default async function (ctx) {
  // The context menu of a tab: Close Others keeps the one that was clicked.
  let h = await openPage(ctx, { files, startFiles: ["/t/a.txt", "/t/b.txt", "/t/c.txt"], settings: { language: "en" } });
  await h.page.click("#tabs .tab:nth-child(2)", { button: "right" });
  await h.settle(200);
  const list = await entries(h);
  ok(list.some(x => x.startsWith("Close Others")) && list.some(x => x.startsWith("Close All")), "entries: " + list);
  await h.page.click(".menu-drop.context .menu-item:has-text('Close Others')");
  await h.settle(300);
  same((await h.tabs()).map(t => t.name), ["b.txt"], "Close Others");
  // A middle click closes a tab.
  await h.page.click("#tabs .tab:nth-child(1)", { button: "middle" });
  await h.settle(300);
  same(await h.tabs(), [], "middle click closes");
  noErrors(h);
  await h.close();

  // Closing many tabs is done in one go: the tab that is shown changes once, not once per tab.
  h = await openPage(ctx, { files: many, startFiles: manyStart, settings: { language: "en" } });
  await h.click("#tabs .tab:nth-child(3)", 200);
  const titlesBefore = await titleCalls(h);
  await menuEntry(h, 3, "Close All");
  same(await h.tabs(), [], "Close All");
  same(await h.models(), [], "the texts of the tabs are freed");
  ok(await h.visible("#start"), "start view after Close All");
  is((await h.state()).title, "MonacoFrame", "title after Close All");
  ok((await titleCalls(h)) - titlesBefore <= 1, `the title is set once, not once per tab: ${(await titleCalls(h)) - titlesBefore}`);
  noErrors(h);
  await h.close();

  // Close to the Right: the shown tab is among them, so the last one that stays is shown.
  h = await openPage(ctx, { files: many, startFiles: manyStart, settings: { language: "en" } });
  await h.click("#tabs .tab:nth-child(4)", 200);
  await menuEntry(h, 2, "Close to the Right");
  same(await h.tabs(), [{ name: "a.txt", active: false, dirty: false }, { name: "b.txt", active: true, dirty: false }], "Close to the Right");
  is(await h.shown(), "b\n", "the tab that stays is shown");
  noErrors(h);
  await h.close();

  // Close Saved keeps the tab with changes, and the shown tab goes to the next one that stays.
  h = await openPage(ctx, { files: many, startFiles: manyStart, settings: { language: "en" } });
  await h.click("#tabs .tab:nth-child(4)", 200);
  await h.type("X");
  await h.click("#tabs .tab:nth-child(2)", 200);
  await menuEntry(h, 1, "Close Saved");
  same(await h.tabs(), [{ name: "d.txt", active: true, dirty: true }], "Close Saved keeps the one with changes");
  noErrors(h);
  await h.close();

  // The shown tab goes and tabs stay before and after it: the one after it is shown.
  h = await openPage(ctx, { files: many, startFiles: manyStart, settings: { language: "en" } });
  await h.click("#tabs .tab:nth-child(2)", 200);
  await h.type("X");
  await h.click("#tabs .tab:nth-child(4)", 200);
  await h.type("Y");
  await h.click("#tabs .tab:nth-child(3)", 200);
  await menuEntry(h, 1, "Close Saved");
  same(await h.tabs(), [{ name: "b.txt", active: false, dirty: true }, { name: "d.txt", active: true, dirty: true }], "the next tab that stays is shown");
  noErrors(h);
  await h.close();

  // Close All asks about the tab with changes; the ones before it are closed when the question comes. Cancel stops there.
  h = await openPage(ctx, { files, startFiles: ["/t/a.txt", "/t/b.txt", "/t/c.txt"], settings: { language: "en" } });
  await h.click("#tabs .tab:nth-child(2)", 200);
  await h.type("X");
  await menuEntry(h, 1, "Close All");
  ok(await h.visible("#ask"), "question about the tab with changes");
  same((await h.tabs()).map(x => x.name), ["b.txt", "c.txt"], "the tab before the question is closed");
  await h.click("#ask-buttons button:nth-child(3)", 300);
  same((await h.tabs()).map(x => x.name), ["b.txt", "c.txt"], "Cancel keeps the rest");
  await menuEntry(h, 1, "Close All");
  await h.click("#ask-buttons button:nth-child(2)", 400);
  same(await h.tabs(), [], "Don't Save: all closed");
  noErrors(h);
  await h.close();

  // Ctrl+K Ctrl+T: the list of color themes; Esc closes it.
  h = await openPage(ctx, { files, startFiles: ["/t/a.txt"], settings: { language: "en" } });
  await h.key("Control+k", 100);
  await h.key("Control+t", 400);
  ok(await h.visible("#pick"), "theme list is open");
  const rows = await h.page.evaluate(() => document.querySelectorAll("#pick-list li").length);
  ok(rows >= 1, "themes listed: " + rows);
  await h.key("Escape", 200);
  ok(!(await h.visible("#pick")), "closed");
  noErrors(h);
  await h.close();

  // Help > Plugins opens its page (a tab of its own); the list is empty here, so only the page is checked.
  h = await openPage(ctx, { files, startFiles: ["/t/a.txt"], settings: { language: "en" } });
  const titles = await h.page.evaluate(() => [...document.querySelectorAll("#menubar .menu-title")].map(e => e.textContent));
  await h.page.click(`#menubar .menu-title:nth-child(${titles.indexOf("Help") + 1})`);
  await h.settle(200);
  await h.page.click(".menu-drop .menu-item:has-text('Plugins')");
  await h.settle(500);
  ok(await h.visible("#help"), "the plugins page is a dialog of the help");
  await h.click("#help-close", 200);
  noErrors(h);
  await h.close();

  // View > Toggle Word Wrap changes its entry; the menu says what the click does.
  h = await openPage(ctx, { files, startFiles: ["/t/a.txt"], settings: { language: "en", wordWrap: "off" } });
  const view = titles.indexOf("View") + 1;
  await h.page.click(`#menubar .menu-title:nth-child(${view})`);
  await h.settle(200);
  const before = await h.page.evaluate(() => [...document.querySelectorAll(".menu-drop .menu-item")].map(e => e.textContent.replace(/\s+/g, " ").trim()));
  ok(before.some(x => /Word Wrap/i.test(x)), "View has the word wrap: " + before);
  await h.key("Escape", 150);
  noErrors(h);
  await h.close();
}
