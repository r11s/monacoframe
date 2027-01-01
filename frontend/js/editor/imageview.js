// imageview.js: shows a picture in the place of the editor. A click switches between "fit"
// (all of the picture in the window, never larger than it is) and its real size (the window scrolls).
// tabs.js knows when a tab with a picture is shown.

import { toBlob, typeName, sizeText } from "./picture.js";

const view = document.getElementById("image");
const img = document.getElementById("image-img");
let shown = null;

// make(result): the picture of a tab, from the answer of Go (image: base64, mime).
// { url, mime, type, size, width, height }: width and height are known when the picture is decoded;
// `loaded` is told then.
export function make(result, loaded) {
  const blob = toBlob(result.image, result.mime);
  const picture = { url: URL.createObjectURL(blob), mime: result.mime, type: typeName(result.mime), size: blob.size, width: 0, height: 0, name: result.name };
  const probe = new Image();
  function onLoad() {
    picture.width = probe.naturalWidth;
    picture.height = probe.naturalHeight;
    loaded(picture, true);
  }
  function onError() {
    loaded(picture, false);
  }
  probe.onload = onLoad;
  probe.onerror = onError;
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
  if (img.getAttribute("src") !== picture.url) {
    view.classList.remove("actual");
    view.scrollTo(0, 0);
    img.src = picture.url;
  }
}

// The status bar: "PNG", "800 × 600", "12.5 KB".
export function info(picture) {
  return {
    type: picture.type,
    dimensions: picture.width ? `${picture.width} × ${picture.height}` : "",
    size: sizeText(picture.size),
  };
}

function toggleActual() {
  view.classList.toggle("actual");
}
img.addEventListener("click", toggleActual);
