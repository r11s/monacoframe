// web-md.js: the script of the page that the web server makes of a Markdown file (web/assets/md.js,
// built by tools/build-markdown.mjs). The text is in the data block "source", which does not run. The
// result is cleaned by DOMPurify as in the preview (frontend/js/preview/markdown.js).
import { render, makeSanitizer } from "../frontend/js/preview/markdown.js";
import { DOMPurify } from "../frontend/vendor/markdown/marked.js";

const out = document.getElementById("out");
const text = JSON.parse(document.getElementById("source").textContent);
out.innerHTML = render(text, makeSanitizer(DOMPurify));

const first = out.querySelector("h1, h2, h3, h4, h5, h6");
if (first && first.textContent) document.title = first.textContent;
if (location.hash) {
  let id = location.hash.slice(1);
  try { id = decodeURIComponent(id); } catch { /* as it is */ }
  const target = document.getElementById(id);
  if (target) target.scrollIntoView();
}
