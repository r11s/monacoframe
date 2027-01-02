# Decisions

What is decided, what is open and what was rejected, with the date. A decision that changes is not erased: the new one is
added and the old one moves to "Rejected" with the reason.

## Decided

| Date | Decision |
| --- | --- |
| 2026-12-31 | The rules are for MonacoFrame first. Other projects get their own rules later. |
| 2026-12-31 | We write JavaScript the way Go is written. What the rules do not allow is "Murks" and is not written. |
| 2026-12-31 | Only `for`, in the four forms of Go. No `while`, `do ... while`, `for ... in`, `forEach`, `map`, `filter`, `find`, `some`, `every`, `reduce`. |
| 2026-12-31 | Every function has a name. No arrow functions, no unnamed function expressions, no classes, no `this`. |
| 2026-12-31 | Text is built with templates. Inside `${...}` only names or simple accesses. Calculations only with numbers. |
| 2026-12-31 | `try/catch` only at the edges (back end, `JSON.parse`, clipboard). `async` functions with a name, no `.then`. |
| 2026-12-31 | Biome helps and does not decide. Our own checker does the rest. Tests are written like the tests of Go, with `testdata/`. |
| 2026-12-31 | Without a test nothing is built. |
| 2026-12-31 | `tsc` is not used for MonacoFrame. |
| 2026-12-31 | Existing code is converted step by step, one module at a time, the smallest first. Each step: all tests green, one commit. |
| 2026-12-31 | Rules and tests have a start date and a review date (or an end date). |
| 2026-12-31 | The tools are built: `tools/check-rules.mjs` (own checker), `tools/testdata/rules/`, `tools/test-rules.mjs`, `biome.json`, the tasks `biome-lint` and `check-rules` in `check-all` and `check-window`. |
| 2026-12-31 | Old code passes through a baseline (`tools/rules-baseline.json`): per file and rule, the numbers only go down; new code has none. |
| 2026-12-31 | Biome starts with only the rules for real faults and the rules the code already follows; the loop rules of Biome come on with the conversion. |
| 2027-01-01 | Tests lie in `tools/`, not next to the code (the program carries all of `frontend/js/`). TS2 is changed. |
| 2027-01-01 | First conversion step: `clamp()` replaces eleven places, the last `forEach` with a returned value and the `||=` in an expression are gone; the loop rules of Biome are on. |
| 2027-01-01 | Second step (group A, 14 files): all violations gone. `find` in `schemes.js` is now `schemeById` (`.find(` is a loop method for the checker, and the new name says more). |
| 2027-01-01 | Third step (B1, 7 files of `app/`): `tabOfPath()` in `state.js` and `dirtyTabs()` in `files.js` replace repeated searches; `noteRecent` is an `async` function with a `try/catch` instead of `.catch`. |
| 2027-01-01 | Fourth step (B2, 7 files of `preview/` and `editor/`: hexdump, hexview, picture, previewlib, markdown, page, export, svgprofile): `bytesOf()` in `picture.js` is the one place that turns base64 into bytes; the back-end call in `page.js` is an `async` function with `try/catch` (an edge, E2). Checked by comparing old and new code on the same input (Markdown of the repository, SVG files, hex lines of all bytes, pages with style sheets and pictures in Chromium): identical. `md.js` of the web server is rebuilt (`npm run build-markdown`), `md.css` and `marked.js` stay. |
| 2027-01-01 | Fifth step (B3, 7 files of `settings/` and `ui/`): handlers of the dialogs are named functions next to the code that uses them (`onOk`, `onCancelButton`, `onKeydown`); the list of files of Quick Open is awaited in `waitForFiles()` instead of `.then`. Checked by comparing old and new code on the same input (plugin files, the list of schemes, the three dialogs in Chromium: 37 states): identical. New tests for `plugins.js` and for the order of schemes with the same name. |
| 2027-01-01 | Sixth step (C1, 5 files: `backend.js`, `app/start.js`, `folder.js`, `tabs.js`, `tabmenus.js`): every call to Go in `backend.js` is `export function name(args) { return Call.ByName(...); }`; the handlers of the window are named functions at module level (`onStartRecent`, `returnFocus`, `openFileAt` …); `tabs.js` builds a tab with `tabItem()` and `settingsItem()` instead of one long function; the entries of the tab menu use `run() { ... }` (nothing uses their return value). Checked against the old code: all calls and events of `backend.js` with a stand-in for Wails, and 86 states of the window in Chromium (tabs, menus, recent folders, Quick Open, splitter, events, session): identical. |
| 2027-01-01 | Fix: the lists of recent folders and files have a limit each (40 kept, 20 offered, for each kind). Before, both kinds shared one list, so twenty opened files pushed every folder behind the offered items and "Open Recent Folders" said there were none. The test `TestRecentLimitsAreForEachKind` covers it. |
| 2027-01-01 | Seventh step (C2, 6 files: `ui/menu.js`, `ui/contextmenu.js`, `ui/tree.js`, `ui/help.js`, `ui/tablabels.js`, `app/menubar.js`): handlers and menu entries are named functions (inside the function when they need its variables); the entries of the menus use `run() { ... }`; `.map`, `.filter`, `.find`, `while` and `do` became `for` loops (`for (;;) { ... break; }` where the end depends on the loop body); the checks "is there something to choose" are the functions `selectable` and `hasSelectable`. Checked against the old code: 219 states of the window in Chromium (menus in Linux, German, Mac and Windows setup, every menu command, keyboard, mouse and Alt navigation, Help, plugin page, tree keys, rename, new, copy, cut, paste, delete, context menu, tab hints): identical. Four deliberate changes to the code were each found by this comparison. |
| 2027-01-01 | Eighth step (C3, 4 files: `settings/settings.js`, `schemeimport.js`, `schemebuild.js`, `ui/contrast.js`): the colour and settings code uses named functions and `for` loops; the handlers of a setting (`onToggle`, `onSelect`, `onFont`, `onCustomName`, `onNumber`, `onReset`) are named functions inside `buildRow`, where they need its variables; the search on the page uses the small functions `wordsOf`, `hasAll`, `anyShown`; `schemeimport.js` got `builtinById`, `flagsOf`, `fontWords`, `onlyFontStyles`, `byName`. Checked against the old code: 67,081 random inputs for the three colour modules (every function, valid and broken files of both kinds, 6,485 schemes that were read) and 132 states of the settings page in Chromium (every control, reset, search, navigation, Esc, change of language, settings of another window): identical. Each deliberate change to the code was found by this comparison. Two tests were added to `test-logic.mjs` (order of the flags, blanks in a font style). |
| 2027-01-01 | Ninth step (C4, 3 files: `editor/view.js`, `preview/preview.js`, `editor/jsonformat.js`): the list of violations is empty now, `tools/rules-baseline.json` is `{}`, and every new violation makes `check-rules` fail. `jsonformat.js` has no class any more (rule F5): `problem(message, at)` makes an `Error` with the place and remembers it in a `WeakSet`, so any other error (a mistake in the program) is still thrown and is not taken for a message about the text. The handlers of the preview frame are named functions inside `listen`, the exports of `view.js` are functions, and `.map`, `.find`, `.some` and `while` are `for` loops. Checked against the old code: 80,031 texts for the JSON formatter (valid, broken at every place, too deep) and 205 states of the window in Chromium (Markdown view with links, double click, context menu, keys from the frame and scrolling; SVG; the languages of 13 files and renaming; Format Document; printing with the colours of Monaco and of the Vim plugin; every colour scheme, own schemes, every editor setting, the context menu of the editor, cursor of each tab): identical. Each deliberate change to the code was found by this comparison, except two that cannot be seen from outside (the internal name of a theme, the release of a replaced editor action). Two tests were added to `test-logic.mjs`. |
| 2027-01-02 | Rules decided: M3 (no import cycles; the test is in `test-logic.mjs`), E4 (an empty `catch` says why; own checker, `tools/testdata/rules/bad/errors.js`), TS4 (`check(name, got, want)` in `tools/testhelp.mjs`, new tests use it), TS6 (time is a parameter; timers of the window are the edge). |
| 2027-01-02 | F6 decided: a name has three letters at least; `i j k n x y id at ui` and the helpers `t()` and `$()` are the exceptions. The checker reads the declared names (`tools/rules/names.mjs`); the 134 short names of `frontend/js/` are written out (`values`, `background`, `foreground`, `first`/`second` in sort functions, `red`/`green`/`blue` and so on). Checked by comparing old and new code on the same input, and by more than 25 changes made on purpose to the checker. |

## Open

| Topic | Proposal |
| --- | --- |
| Formatter like `gofmt` | Not for MonacoFrame now; for new projects yes. |
| Comments (F7) | English, one sentence above a function. |
| TaskFrame | The rules may be used there later; not now. |

## Rejected

| Date | What | Why |
| --- | --- | --- |
| 2026-12-31 | Types with TypeScript or JSDoc and `tsc` for MonacoFrame | Not needed: the rules, Biome, our checker and the tests carry the work (decided by the owner). |
| 2026-12-31 | `map`, `filter`, `find` and the like for short code | They hide the steps; a loop with a name is read without knowing a trick. |
| 2027-01-01 | Tests next to the code (`module.test.mjs` beside `module.js`) | The program carries all of `frontend/js/` (`go:embed`); a test file there would be carried too. The tests stay in `tools/`. |
| 2026-12-31 | Arrow functions | No name, not removable, and `this` is not used. |
| 2026-12-31 | Fixing all messages of Biome in one go with `--write --unsafe` | The "unsafe" fixes must be read; they are done by rule and then looked at. |
