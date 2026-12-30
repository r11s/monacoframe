// app.js: the user interface of MonacoFrame. It only starts start.js; the parts are the modules next to it.
//
//   state.js        what all parts share: the tabs, the tab that is shown, the folder, small helpers
//   message.js      the line at the top of the window
//   session.js      what is remembered between two runs
//   tabs.js         the tab bar and what the tab that is shown fills (editor, picture, bytes, settings)
//   files.js        opening, making and saving files
//   closing.js      closing tabs and the window, with the question about unsaved changes
//   folder.js       the folder of the tree, the side bar, other windows, Quick Open
//   viewmode.js, previewglue.js, svg.js, browser.js   the rendered view of Markdown and SVG, the browser
//   menubar.js, tabmenus.js, keys.js              menus and keys
//   appearance.js, appsettings.js, schemefiles.js, themes.js, pluginsui.js   settings, color schemes, plugins
//   start.js        building the window, the last session, the command line
//
// view.js (Monaco) and backend.js (Go) stay as they are. A module imports only from the ones that are
// lower in this list: there are no cycles (tools/test-logic.mjs checks it); the tab bar gets what it needs
// from above through tabbar (tabs.js).

import { main } from "./start.js";

main();
