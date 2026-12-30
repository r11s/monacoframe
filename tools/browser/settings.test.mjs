// The settings: they are applied at once, kept after a pause, and the language changes the texts.
import { openPage, same, ok, is, noErrors } from "./lib.mjs";

const files = { "/s/a.txt": "one\ntwo\n" };

export default async function (ctx) {
  // Stored settings are used: dark look, German texts.
  let h = await openPage(ctx, { files, settings: { theme: "dark", language: "de", fontSize: 18 } });
  is(await h.page.evaluate("document.documentElement.dataset.theme"), "dark");
  is(await h.text("#start-new"), "Neue Datei", "German texts: " + await h.text("#start-new"));
  is(await h.page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--editor-font-size')"), "18px");
  noErrors(h);
  await h.close();

  // A damaged file gives the defaults.
  h = await openPage(ctx, { files, mock: "s.settings = '{ not json';" });
  is(await h.page.evaluate("document.documentElement.dataset.theme"), "light");
  noErrors(h);
  await h.close();

  // Ctrl+Plus makes the font bigger and the settings are saved after a pause.
  h = await openPage(ctx, { files, startFiles: ["/s/a.txt"], settings: { language: "en" } });
  await h.key("Control+=", 200);
  is(await h.page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--editor-font-size')"), "15px", "14 -> 15");
  await h.page.waitForTimeout(900);
  is(JSON.parse((await h.state()).settings).fontSize, 15, "saved");
  await h.key("Control+0", 200);
  is(await h.page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--editor-font-size')"), "14px", "back to the default");

  // Ctrl+, opens the page of the settings, with a tab of its own; Ctrl+W closes it, the file stays.
  await h.key("Control+,", 400);
  ok(await h.visible("#settings"), "settings page");
  ok(!(await h.visible("#editor")), "it covers the editor");
  is((await h.tabs()).length, 2, "the settings page has a tab of its own, after the file");
  await h.key("Control+w", 300);
  ok(!(await h.visible("#settings")), "closed");
  is((await h.tabs()).length, 1, "its tab is gone");
  is(await h.shown(), "one\ntwo\n", "the file is still there");
  noErrors(h);
  await h.close();

  // Another window changed the settings: the event makes this window read them.
  h = await openPage(ctx, { files, settings: { theme: "light" } });
  await h.page.evaluate(`__s.settings = ${JSON.stringify(JSON.stringify({ theme: "dark" }))}`);
  await h.emit("settings:changed", null);
  is(await h.page.evaluate("document.documentElement.dataset.theme"), "dark", "adopted");
  noErrors(h);
  await h.close();
}
