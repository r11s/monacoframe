// general.mjs: what holds for every file that is checked: no byte order mark, LF and not CRLF, and JSON that parses.

// The problems { offset, code, message } of the text of a file.
export function checkGeneral(text) {
  const found = [];
  if (text.charCodeAt(0) === 0xfeff) found.push({ offset: 0, code: "SG1", message: "the file starts with a byte order mark (BOM)" });
  const carriage = text.indexOf("\r");
  if (carriage !== -1) found.push({ offset: carriage, code: "SG2", message: "the file has CR characters, lines end with LF only" });
  return found;
}

// The problem of a JSON text, as a list with none or one entry.
export function checkJson(text) {
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  try {
    JSON.parse(body);
  } catch (error) {
    const position = /position (\d+)/.exec(error.message);
    return [{ offset: position ? Number(position[1]) : 0, code: "SJ1", message: error.message }];
  }
  return [];
}
