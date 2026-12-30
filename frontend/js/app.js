// app.js: the user interface of MonacoFrame. It only starts app/start.js; the parts are in the folders next to it.
//
//   backend.js, i18n.js   the calls to Go (the only file that knows Wails), the texts (German and English)
//   app/                  the parts of the window, one topic each:
//     state.js            what all parts share: the tabs, the tab that is shown, the folder, small helpers
//     message.js          the line at the top of the window
//     session.js          what is remembered between two runs
//     tabs.js             the tab bar and what the tab that is shown fills (editor, picture, bytes, settings)
//     files.js            opening, making and saving files
//     closing.js          closing tabs and the window, with the question about unsaved changes
//     folder.js           the folder of the tree, the side bar, other windows, Quick Open
//     viewmode.js, previewglue.js, svg.js, browser.js   the rendered view of Markdown and SVG, the browser
//     menubar.js, tabmenus.js, keys.js                  menus and keys
//     appearance.js, appsettings.js, schemefiles.js, themes.js, pluginsui.js   settings, color schemes, plugins
//     start.js            building the window, the last session, the command line
//   editor/               Monaco (view.js), the hex view, pictures, JSON, the coloring of Vim
//   preview/              the rendered view of Markdown and SVG, its page, the page for printing
//   ui/                   menu bar, dialogs, context menu, file tree, Quick Open, help, small helpers
//   settings/             the settings and their page, color schemes, plugins
//
// The folders editor/, preview/, ui/ and settings/ know nothing of app/ and nothing of Go: app/start.js gives them
// what they need when it starts them (init). Only app/ imports backend.js. A module in app/ imports only from the ones
// that are lower in the list above: there are no cycles (tools/test-logic.mjs checks all of this); the tab bar gets
// what it needs from above through tabbar (app/tabs.js).

import { main } from "./app/start.js";

main();
