// links.mjs: does a link lead somewhere? A link to "#anchor" needs that anchor in the same file, a link to a file
// needs the file, and "file#anchor" needs the anchor in that file. Addresses with a scheme (https:, mailto:) and
// addresses that start with "/" are not looked at: there is no network here, and the root of a site is not known.

import path from "node:path";

// A scheme ("https:"), "//host", or a place of a template ("{{name}}").
const OUTSIDE = /^([a-z][a-z0-9+.-]*:|\/\/|\{\{)/i;

function decode(text) {
  try {
    return decodeURIComponent(text);
  } catch (error) {
    return text;
  }
}

// The problem of a link { value, kind } as { code, message }, or null when it is fine.
// context: { file, ownIds (a Set), exists(fullPath), idsOf(fullPath) (a Set, or null when the file has no anchors) }
export function linkProblem(link, context) {
  const value = link.value.trim();
  if (value === "") return { code: "SL1", message: `${link.kind}: the address is empty` };
  if (OUTSIDE.test(value)) return null;
  const hashAt = value.indexOf("#");
  const fragment = hashAt === -1 ? "" : decode(value.slice(hashAt + 1));
  const target = decode(value.split("#")[0].split("?")[0]);
  if (target === "") {
    if (fragment !== "" && !context.ownIds.has(fragment)) return { code: "SL2", message: `${link.kind} "${value}": there is no such anchor in this file` };
    return null;
  }
  if (target.startsWith("/")) return null;
  const full = path.resolve(path.dirname(context.file), target);
  if (!context.exists(full)) return { code: "SL3", message: `${link.kind} "${value}": the file does not exist` };
  if (fragment === "") return null;
  const ids = context.idsOf(full);
  if (ids === null || ids.has(fragment)) return null;
  const name = path.basename(full);
  return { code: "SL4", message: `${link.kind} "${value}": there is no such anchor in ${name}` };
}
