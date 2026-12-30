// Closing the window: Go asks, the page decides (unsaved changes, one question for all).
import { openPage, same, ok, is, noErrors } from "./lib.mjs";

const files = { "/w/a.txt": "a\n", "/w/b.txt": "b\n" };
const buttons = h => h.page.evaluate(() => [...document.querySelectorAll("#ask-buttons button")].map(e => e.textContent));

export default async function (ctx) {
  // Nothing changed: one question whether to quit; "Cancel" keeps the window.
  let h = await openPage(ctx, { files, startFiles: ["/w/a.txt"] });
  await h.emit("app:closing", "w1");
  ok(await h.visible("#ask"), "asks before quitting");
  is((await buttons(h)).length, 2, "quit, cancel");
  await h.click("#ask-buttons button:nth-child(2)");
  is((await h.state()).closed, 0, "cancel: the window stays");
  ok((await h.calls()).includes("CancelClose"), "Go is told about the cancel");
  // The same event for another window is not ours.
  await h.emit("app:closing", "w2");
  ok(!(await h.visible("#ask")), "event of another window is ignored");
  // Quit: the session is written, then Go closes the window.
  await h.emit("app:closing", "w1");
  await h.click("#ask-buttons button:nth-child(1)", 300);
  is((await h.state()).closed, 1, "closed");
  ok((await h.state()).session.includes("/w/a.txt"), "session written before closing");
  noErrors(h);
  await h.close();

  // Unsaved changes in two files: one question that names them; "Save All" writes both.
  h = await openPage(ctx, { files, startFiles: ["/w/a.txt", "/w/b.txt"] });
  await h.type("1");
  await h.click("#tabs .tab:nth-child(1)");
  await h.type("2");
  await h.emit("app:closing", "w1");
  const text = await h.text("#ask-text");
  ok(text.includes("a.txt") && text.includes("b.txt"), "both files are named: " + text);
  await h.click("#ask-buttons button:nth-child(1)", 500);
  const state = await h.state();
  is(state.fs["/w/a.txt"], "2a\n");
  is(state.fs["/w/b.txt"], "1b\n");
  is(state.closed, 1, "closed after saving");
  await h.close();

  // "Don't save" closes without writing; "Cancel" does nothing.
  h = await openPage(ctx, { files, startFiles: ["/w/a.txt"] });
  await h.type("x");
  await h.emit("app:closing", "w1");
  await h.click("#ask-buttons button:nth-child(3)");
  is((await h.state()).closed, 0, "cancel");
  await h.emit("app:closing", "w1");
  await h.click("#ask-buttons button:nth-child(2)", 300);
  const after = await h.state();
  is(after.closed, 1, "closed");
  is(after.fs["/w/a.txt"], "a\n", "not written");
  await h.close();
}
