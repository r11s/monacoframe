// The engine of vim-semantic asks process.platform (upper and lower case in file names do not
// matter on Windows and macOS, as in Vim). In the window there is no process: this takes its place.
const agent = typeof navigator === "undefined" ? "" : navigator.userAgent;
export const process = { platform: /Windows/i.test(agent) ? "win32" : /Macintosh|Mac OS/i.test(agent) ? "darwin" : "linux" };
