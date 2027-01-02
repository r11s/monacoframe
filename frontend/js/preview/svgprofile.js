// svgprofile.js: what may be in an SVG file of MonacoFrame. Pure functions (no page), tested with node.
//
// An SVG is text that can be more than a picture: scripts, event attributes, HTML in <foreignObject>, links and
// pictures from other servers. MonacoFrame shows an SVG as a picture (<img>), where none of it runs or loads, so
// looking at a file is safe. This file says what a *clean* SVG is, as a list of what is allowed (the profile),
// not as a list of what is forbidden: an element or attribute that is not in the list is not allowed.
//
//   cleanSvg(text)  -> { ok, text, found, dangerous, changed }
//     ok         false if the text is not well-formed XML (nothing is changed then)
//     text       the text without everything that is not in the profile. What stays is copied as it is, letter
//                for letter (no new layout), so a clean file comes back unchanged
//     found      what was taken out, counted: script (scripts, javascript: addresses), handler (onload= ...),
//                foreign (<foreignObject>, frames and other embedded pages), external (addresses and links to
//                anything but a place in the file or a picture inside it, @import, url(http...)), animation,
//                other (data of editors like Inkscape, metadata, unknown elements and attributes)
//     dangerous  something of script, handler, foreign or external was found: this is what the message bar tells
//                when an SVG is opened. Editor data (other) and animations do not count: a file of Inkscape
//                with its namedview is no reason to warn.
//
// The namespace addresses (xmlns="http://www.w3.org/2000/svg") are only names, they are never loaded; they are
// kept when they are the two of SVG and are not counted.

// The words of a text as a set.
function words(text) {
  const set = new Set();
  for (const word of text.split(/\s+/)) {
    if (word) set.add(word);
  }
  return set;
}

// The elements that stay. <a> and <switch> are only taken away: what they contain stays.
const ELEMENTS = words(`svg g defs symbol use title desc path rect circle ellipse line polyline polygon text tspan textPath
  linearGradient radialGradient stop clipPath mask pattern marker image style
  filter feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting feDisplacementMap
  feDistantLight feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR feGaussianBlur feImage feMerge feMergeNode
  feMorphology feOffset fePointLight feSpecularLighting feSpotLight feTile feTurbulence`);
const UNWRAP = words("a switch");

// What is counted by its name when it is taken out.
const SCRIPT_ELEMENTS = words("script");
const FOREIGN_ELEMENTS = words("foreignObject iframe embed object applet frame frameset portal video audio canvas");
const ANIMATION_ELEMENTS = words("animate animateMotion animateTransform set discard mpath");

// The attributes that stay (the names are case sensitive, as in SVG).
const ATTRIBUTES = words(`id class style transform viewBox preserveAspectRatio width height x y x1 y1 x2 y2 cx cy r rx ry fx fy fr
  d points pathLength version baseProfile xml:space xml:lang lang role aria-label aria-hidden aria-labelledby aria-describedby
  fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit
  stroke-dasharray stroke-dashoffset opacity color display visibility overflow clip-path clip-rule mask filter
  marker-start marker-mid marker-end paint-order mix-blend-mode isolation vector-effect shape-rendering text-rendering
  image-rendering color-interpolation color-interpolation-filters
  font-family font-size font-style font-weight font-variant font-stretch text-anchor text-decoration letter-spacing
  word-spacing dominant-baseline alignment-baseline baseline-shift writing-mode direction dx dy rotate textLength
  lengthAdjust startOffset method spacing side
  offset stop-color stop-opacity gradientUnits gradientTransform spreadMethod patternUnits patternContentUnits
  patternTransform clipPathUnits maskUnits maskContentUnits markerUnits markerWidth markerHeight refX refY orient
  filterUnits primitiveUnits
  in in2 result mode type values tableValues slope intercept amplitude exponent stdDeviation operator k1 k2 k3 k4 radius
  scale xChannelSelector yChannelSelector baseFrequency numOctaves seed stitchTiles surfaceScale diffuseConstant
  specularConstant specularExponent kernelMatrix kernelUnitLength order divisor bias targetX targetY edgeMode
  preserveAlpha azimuth elevation z pointsAtX pointsAtY pointsAtZ limitingConeAngle flood-color flood-opacity
  lighting-color`);

