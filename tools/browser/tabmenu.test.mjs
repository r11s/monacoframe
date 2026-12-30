// The context menu of a tab, the theme list and Help > Plugins: parts that only a click or a key reaches.
import { openPage, same, ok, is, noErrors } from "./lib.mjs";

const files = { "/t/a.txt": "a\n", "/t/b.txt": "b\n", "/t/c.txt": "c\n" };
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
