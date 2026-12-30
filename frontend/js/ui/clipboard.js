// clipboard.js: puts a text on the clipboard of the system. The clipboard of the web view is
// tried first; where it refuses (it wants a secure page), the old way through a text field.

// copyText(text) gives true if the text is on the clipboard.
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch { /* the old way */ }
  const before = document.activeElement;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;left:-1000px;top:0;opacity:0";
  document.body.append(field);
  field.select();
  let done = false;
  try { done = document.execCommand("copy"); } catch { /* not allowed */ }
  field.remove();
  if (before && before.focus) before.focus();
  return done;
}
