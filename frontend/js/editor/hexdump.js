// hexdump.js: the lines of the hex view. Pure functions, no page, so they can be tested with node
// (tools/test-logic.mjs). hexview.js shows them.
//
//   00000000  25 50 44 46 2d 31 2e 37  0a 25 e2 e3 cf d3 0a 31  |%PDF-1.7.%.....1|
//
// Bytes that are no plain ASCII character are colored, so that hidden characters stand out: class "lo"
// for control characters (a line feed is plain, as in a text), class "hi" for the bytes from 80 on
// (umlauts, the byte order mark, a no-break space).

// Bytes in a section, as sectionSize in internal/files/hex.go.
export const SECTION = 65536;

// The two hex digits of every byte: "00" ... "ff".
const pairs = [];
for (let byte = 0; byte < 256; byte++) pairs.push(byte.toString(16).padStart(2, "0"));
const escaped = { "<": "&lt;", ">": "&gt;", "&": "&amp;" };

// The color class of a byte, "" for plain text.
export function kindOfByte(byte) {
  if (byte >= 0x80) return "hi";
  if ((byte < 32 && byte !== 10) || byte === 127) return "lo";
  return "";
}

// The number of sections of a file (at least 1).
export function sectionCount(size) {
  return Math.max(1, Math.ceil(size / SECTION));
}

// Pieces { kind, text } to HTML: neighbours of the same kind become one <b> (a section can have
// 64000 marked bytes: one element each would be slow).
function paint(parts) {
  const merged = [];
  for (const part of parts) {
    const last = merged[merged.length - 1];
    if (last && last.kind === part.kind) last.text += part.text;
    else merged.push({ kind: part.kind, text: part.text });
  }
  const html = [];
  for (const part of merged) html.push(part.kind ? `<b class="${part.kind}">${part.text}</b>` : part.text);
  return html.join("");
}

// The lines (HTML: only digits, escaped characters and <b> tags) for the bytes that start at `offset`.
// width: the digits of the address.
export function lines(bytes, offset, width) {
  const out = [];
  for (let start = 0; start < bytes.length; start += 16) {
    const hex = [];
    const text = [];
    for (let i = 0; i < 16; i++) {
      if (i === 8) hex.push({ kind: "", text: " " });
      const byte = bytes[start + i];
      if (byte === undefined) {
        hex.push({ kind: "", text: "   " });
        continue;
      }
      const kind = kindOfByte(byte);
      const char = byte >= 32 && byte < 127 ? String.fromCharCode(byte) : ".";
      hex.push({ kind, text: `${pairs[byte]} ` });
      text.push({ kind, text: kind ? "." : escaped[char] || char });
    }
    const address = (offset + start).toString(16).padStart(width, "0");
    const hexText = paint(hex);
    const asciiText = paint(text);
    out.push(`${address}  ${hexText} |${asciiText}|`);
  }
  return out.join("\n");
}

// The digits of the address for a file of this size: at least 8.
export function addressWidth(size) {
  return Math.max(8, size.toString(16).length);
}
