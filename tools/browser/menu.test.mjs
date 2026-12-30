// The menu bar: the menus, Alt keys and the commands of File.
import { openPage, same, ok, is, noErrors } from "./lib.mjs";

const files = { "/m/a.txt": "a\n" };
const titles = h => h.page.evaluate(() => [...document.querySelectorAll("#menubar .menu-title")].map(e => e.textContent));
const items = h => h.page.evaluate(() => [...document.querySelectorAll(".menu-drop .menu-item")].map(e => e.querySelector(".menu-label")?.textContent ?? e.textContent));

export default async function (ctx) {
  const h = await openPage(ctx, { files, startFiles: ["/m/a.txt"], settings: { language: "en" }, mock: "s.dialogFile = '/m/a.txt';" });
  const names = await titles(h);
  ok(names.length >= 4, "menus: " + names);
  ok(names.includes("File") && names.includes("Edit") && names.includes("View") && names.includes("Help"), "the usual menus: " + names);

  // Open the File menu by click; its entries are there; Esc closes it.
  await h.page.click("#menubar .menu-title:first-child");
  await h.settle(200);
  const file = await items(h);
  ok(file.length > 5, "File has entries: " + file);
  ok(file.some(x => /Save/.test(x)) && file.some(x => /Quit|Exit/.test(x)), "Save and Quit: " + file);
  await h.key("Escape", 200);
  is((await items(h)).length, 0, "closed by Esc");

  // File > New File makes a tab.
  await h.page.click("#menubar .menu-title:first-child");
  await h.settle(150);
  await h.page.click(".menu-drop .menu-item:has-text('New File')");
  await h.settle(300);
  same((await h.tabs()).map(t => t.name), ["a.txt", "Untitled"], "File > New File");
  noErrors(h);
  await h.close();
}
