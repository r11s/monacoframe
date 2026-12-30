// vim-worker.js: the Web Worker of the Vim coloring (colorizer.js of the plugin sends it the text and gets the
// tokens back, so that typing is never held up by the engine). Bundled by tools/build-vim.mjs
// into optional-plugins/vim-syntax/worker.js.
import { makeColorer } from "./vim-colorer.js";

const colorer = makeColorer(new URL("./", self.location.href));

// One job: { id, text, type, scheme, background, colored, doc }. The answer: { id, list } (the list
// is null where there are no rules) or { id, error }.
self.onmessage = async ({ data }) => {
  if (data.drop !== undefined) { colorer.drop(data.drop); return; } // { drop: doc }: the text is gone
  try {
    const list = await colorer.list(data.text, data.type, data.scheme, data.background, data.colored, data.doc);
    self.postMessage({ id: data.id, list }, list ? [list.buffer] : []);
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error && error.message || error) });
  }
};
