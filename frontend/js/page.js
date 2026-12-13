// page.js: makes a page ready for the preview. The text of an HTML file, or the HTML that markdown.js made, may
// come from anywhere, so nothing in it may run, load or call anything. Several things see to that, each on its
// own:
//   - The frame of the preview has no "allow-scripts" (index.html): no script runs in it and no form can be sent.
//   - The page gets a Content-Security-Policy that permits only what is written into the page itself: styles,
//     and images and fonts as data.
//   - What would load or lead somewhere is taken out here. Style sheets, images and fonts beside the file are
//     read by Go (page.go) and put into the page; a link keeps its address in data-href and is handled by
//     preview.js; pictures from the web are replaced by their description.
//   - Go gives out only files in the opened folder or beside the page (page.go).

// Only this may be in the page (with options.remote, pictures from the web as well).
const policy = images => `default-src 'none'; style-src 'unsafe-inline'; img-src ${images}; font-src data:`;
// At most this many files are read for one page.
const maxResources = 200;
// Removed together with their content.
const removed = "script, base, meta[http-equiv], iframe, frame, frameset, object, embed, applet, portal, "
  + 'link:not([rel~="stylesheet" i])';
// Attributes that lead somewhere or load something.
const leading = ["href", "xlink:href", "action", "formaction", "ping", "background",
  "srcset", "imagesrcset", "src", "poster", "data"];

// A file beside the page, not an address of its own.
export const isLocal = ref => !!ref && !/^\s*([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref);

// url(…) and @import in style sheets.
const imports = /@import\s+(?:url\(\s*)?(["']?)([^"')\s;]+)\1\s*\)?([^;]*);/gi;
const urls = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]*))\s*\)/gi;

// Replaces every match with the result of an async function.
async function replace(text, pattern, run) {
  const parts = [];
  let end = 0;
  for (const match of text.matchAll(pattern)) {
    parts.push(text.slice(end, match.index), await run(match));
    end = match.index + match[0].length;
  }
  parts.push(text.slice(end));
  return parts.join("");
}

// prepare turns the text of a page (its file: path, "" if it has no name yet) into the page that is shown.
// resource(doc, base, ref) reads a file: { path, type, data } or null. imageText(description) is the text
// for a picture that is not loaded. options.remote: pictures from the web (http, https) stay in the page
// and may load: for the pages that are made to be printed in the browser, not for the preview.
export async function prepare(text, path, resource, imageText = description => description, options = {}) {
  const remote = options.remote === true;
  let left = maxResources;
  const cache = new Map();
  function read(base, ref) {
    if (!path || !isLocal(ref)) return null;
    const key = base + "\n" + ref;
    if (!cache.has(key)) {
      if (left-- <= 0) return null;
      cache.set(key, resource(path, base, ref).catch(() => null));
    }
    return cache.get(key);
  }
  // An image or font as address with its content, "" if there is none.
  async function dataURL(base, ref) {
    if (/^\s*data:/i.test(ref || "")) return /^\s*data:(image|font)\//i.test(ref) ? ref.trim() : "";
    const file = await read(base, ref);
    return file ? `data:${file.type};base64,${file.data || ""}` : "";
  }
  const decode = data => new TextDecoder().decode(Uint8Array.from(atob(data || ""), c => c.charCodeAt(0)));

  // The text of a style sheet that is the file base, or part of it.
  async function styles(css, base, depth) {
    css = await replace(css, imports, async ([, , ref, media]) => {
      const file = depth < 5 ? await read(base, ref) : null;
      if (!file) return "";
      const inner = await styles(decode(file.data), file.path, depth + 1);
      return media.trim() ? `@media ${media.trim()} {\n${inner}\n}` : inner;
    });
    return replace(css, urls, async ([whole, a, b, c]) => {
      const ref = a ?? b ?? c ?? "";
      if (ref.startsWith("#")) return whole;
      return `url("${await dataURL(base, ref)}")`;
    });
  }

  const doc = new DOMParser().parseFromString(text, "text/html");
  doc.querySelectorAll(removed).forEach(el => el.remove());

  // Style sheets of their own become part of the page.
  const done = new Set();
  for (const link of doc.querySelectorAll("link")) {
    const file = await read(path, link.getAttribute("href"));
    if (!file) {
      link.remove();
      continue;
    }
    const style = doc.createElement("style");
    if (link.media) style.media = link.media;
    style.textContent = await styles(decode(file.data), file.path, 0);
    link.replaceWith(style);
    done.add(style);
  }
  for (const style of doc.querySelectorAll("style")) {
    if (!done.has(style)) style.textContent = await styles(style.textContent, path, 0);
  }
  for (const el of [...doc.querySelectorAll("*")]) {
    const tag = el.localName;
    // What stays: images, and references inside the page ("#name").
    let image = "";
    if (tag === "img" || (tag === "input" && el.type === "image")) image = el.getAttribute("src");
    else if (tag === "video") image = el.getAttribute("poster");
    else if (tag === "image") image = el.getAttribute("href") || el.getAttribute("xlink:href");
    const inside = tag === "use" ? el.getAttribute("href") || el.getAttribute("xlink:href") : "";
    // A link keeps looking like one; preview.js follows it.
    const target = tag === "a" || tag === "area" ? el.getAttribute("href") : null;
    if (target !== null) {
      if (!el.title) el.title = target;
      el.setAttribute("data-link", "");
      el.setAttribute("data-href", target);
    }
    for (const name of el.getAttributeNames()) {
      if (name.startsWith("on") || leading.includes(name)) el.removeAttribute(name);
    }
    if (image) {
      const url = remote && /^\s*https?:\/\//i.test(image) ? image.trim() : await dataURL(path, image);
      if (url) {
        el.setAttribute(tag === "video" ? "poster" : tag === "image" ? "href" : "src", url);
      } else if (tag === "img") {
        // Not loaded (a picture from the web, or a file that is not there): its description instead.
        const span = doc.createElement("span");
        span.className = "md-image";
        span.textContent = imageText(el.getAttribute("alt") || image.split("/").pop() || image);
        el.replaceWith(span);
        continue;
      }
    }
    if (inside?.startsWith("#")) el.setAttribute("href", inside);
    const own = el.getAttribute("style");
    if (own && /url\(/i.test(own)) el.setAttribute("style", await styles(own, path, 0));
  }

  const meta = doc.createElement("meta");
  meta.httpEquiv = "Content-Security-Policy";
  meta.content = policy(remote ? "data: http: https:" : "data:");
  // Links without address look as links do.
  const look = doc.createElement("style");
  look.textContent = ":where(a[data-link]) { color: -webkit-link; text-decoration: underline; cursor: pointer; }";
  doc.head.prepend(meta, look);
  // Without a doctype the browser lays the page out differently: keep that.
  return (doc.doctype ? "<!DOCTYPE html>\n" : "") + doc.documentElement.outerHTML;
}
