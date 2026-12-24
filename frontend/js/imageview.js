// imageview.js: shows a picture in the place of the editor. A click switches between "fit"
// (all of the picture in the window, never larger than it is) and its real size (the window scrolls).
// app.js knows when a tab with a picture is shown.

import { toBlob, typeName, sizeText } from "./picture.js";

const view = document.getElementById("image");
const img = document.getElementById("image-img");
let shown = null;

// make(result): the picture of a tab, from the answer of Go (image: base64, mime).
// { url, mime, type, size, width, height }: width and height are known when the picture is decoded;
// `loaded` is told then.
export function make(result, loaded) {
  const blob = toBlob(result.image, result.mime);
  // SVG is a vector picture: it fills the window, whatever size it declares, and it has no size in pixels.
  const picture = { url: URL.createObjectURL(blob), mime: result.mime, type: typeName(result.mime), size: blob.size, width: 0, height: 0, name: result.name, vector: result.mime === "image/svg+xml" };
  const probe = new Image();
  probe.onload = () => {
    picture.width = probe.naturalWidth;
    picture.height = probe.naturalHeight;
    loaded(picture, true);
  };
  probe.onerror = () => loaded(picture, false);
  probe.src = picture.url;
  return picture;
}

// release gives the memory of a picture back (its tab is closed).
export function release(picture) {
  if (shown === picture) show(null);
  URL.revokeObjectURL(picture.url);
}

// show(picture) puts it into the window, show(null) hides the window.
export function show(picture) {
  shown = picture;
  view.hidden = !picture;
  if (!picture) {
    img.removeAttribute("src");
    return;
  }
  img.alt = picture.name;
  view.classList.toggle("vector", picture.vector === true);
  if (img.getAttribute("src") !== picture.url) {
    view.classList.remove("actual");
    view.scrollTo(0, 0);
    img.src = picture.url;
  }
}

// The status bar: "PNG", "800 × 600", "12.5 KB".
export const info = picture => ({
  type: picture.type,
  dimensions: picture.width && !picture.vector ? `${picture.width} × ${picture.height}` : "",
  size: sizeText(picture.size),
});

img.addEventListener("click", () => {
  if (!shown || !shown.vector) view.classList.toggle("actual"); // a vector picture has no real size
});