// --- Reading the text as XML, without building a tree ---

// The text is cut into pieces that give the text again when they are put together: { type, raw, ... }.
// type: text, comment, cdata, pi, doctype, open (name, attrs, tail, empty), close (name). null: not well-formed.
export function tokenize(text) {
  const tokens = [];
  const n = text.length;
  const attrPattern = /(\s+)([^\s=/>]+)(\s*=\s*)("[^"]*"|'[^']*')/y;
  const tailPattern = /(\s*)(\/?)>/y;
  let i = 0;
  for (; i < n; ) {
    if (text[i] !== "<") {
      const j = text.indexOf("<", i);
      const end = j < 0 ? n : j;
      tokens.push({ type: "text", raw: text.slice(i, end) });
      i = end;
      continue;
    }
    let end;
    if (text.startsWith("<!--", i)) {
      end = text.indexOf("-->", i + 4);
      if (end < 0) return null;
      end += 3;
      tokens.push({ type: "comment", raw: text.slice(i, end) });
    } else if (text.startsWith("<![CDATA[", i)) {
      end = text.indexOf("]]>", i + 9);
      if (end < 0) return null;
      end += 3;
      tokens.push({ type: "cdata", raw: text.slice(i, end) });
    } else if (text.startsWith("<?", i)) {
      end = text.indexOf("?>", i + 2);
      if (end < 0) return null;
      end += 2;
      tokens.push({ type: "pi", raw: text.slice(i, end) });
    } else if (text.startsWith("<!", i)) {
      // <!DOCTYPE ...>, with an inner part in [ ] and quoted texts that may have a ">"
      let depth = 0;
      let quote = "";
      let k = i + 2;
      for (; k < n; k++) {
        const char = text[k];
        if (quote) { if (char === quote) quote = ""; } else if (char === '"' || char === "'") quote = char;
        else if (char === "[") depth++;
        else if (char === "]") depth--;
        else if (char === ">" && depth <= 0) break;
      }
      if (k >= n) return null;
      end = k + 1;
      tokens.push({ type: "doctype", raw: text.slice(i, end) });
    } else if (text.startsWith("</", i)) {
      const tag = /^<\/([^\s>/]+)\s*>/.exec(text.slice(i, i + 300));
      if (!tag) return null;
      end = i + tag[0].length;
      tokens.push({ type: "close", raw: tag[0], name: tag[1] });
    } else {
      const tag = /^<([^\s/>!?][^\s/>]*)/.exec(text.slice(i, i + 300));
      if (!tag) return null;
      let k = i + tag[0].length;
      const attrs = [];
      for (;;) {
        attrPattern.lastIndex = k;
        const attrMatch = attrPattern.exec(text);
        if (!attrMatch) break;
        attrs.push({ name: attrMatch[2], value: attrMatch[4].slice(1, -1), raw: attrMatch[0] });
        k = attrPattern.lastIndex;
      }
      tailPattern.lastIndex = k;
      const tail = tailPattern.exec(text);
      if (!tail) return null;
      end = tailPattern.lastIndex;
      tokens.push({ type: "open", raw: text.slice(i, end), name: tag[1], head: tag[0], attrs, tail: tail[0], empty: tail[2] === "/" });
    }
    i = end;
  }
  return wellFormed(tokens) ? tokens : null;
}

