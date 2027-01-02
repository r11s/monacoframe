// The folder, the file tree, Quick Open and the session that is remembered.
import { openPage, same, ok, is, noErrors } from "./lib.mjs";

const files = {
  "/proj/readme.md": "# Hi\n",
  "/proj/src/main.go": "package main\n",
  "/proj/src/util.go": "package main\n// util\n",
  "/proj/docs/guide.txt": "guide\n",
};
const rows = h => h.page.evaluate(() => [...document.querySelectorAll("#tree .row")].map(e => (e.classList.contains("dir") ? (e.classList.contains("open") ? "- " : "+ ") : "  ") + e.querySelector(".row-name").textContent));

export default async function (ctx) {
  // A folder of the command line fills the tree: folders first, closed.
  let h = await openPage(ctx, { files, startFolder: "/proj" });
  same(await rows(h), ["+ docs", "+ src", "  readme.md"], "tree of the folder");
  is(await h.text("#side-title"), "proj");
  ok(!(await h.visible("#start")), "no start view with a folder");
  is((await h.state()).title, "proj", "title names the folder");
  same((await h.state()).recent, [{ kind: "folder", path: "/proj" }], "folder is noted as recent");

  // Opening a folder in the tree and a file in it.
  await h.page.click("#tree .row:has-text('src')");
  await h.settle(300);
  same(await rows(h), ["+ docs", "- src", "  main.go", "  util.go", "  readme.md"], "src is open");
  await h.page.click("#tree .row:has-text('main.go')");
  await h.settle(300);
  same((await h.tabs()).map(t => t.name), ["main.go"], "file opened from the tree");
  is(await h.shown(), "package main\n");
  is((await h.state()).title, "main.go - proj");
  noErrors(h);
  await h.close();

  // Quick Open finds a file by a part of its path.
  h = await openPage(ctx, { files, startFolder: "/proj" });
  await h.key("Control+p", 300);
  ok(await h.visible("#quick"), "Quick Open is open");
  await h.page.keyboard.type("utgo");
  await h.settle(300);
  const items = await h.page.evaluate(() => [...document.querySelectorAll("#quick-list li")].map(e => e.textContent));
  ok(items.length >= 1 && items[0].includes("util.go"), "util.go first: " + JSON.stringify(items));
  await h.key("Enter", 400);
  same((await h.tabs()).map(t => t.name), ["util.go"], "opened by Quick Open");
  noErrors(h);
  await h.close();

  // The session: tabs, cursor, the active tab and the folder come back; a file that is gone is left out.
  h = await openPage(ctx, { files, session: { version: 1, folder: "/proj", side: { visible: true, width: 260 },
    tabs: [{ path: "/proj/readme.md", line: 1, column: 1 }, { path: "/proj/src/util.go", line: 2, column: 4 }, { path: "/proj/gone.txt", line: 1, column: 1 }],
    active: "/proj/readme.md" } });
  same(await h.tabs(), [{ name: "readme.md", active: true, dirty: false }, { name: "util.go", active: false, dirty: false }], "tabs of the session");
  ok((await h.calls()).filter(name => name === "SetTitle").length <= 3, "the session is built in one go: the title is not set once per tab");
  is(await h.text("#side-title"), "proj");
  noErrors(h);
  // Saved again after a change: opening another tab and waiting for the write.
  await h.click("#tabs .tab:nth-child(2)");
  await h.page.waitForTimeout(1500);
  const saved = JSON.parse((await h.state()).session);
  is(saved.active, "/proj/src/util.go", "the session names the active tab");
  same(saved.tabs.map(t => t.path), ["/proj/readme.md", "/proj/src/util.go"], "gone files are not remembered");
  is(saved.folder, "/proj");
  await h.close();

  // Renaming a folder (F2): the folders that were open inside it stay open under the new name.
  h = await openPage(ctx, { files: { ...files, "/proj/src/deep/x.txt": "x\n" }, startFolder: "/proj" });
  await h.page.click("#tree .row:has-text('src')");
  await h.settle(300);
  await h.page.click("#tree .row:has-text('deep')");
  await h.settle(300);
  same(await rows(h), ["+ docs", "- src", "- deep", "  x.txt", "  main.go", "  util.go", "  readme.md"], "src and deep are open");
  await h.key("ArrowUp", 100); // from deep to src, without closing it
  await h.key("F2", 200);
  await h.key("Control+a", 50);
  await h.page.keyboard.type("lib");
  await h.key("Enter", 500);
  same(await rows(h), ["+ docs", "- lib", "- deep", "  x.txt", "  main.go", "  util.go", "  readme.md"], "lib keeps its open folders");
  is(Object.keys((await h.state()).fs).includes("/proj/lib/deep/x.txt"), true, "the mock moved the files in the folder");
  noErrors(h);
  await h.close();

  // Close Folder closes all tabs, too.
  h = await openPage(ctx, { files, startFolder: "/proj", startFiles: ["/proj/readme.md", "/proj/src/main.go", "/proj/docs/guide.txt"], settings: { language: "en" } });
  same((await h.tabs()).length, 3, "three tabs");
  await h.page.click("#menubar .menu-title:first-child");
  await h.settle(200);
  await h.page.click(".menu-drop .menu-item:has-text('Close Folder')");
  await h.settle(400);
  same(await h.tabs(), [], "Close Folder closes the tabs");
  same(await h.models(), [], "and frees their texts");
  same(await rows(h), [], "and the tree is empty");
  noErrors(h);
  await h.close();

  // Deleting a folder closes the tabs of its files in one go; one with changes stays, without a name.
  h = await openPage(ctx, { files, startFolder: "/proj", startFiles: ["/proj/readme.md", "/proj/src/main.go", "/proj/src/util.go", "/proj/docs/guide.txt"], settings: { language: "en" } });
  await h.click("#tabs .tab:nth-child(2)", 200);
  const titlesBefore = (await h.calls()).filter(name => name === "SetTitle").length;
  await h.page.click("#tree .row:has-text('src')");
  await h.settle(200);
  await h.key("Delete", 300);
  ok(await h.visible("#ask"), "Delete asks");
  await h.click("#ask-buttons button:nth-child(1)", 500);
  same((await h.tabs()).map(x => x.name), ["readme.md", "guide.txt"], "the tabs of the deleted folder are closed");
  is((await h.tabs()).filter(x => x.active).map(x => x.name).join(), "guide.txt", "the next tab that stays is shown");
  const titleCount = (await h.calls()).filter(name => name === "SetTitle").length - titlesBefore;
  ok(titleCount <= 1, `the title is set once for all tabs: ${titleCount}`);
  noErrors(h);
  await h.close();

  h = await openPage(ctx, { files, startFolder: "/proj", startFiles: ["/proj/readme.md", "/proj/src/main.go", "/proj/src/util.go"], settings: { language: "en" } });
  await h.type("X"); // util.go is shown: changes
  await h.page.click("#tree .row:has-text('src')");
  await h.settle(200);
  await h.key("Delete", 300);
  await h.click("#ask-buttons button:nth-child(1)", 500);
  same(await h.tabs(), [{ name: "readme.md", active: false, dirty: false }, { name: "util.go", active: true, dirty: true }], "a tab with changes stays");
  noErrors(h);
  await h.close();

  // The folder dialog, and closing the folder.
  h = await openPage(ctx, { files, mock: "s.dialogFolder = '/proj';" });
  await h.click("#start-folder", 400);
  same(await rows(h), ["+ docs", "+ src", "  readme.md"], "folder from the dialog");
  noErrors(h);
  await h.close();
}
