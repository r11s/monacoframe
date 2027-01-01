// picture.js: small helpers for pictures. Pure functions, no page, so they can be tested with node
// (tools/test-logic.mjs). The picture itself is shown by imageview.js.

// The name of the type for the status bar: "image/png" -> "PNG", "image/x-icon" -> "ICO".
export function typeName(mime) {
  const kind = String(mime).replace(/^image\//, "").replace(/^x-/, "").replace(/\+.*$/, ""); // "svg+xml" -> "svg"
  return ({ icon: "ICO", jpeg: "JPEG" })[kind] || kind.toUpperCase();
}

// The size of a file for people: 900 B, 12.5 KB, 3.2 MB.
export function sizeText(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  for (; value >= 1024 && unit < units.length - 1; ) {
    value /= 1024;
    unit++;
  }
  const number = value < 10 ? value.toFixed(1) : Math.round(value);
  return `${number} ${units[unit]}`;
}

// The bytes of a text in base64 (as Go sends them).
export function bytesOf(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// The bytes that Go sent as base64 (internal/app/controller.go: Result.image) as a Blob.
export function toBlob(base64, mime) {
  return new Blob([bytesOf(base64)], { type: mime });
}
