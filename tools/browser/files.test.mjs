// Files and tabs: opening from the command line and the dialog, editing, saving, the question about unsaved changes.
import { openPage, same, ok, is, noErrors } from "./lib.mjs";

const files = { "/work/a.txt": "alpha\n", "/work/b.json": '{"b":1}\n', "/work/c.md": "# C\n" };

export default async function (ctx) {
  // Files of the command line: one tab each, the last one is shown.
  let h = await openPage(ctx, { files, startFiles: ["/work/a.txt", "/work/b.json"] });
  same(await h.tabs(), [{ name: "a.txt", active: false, dirty: false }, { name: "b.json", active: true, dirty: false }], "tabs");
  is(await h.shown(), '{"b":1}\n', "the last file is shown");
  is(await h.text("#language"), "json", "language of the file");
  is(await h.text("#encoding"), "UTF-8");
  ok(!(await h.visible("#start")), "no start view with a file");

  // Switching by click and by Ctrl+Tab.
  await h.click("#tabs .tab:nth-child(1)");
  is(await h.shown(), "alpha\n");
  is((await h.state()).title, "a.txt");
  await h.key("Control+PageDown");
  is(await h.shown(), '{"b":1}\n', "Ctrl+PageDown: next tab");
  await h.key("Control+PageUp");
  is(await h.shown(), "alpha\n", "Ctrl+PageUp: previous tab");

  // Editing makes the tab dirty; saving writes the text with the stamp of the read.
  await h.type("X");
  same((await h.tabs()).map(t => t.dirty), [true, false], "dirty after typing");
  ok((await h.state()).title.startsWith("● "), "title with the dirty mark");
  await h.key("Control+s", 300);
  const state = await h.state();
  is(state.fs["/work/a.txt"], "Xalpha\n", "file written");
  same(state.saved, [{ path: "/work/a.txt", text: "Xalpha\n", bom: false }]);
  const save = (await h.callsFull()).find(c => c[0] === "Save");
  is(save[4], await h.page.evaluate("__s.stampOf('alpha\\n')"), "Save gets the stamp of the read");
  same((await h.tabs()).map(t => t.dirty), [false, false], "clean after saving");

  // The file changed behind our back: the question, then overwrite.
  await h.page.evaluate("__s.fs['/work/a.txt'] = 'other'");
  await h.type("Y");
  await h.key("Control+s", 300);
  ok(await h.visible("#ask"), "question: the file was changed");
  const buttons = await h.page.evaluate(() => [...document.querySelectorAll("#ask-buttons button")].length);
  is(buttons, 3, "overwrite, save as, cancel");
  await h.click("#ask-buttons button:nth-child(1)", 300);
  is((await h.state()).fs["/work/a.txt"], "YXalpha\n", "overwritten");

  // Closing a changed tab asks; "No" discards, "Cancel" keeps it.
  await h.type("Z");
  await h.key("Control+w", 200);
  ok(await h.visible("#ask"), "question about unsaved changes");
  await h.click("#ask-buttons button:nth-child(3)", 200);
  is((await h.tabs()).length, 2, "cancel keeps the tab");
  await h.key("Control+w", 200);
  await h.click("#ask-buttons button:nth-child(2)", 300);
  same((await h.tabs()).map(t => t.name), ["b.json"], "closed without saving");
  is((await h.state()).fs["/work/a.txt"], "YXalpha\n", "nothing written");

  // "Yes" saves, then closes.
  await h.type("Q");
  await h.key("Control+w", 200);
  await h.click("#ask-buttons button:nth-child(1)", 300);
  same(await h.tabs(), [], "last tab closed");
  is((await h.state()).fs["/work/b.json"], 'Q{"b":1}\n');
  ok(await h.visible("#start"), "start view again");
  noErrors(h);
  await h.close();

  // New tab, Save As.
  h = await openPage(ctx, { files, mock: "s.saveAsPath = '/work/new.txt';" });
  await h.key("Control+n", 200);
  same(await h.tabs(), [{ name: "Untitled", active: true, dirty: false }], "new tab");
  await h.type("hello");
  await h.key("Control+s", 300);
  same((await h.tabs()).map(t => t.name), ["new.txt"], "Save As gave the name");
  is((await h.state()).fs["/work/new.txt"], "hello");
  noErrors(h);
  await h.close();

  // The dialog "Open" and a file that is not there.
  h = await openPage(ctx, { files, mock: "s.dialogFile = '/work/c.md';" });
  await h.key("Control+o", 300);
  same((await h.tabs()).map(t => t.name), ["c.md"], "opened by the dialog");
  await h.page.evaluate("__s.dialogFile = '/work/gone.txt'");
  await h.key("Control+o", 300);
  same((await h.tabs()).map(t => t.name), ["c.md"], "no tab for a missing file");
  ok(await h.visible("#message"), "message for the error");
  noErrors(h);
  await h.close();
}
