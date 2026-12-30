// ownschemes.js: the color schemes of the user at run time. Reads the files of ~/.monacoframe/themes
// (through Go, backend.js), turns them into schemes (schemeimport.js) and gives them to schemes.js,
// so that the list of themes, the settings and the editor see them like the built-in ones.

import { own, setOwn } from "./schemes.js";
import { parseFile, idOf, inFolder } from "./schemeimport.js";

let readFolder = async () => null; // reads the folder (Go), see init
let dir = "";   // the folder of the schemes (also if it is not there yet)
let files = []; // the files of the last reading: { kind, file, path, ... }

export const folder = () => dir;

// The names of the files that exist for a kind ("vim" or "monaco").
export const names = kind => files.filter(file => file.kind === kind).map(file => file.file);

// Is this path a file of the folder of the schemes?
export const isThemeFile = (path, windows) => inFolder(dir, path, windows);

// reload reads the folder again (a scheme whose base is in a plugin that is switched off is left out, without a problem). A file that cannot be used keeps the last good version of its scheme
// (if there was one); that is a problem to tell the user: { kind, file, message }.
// The answer is { problems, cut }.
// init says where the folder is read from: a function that gives { dir, files, err } (Go, see app/start.js).
export function init(read) {
  readFolder = read;
}

export async function reload() {
  let result = null;
  try {
    result = await readFolder();
  } catch {
    result = null;
  }
  if (!result || result.err) return { problems: [], cut: false }; // nothing changes
  dir = result.dir || "";
  files = result.files || [];
  const before = new Map(own.map(scheme => [scheme.id, scheme]));
  const list = [];
  const problems = [];
  for (const file of files) {
    const id = idOf(file.kind, file.file);
    let problem = "";
    if (file.err) {
      problem = file.err === "tooLarge" ? "the file is too large" : file.err === "notUtf8" ? "the file is not UTF-8" : file.detail || file.err;
    } else {
      const parsed = parseFile(file.kind, file.file, file.text);
      if (parsed.skip) continue; // waits for a plugin that is switched off
      if (parsed.error) problem = parsed.error;
      else list.push(parsed.scheme);
    }
    if (problem) {
      problems.push({ kind: file.kind, file: file.file, message: problem });
      if (before.has(id)) list.push(before.get(id));
    }
  }
  setOwn(list);
  return { problems, cut: !!result.cut };
}
