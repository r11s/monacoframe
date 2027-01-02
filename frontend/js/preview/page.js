// page.js: makes a page ready for the preview. The text of an HTML file, or the HTML that markdown.js made, may
// come from anywhere, so nothing in it may run, load or call anything. Several things see to that, each on its
// own:
//   - The frame of the preview has no "allow-scripts" (index.html): no script runs in it and no form can be sent.
//   - The page gets a Content-Security-Policy that permits only what is written into the page itself: styles,
//     and images and fonts as data.
//   - What would load or lead somewhere is taken out here. Style sheets, images and fonts beside the file are
//     read by Go (internal/app/page.go) and put into the page; a link keeps its address in data-href and is handled by
//     preview.js; pictures from the web are replaced by their description.
//   - Go gives out only files in the opened folder or beside the page (internal/app/page.go).

// Only this may be in the page: no pictures from the web.
const policy = `default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:`;
// At most this many files are read for one page.
const maxResources = 200;
// Removed together with their content.
const removed = ["script", "base", "meta[http-equiv]", "iframe", "frame", "frameset", "object", "embed", "applet", "portal",
  'link:not([rel~="stylesheet" i])'].join(", ");
// Attributes that lead somewhere or load something.
const leading = ["href", "xlink:href", "action", "formaction", "ping", "background",
  "srcset", "imagesrcset", "src", "poster", "data"];

// A file beside the page, not an address of its own.
export function isLocal(ref) {
  return Boolean(ref) && !/^\s*([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref);
}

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

// The text for a picture that is not loaded, when nothing else is given: its description.
function plainText(description) {
  return description;
}

// The bytes of a text in base64, as a text.
function decode(data) {
  const binary = atob(data || "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

// prepare turns the text of a page (its file: path, "" if it has no name yet) into the page that is shown.
// resource(doc, base, ref) reads a file: { path, type, data } or null. imageText(description) is the text
// for a picture that is not loaded (a picture from the web is never loaded).
export async function prepare(text, path, resource, imageText = plainText) {
  let left = maxResources;
  const cache = new Map();
  // A file that the back end reads: the answer, or null when it cannot (an edge of the program, E2).
  async function fetchResource(base, ref) {
    try {
      return await resource(path, base, ref);
    } catch {
      return null;
    }
  }
  function read(base, ref) {
    if (!path || !isLocal(ref)) return null;
    const key = `${base}\n${ref}`;
    if (!cache.has(key)) {
      if (left-- <= 0) return null;
      cache.set(key, fetchResource(base, ref));
    }
    return cache.get(key);
  }
  // An image or font as address with its content, "" if there is none.
  async function dataURL(base, ref) {
    if (/^\s*data:/i.test(ref || "")) return /^\s*data:(image|font)\//i.test(ref) ? ref.trim() : "";
    const file = await read(base, ref);
    if (!file) return "";
    const data = file.data || "";
    return `data:${file.type};base64,${data}`;
  }

  // The text of a style sheet that is the file base, or part of it.
  async function styles(css, base, depth) {
    // An @import: the style sheet itself, in an @media block when the import names a medium.
    async function inlineImport(match) {
      const ref = match[2];
      const media = match[3];
      const file = depth < 5 ? await read(base, ref) : null;
      if (!file) return "";
      const inner = await styles(decode(file.data), file.path, depth + 1);
      const wanted = media.trim();
      return wanted ? `@media ${wanted} {\n${inner}\n}` : inner;
    }
    // A url(...): the address with its content, except for a place in the file ("#name").
    async function inlineUrl(match) {
      const whole = match[0];
      const ref = match[1] ?? match[2] ?? match[3] ?? "";
      if (ref.startsWith("#")) return whole;
      const address = await dataURL(base, ref);
      return `url("${address}")`;
    }
    const imported = await replace(css, imports, inlineImport);
    return replace(imported, urls, inlineUrl);
  }

  const doc = new DOMParser().parseFromString(text, "text/html");
  for (const node of doc.querySelectorAll(removed)) node.remove();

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
  for (const node of [...doc.querySelectorAll("*")]) {
    const tag = node.localName;
    // What stays: images, and references inside the page ("#name").
    let image = "";
    if (tag === "img" || (tag === "input" && node.type === "image")) image = node.getAttribute("src");
    else if (tag === "video") image = node.getAttribute("poster");
    else if (tag === "image") image = node.getAttribute("href") || node.getAttribute("xlink:href");
    const inside = tag === "use" ? node.getAttribute("href") || node.getAttribute("xlink:href") : "";
    // A link keeps looking like one; preview.js follows it.
    const target = tag === "a" || tag === "area" ? node.getAttribute("href") : null;
    if (target !== null) {
      if (!node.title) node.title = target;
      node.setAttribute("data-link", "");
      node.setAttribute("data-href", target);
    }
    for (const name of node.getAttributeNames()) {
      if (name.startsWith("on") || leading.includes(name)) node.removeAttribute(name);
    }
    if (image) {
      const url = await dataURL(path, image);
      if (url) {
        node.setAttribute(tag === "video" ? "poster" : tag === "image" ? "href" : "src", url);
      } else if (tag === "img") {
        // Not loaded (a picture from the web, or a file that is not there): its description instead.
        const span = doc.createElement("span");
        span.className = "md-image";
        span.textContent = imageText(node.getAttribute("alt") || image.split("/").pop() || image);
        node.replaceWith(span);
        continue;
      }
    }
    if (inside?.startsWith("#")) node.setAttribute("href", inside);
    const own = node.getAttribute("style");
    if (own && /url\(/i.test(own)) node.setAttribute("style", await styles(own, path, 0));
  }

  const meta = doc.createElement("meta");
  meta.httpEquiv = "Content-Security-Policy";
  meta.content = policy;
  // Links without address look as links do.
  const look = doc.createElement("style");
  look.textContent = ":where(a[data-link]) { color: -webkit-link; text-decoration: underline; cursor: pointer; }";
  doc.head.prepend(meta, look);
  // Without a doctype the browser lays the page out differently: keep that.
  return (doc.doctype ? "<!DOCTYPE html>\n" : "") + doc.documentElement.outerHTML;
}