// The elements are nested and closed correctly, and there is one root element: <svg>.
function wellFormed(tokens) {
  const stack = [];
  let roots = 0;
  for (const token of tokens) {
    if (token.type === "open") {
      if (!stack.length && (++roots > 1 || !/^(svg:)?svg$/.test(token.name))) return false;
      if (!token.empty) stack.push(token.name);
    } else if (token.type === "close") {
      if (stack.pop() !== token.name) return false;
    } else if (token.type === "text" && !stack.length && /\S/.test(token.raw)) {
      return false; // text outside the root
    }
  }
  return stack.length === 0 && roots === 1;
}

// --- What a value means ---

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
// The value as the program that reads the file sees it: entities resolved, white space and control letters gone
// (so that "java&#x09;script:" is seen as what it is).
function seen(value) {
  function entity(whole, hex, dec, name) {
    if (name) return NAMED[name.toLowerCase()] ?? whole;
    const code = hex ? Number(`0x${hex}`) : Number(dec);
    return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
  }
  return value
    .replace(/&#x([0-9a-f]+);|&#(\d+);|&([a-z]+);/gi, entity)
    // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what a link in an SVG must not contain
    .replace(/[\s\u0000-\u001f\u007f]+/g, "");
}

// A target that stays: a place in the file, or a picture that is inside the file.
function inside(target) {
  return target.startsWith("#") || /^data:image\/(png|jpe?g|gif|webp|svg\+xml)[;,]/i.test(target);
}

// What in a text of CSS or in a value reaches out or runs: "script", "external" or "" (nothing).
function reaches(value) {
  const plain = seen(value);
  if (/javascript:|vbscript:|expression\(|-moz-binding|behavior:/i.test(plain)) return "script";
  if (/@import/i.test(plain)) return "external";
  for (const urlMatch of plain.matchAll(/url\(["']?([^)"']*)/gi)) {
    if (!inside(urlMatch[1])) return "external";
  }
  return "";
}

// --- Cleaning ---

// The counts of what was taken out, all at 0.
function emptyCounts() {
  return { script: 0, handler: 0, foreign: 0, external: 0, animation: 0, other: 0 };
}

// Does one of the attributes of an animation set an address (attributeName href)?
function setsAddress(attrs) {
  for (const attr of attrs) {
    if (attr.name === "attributeName" && /href/i.test(attr.value)) return true;
  }
  return false;
}

// Takes out of an SVG what could run code or load something from outside (scripts, event handlers, foreign content,
// outside addresses, animations), and counts what it took: { ok, text, found, dangerous, changed }. A text that is no
// SVG comes back unchanged with ok: false.
export function cleanSvg(text) {
  const source = String(text);
  const tokens = tokenize(source);
  if (!tokens) return { ok: false, text: source, found: emptyCounts(), dangerous: false, changed: false };
  const found = emptyCounts();
  const out = [];
  const stack = [];      // the elements that are open: "keep" or "unwrap"
  let dropping = 0;      // inside an element that is taken out, with its content: how deep
  // What is taken out: its indentation goes too.
  function take() {
    for (; out.length && /^\s+$/.test(out[out.length - 1]); ) out.pop();
  }

  for (let tokenAt = 0; tokenAt < tokens.length; tokenAt++) {
    const token = tokens[tokenAt];
    if (dropping) {
      if (token.type === "open" && !token.empty) dropping++;
      else if (token.type === "close") dropping--;
      continue;
    }
    switch (token.type) {
      case "text": case "comment": case "cdata":
        out.push(token.raw);
        break;
      case "pi":
        if (/^<\?xml[\s?]/i.test(token.raw)) out.push(token.raw);
        else {
          if (/^<\?xml-stylesheet/i.test(token.raw)) found.external++; else found.other++;
          take();
        }
        break;
      case "doctype":
        if (token.raw.includes("[")) { found.other++; take(); } else out.push(token.raw);
        break;
      case "close": {
        const mode = stack.pop();
        if (mode !== "unwrap") out.push(token.raw);
        break;
      }
      case "open": {
        const name = token.name.startsWith("svg:") ? token.name.slice(4) : token.name;
        let verdict = "keep";
        if (UNWRAP.has(name)) verdict = "unwrap";
        else if (!ELEMENTS.has(name)) {
          verdict = "drop";
          if (SCRIPT_ELEMENTS.has(name)) found.script++;
          else if (FOREIGN_ELEMENTS.has(name)) found.foreign++;
          else if (ANIMATION_ELEMENTS.has(name)) {
            // an animation that sets an address is not a harmless animation
            if (setsAddress(token.attrs)) found.external++;
            else found.animation++;
          } else found.other++;
        } else if (name === "style" && !token.empty) {
          // The text of the style sheet is looked at before the element is let through.
          let css = "";
          for (let k = tokenAt + 1; k < tokens.length && tokens[k].type !== "close"; k++) css += tokens[k].raw;
          const kind = reaches(css);
          if (kind) { verdict = "drop"; found[kind]++; }
        }
        if (verdict === "drop") {
          take();
          if (!token.empty) dropping = 1;
          break;
        }
        if (verdict === "unwrap") {
          for (const attr of token.attrs) if (/^(xlink:)?href$/.test(attr.name)) addressTaken(attr.value, found);
          if (!token.empty) stack.push("unwrap");
          else take();
          break;
        }
        // The attributes.
        let raw = token.head;
        for (const attr of token.attrs) {
          if (keepAttribute(name, attr, found)) raw += attr.raw;
        }
        out.push(raw + token.tail);
        if (!token.empty) stack.push("keep");
        break;
      }
    }
  }
  const cleaned = out.join("");
  const dangerous = found.script + found.handler + found.foreign + found.external > 0;
  return { ok: true, text: cleaned, found, dangerous, changed: cleaned !== source };
}

// An address that is not kept is counted: a script, or something outside the file ("" is nothing).
function addressTaken(value, found) {
  const target = seen(value);
  if (inside(target)) return;
  if (target === "") found.other++;
  else found[/^(javascript|vbscript):/i.test(target) ? "script" : "external"]++;
}

// A namespace address stays when it is the expected one; another one is counted and goes.
function keepNamespace(value, expected, found) {
  if (seen(value) === expected) return true;
  found.other++;
  return false;
}

// Does an attribute stay? What is taken out is counted in found.
function keepAttribute(element, attr, found) {
  const name = attr.name;
  const value = attr.value;
  if (/^on/i.test(name)) { found.handler++; return false; }
  if (name === "xmlns" || name === "xmlns:svg") return keepNamespace(value, "http://www.w3.org/2000/svg", found);
  if (name === "xmlns:xlink") return keepNamespace(value, "http://www.w3.org/1999/xlink", found);
  if (name === "href" || name === "xlink:href") {
    const target = seen(value);
    if (target.startsWith("#") || (element === "image" && inside(target))) return true;
    addressTaken(value, found);
    if (inside(target)) found.other++; // a picture inside the file, but not in an <image>
    return false;
  }
  if (!ATTRIBUTES.has(name)) {
    // data-*, inkscape:*, sodipodi:*, xml:base ... An address in it is still counted.
    if (/\bhttps?:\/\/|javascript:/i.test(seen(value)) && !/^xmlns:/.test(name)) found[/javascript:/i.test(seen(value)) ? "script" : "external"]++;
    else found.other++;
    return false;
  }
  const kind = reaches(value);
  if (kind) { found[kind]++; return false; }
  if (/\bhttps?:\/\//i.test(seen(value)) && name !== "style") { found.external++; return false; }
  return true;
}

// Short names for the message of the bar: which kinds were found (the ones that make the warning), with their
// number, in a fixed order. [["script", 2], ["external", 1]]
export function dangers(found) {
  const list = [];
  for (const kind of ["script", "handler", "foreign", "external"]) {
    if (found[kind] > 0) list.push([kind, found[kind]]);
  }
  return list;
}
