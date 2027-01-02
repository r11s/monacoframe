// The rendered view of Markdown and SVG files, the switch to the source, and the warning about SVG that holds scripts.
import { openPage, same, ok, is, noErrors } from "./lib.mjs";

const files = {
  "/d/a.md": "# Title\n\nSome *text* here.\n",
  "/d/p.svg": '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="red"/></svg>',
  "/d/bad.svg": '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><script>alert(1)</script><rect width="20" height="20"/></svg>',
  "/d/t.txt": "plain\n",
};
const frameText = h => h.page.evaluate(() => document.getElementById("preview-frame").contentDocument?.body?.innerText ?? "");

export default async function (ctx) {
  // A Markdown file opens in its view; the editor is hidden.
  let h = await openPage(ctx, { files, startFiles: ["/d/a.md"], wait: 1200 });
  ok(await h.visible("#preview"), "the view is shown");
  ok(!(await h.visible("#editor")), "the editor is hidden");
  const text = await frameText(h);
  ok(text.includes("Title") && text.includes("Some text here."), "rendered: " + text);
  ok(await h.visible("#viewmode"), "the button to switch is shown");

  // Ctrl+Shift+V: the source (the editor), and back.
  await h.key("Control+Shift+V", 400);
  ok(await h.visible("#editor") && !(await h.visible("#preview")), "source shown");
  is(await h.shown(), "# Title\n\nSome *text* here.\n");
  // A change in the source is in the view after the switch back.
  await h.type("Zed ");
  await h.key("Control+Shift+V", 700);
  ok((await frameText(h)).includes("Zed # Title") || (await frameText(h)).includes("Zed"), "the change is in the view: " + await frameText(h));
  // The session remembers that the source was shown.
  await h.key("Control+Shift+V", 300);
  await h.page.waitForTimeout(1200);
  ok(JSON.parse((await h.state()).session).tabs[0].source === true, "session: source");
  noErrors(h);
  await h.close();

  // A plain text file has no view and no button.
  h = await openPage(ctx, { files, startFiles: ["/d/t.txt"] });
  ok(!(await h.visible("#preview")) && !(await h.visible("#viewmode")), "no view for text");
  await h.key("Control+Shift+V", 200);
  ok(await h.visible("#editor"), "nothing changes");
  noErrors(h);
  await h.close();

  // View > Show as HTML: the page of a text is made from frontend/templates/code-page.html, read when the window started.
  h = await openPage(ctx, { files, startFiles: ["/d/t.txt"], settings: { language: "en" }, mock: "s.handlers.ShowPage = () => ({});" });
  await h.page.click("#tabs .tab:nth-child(1)", { button: "right" });
  await h.settle(200);
  await h.page.click(".menu-drop.context .menu-item:has-text('Show as HTML')");
  await h.settle(800);
  const shown = (await h.callsFull()).filter(call => call[0] === "ShowPage");
  is(shown.length, 1, "the page went to Go once");
  const page = shown[0][3];
  ok(page.startsWith("<!DOCTYPE html>") && page.includes("<title>t.txt</title>") && page.includes("plain"), "the page of the text: " + page.slice(0, 80));
  ok(!page.includes("{{"), "no place of the template is left");
  noErrors(h);
  await h.close();

  // SVG: a picture in the view; with a script the tab is marked and a message names it.
  h = await openPage(ctx, { files, startFiles: ["/d/p.svg", "/d/bad.svg"], wait: 1200 });
  const tabs = await h.page.evaluate(() => [...document.querySelectorAll("#tabs .tab")].map(e => e.classList.contains("unsafe")));
  same(tabs, [false, true], "only the SVG with a script is marked");
  ok(await h.visible("#message"), "message about the script");
  ok((await h.text("#message")).length > 0);
  await h.click("#tabs .tab:nth-child(1)", 500);
  const picture = await h.page.evaluate(() => { const d = document.getElementById("preview-frame").contentDocument; return d.querySelector("img") ? "img" : d.body.innerHTML.slice(0, 80); });
  is(picture, "img", "the picture is shown as an image");
  noErrors(h);
  await h.close();
}
