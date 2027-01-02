// A stand-in for /wails/runtime.js: the window runs in a plain browser, the calls of backend.js are answered here.
// window.__s holds what the tests change (fs, settings, session, handlers, calls); window.__emit sends an event to the window.
// The files are in s.fs: { "/work/a.txt": "text" }; a folder is every path that is the start of another one.
const s = (window.__s = { calls: [], listeners: {}, handlers: {} });
s.fs = {};
s.startFiles = [];       // paths named on the command line
s.startFolder = "";      // the folder named on the command line
s.settings = "";         // the text of the settings file
s.session = "";          // the text of the session
s.recent = [];
s.saved = [];            // what Save and SaveAs wrote: { path, text, bom }
s.title = "";
s.dialogFile = null;     // the path that "Open" chooses (null: cancelled)
s.dialogFolder = null;   // the folder that "Open Folder" chooses
s.saveAsPath = null;     // the path that "Save As" chooses (null: cancelled)
s.closeInfo = { windows: 1, quitting: false, later: false };
s.closed = 0;

const stampOf = text => { let h = 5381; for (const c of text) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return "s" + h.toString(16); };
const nameOf = path => path.slice(path.lastIndexOf("/") + 1);
const result = (path, extra = {}) => ({ path, name: nameOf(path), text: "", bom: false, stamp: "", binary: false, size: 0, image: "", mime: "", err: "", detail: "", cancelled: false, ...extra });
const read = path => (path in s.fs ? result(path, { text: s.fs[path], stamp: stampOf(s.fs[path]) }) : result(path, { err: "notFound", detail: nameOf(path) }));
const inside = dir => Object.keys(s.fs).filter(p => p.startsWith(dir.replace(/\/$/, "") + "/"));
s.stampOf = stampOf;

s.handlers = {
  WindowKey: () => "w1",
  Version: () => "0.3.0 · test",
  PluginFiles: () => ({ dir: "", plugins: [], cut: false }),
  ThemeFiles: () => ({ dir: "", files: [], cut: false, err: "" }),
  LoadSettings: () => s.settings,
  SaveSettings: text => { s.settings = text; },
  LoadSession: () => s.session,
  SaveSession: text => { s.session = text; },
  Recent: () => s.recent,
  NoteRecent: (kind, path) => { s.recent = [{ kind, path }, ...s.recent.filter(r => r.path !== path)]; },
  ClearRecent: () => { s.recent = []; },
  StartFiles: () => s.startFiles.map(read),
  StartFolder: () => (s.startFolder ? result(s.startFolder) : result("")),
  OpenDialog: () => (s.dialogFile ? read(s.dialogFile) : result("", { cancelled: true })),
  OpenFolderDialog: () => (s.dialogFolder ? result(s.dialogFolder) : result("", { cancelled: true })),
  ReadFile: path => read(path),
  ListDir: dir => {
    const base = dir.replace(/\/$/, "") + "/";
    const seen = new Map();
    for (const p of inside(dir)) {
      const rest = p.slice(base.length);
      const i = rest.indexOf("/");
      const name = i < 0 ? rest : rest.slice(0, i);
      seen.set(name, { name, path: base + name, dir: i >= 0 });
    }
    const entries = [...seen.values()].sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name));
    return { entries, err: "", detail: "" };
  },
  ListFiles: root => ({ files: inside(root).map(p => p.slice(root.replace(/\/$/, "").length + 1)).sort(), cut: false, err: "", detail: "" }),
  Save: (path, text, bom, stamp) => {
    if (stamp && path in s.fs && stampOf(s.fs[path]) !== stamp) return result(path, { err: "changed", detail: nameOf(path) });
    s.fs[path] = text;
    s.saved.push({ path, text, bom });
    return result(path, { stamp: stampOf(text) });
  },
  SaveAs: (name, text, bom) => {
    if (!s.saveAsPath) return result("", { cancelled: true });
    s.fs[s.saveAsPath] = text;
    s.saved.push({ path: s.saveAsPath, text, bom });
    return result(s.saveAsPath, { stamp: stampOf(text) });
  },
  CreateFile: (dir, name) => { const p = dir.replace(/\/$/, "") + "/" + name; if (p in s.fs) return result(p, { err: "exists", detail: name }); s.fs[p] = ""; return result(p); },
  Delete: path => { for (const p of Object.keys(s.fs)) if (p === path || p.startsWith(path + "/")) delete s.fs[p]; return result(path); },
  Trash: path => { for (const p of Object.keys(s.fs)) if (p === path || p.startsWith(path + "/")) delete s.fs[p]; return result(path); },
  Rename: (path, name) => {
    const to = path.slice(0, path.lastIndexOf("/") + 1) + name;
    for (const p of Object.keys(s.fs)) { // a folder takes everything in it along
      if (p === path) { s.fs[to] = s.fs[p]; delete s.fs[p]; }
      else if (p.startsWith(path + "/")) { s.fs[to + p.slice(path.length)] = s.fs[p]; delete s.fs[p]; }
    }
    return result(to);
  },
  SetTitle: text => { s.title = text; },
  SetFolder: () => null,
  Ready: () => null,
  CloseInfo: () => s.closeInfo,
  CloseWindow: () => { s.closed++; },
  QuitAll: () => null,
  CancelClose: () => null,
  OpenURL: () => ({ err: "" }),
};
const short = name => name.replace(/^.*\.(FileService|WebService)\./, "");
// Wails sends JSON: the record of a call is a copy, so that later changes of the arguments do not reach it.
export const Call = { ByName: async (name, ...args) => { s.calls.push(JSON.parse(JSON.stringify([short(name), ...args]))); const h = s.handlers[short(name)]; return h ? h(...args) : null; } };
export const Events = { On(name, fn) { (s.listeners[name] ||= []).push(fn); } };
window.__emit = (name, data) => (s.listeners[name] || []).forEach(f => f({ data }));
