// The start view and the window without a file.
import { openPage, same, ok, is, noErrors } from "./lib.mjs";

export default async function (ctx) {
  const h = await openPage(ctx);
  ok(await h.visible("#start"), "start view is shown without folder and file");
  same(await h.tabs(), [], "no tabs");
  ok((await h.calls()).includes("Ready"), "Go is told that the window is ready");
  noErrors(h);
  await h.close();
}
