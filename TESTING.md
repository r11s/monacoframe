# Testing

## Automatic

    go test .                      # the model, the session, the settings, the file list
    node tools/test-fuzzy.mjs      # the search of Quick Open
    node tools/test-logic.mjs      # texts, settings, shortcuts
    node tools/test-daten.mjs      # tables and queries: formats, errors, sorting, filters, groups (daten/FORMAT.md)   (all: npm test)
    node tools/make-daten-demo.mjs <folder>   # writes the example projects kunden-demo and grenzfaelle-demo

The Go tests need only Go. The Node tests need only Node (no `npm install`).
`test-logic.mjs` also checks that German and English have the same texts, that every text the code asks for
exists, and that every error code of `model.go` has a text.

What no automatic test covers is everything that needs the real window. That is this list. Go through it
after bigger changes, on each system you care about (Windows, Ubuntu, macOS). Mark what you did not try.

## By hand

**Start and window**
- [ ] The window opens at a sensible size; the icon is right in the title bar, taskbar or Dock, and in Explorer / the launcher.
- [ ] Move and resize the window, quit, start again: it is where you left it. With a second monitor unplugged it comes back on screen.
- [ ] Start from the command line with a file, with two files, with a folder: tabs and tree are as named.
- [ ] Open Folder with another folder while files are open: they are closed; with unsaved changes one question names them (Cancel keeps everything). The same folder again closes nothing.
- [ ] File > Open Recent Folders … and Open Recent Files …: each lists only its kind, newest first; typing searches; Enter opens a file in a tab or changes the folder (with the question about unsaved files); what is open is not listed (nothing left: a message); Clear Both Lists empties both; after deleting a file it is gone from the list; the lists are still there after a restart.
- [ ] No tab: at the start without a session and without a file on the command line, and after the last file is closed, there is no "Untitled" tab. Without a folder the start view shows (hint and four buttons, each works); with a folder the place is empty. The status bar is empty and the title is "MonacoFrame". Ctrl+W, Ctrl+S, Ctrl+Shift+S do nothing (Close File, Save and Save As are off in the menu). Ctrl+N makes an "Untitled" tab and the start view is gone; closing it brings it back.
- [ ] File > Close Folder (off without a folder): with unsaved changes one question names the files (Cancel keeps everything); then all files are closed, the file tree is empty ("No folder opened."), the start view shows, a restart opens no folder. In the browser (View > Open in Browser) a file of the closed folder is not served any more.
- [ ] File > New Color Scheme from the Current One …: with a built-in scheme (also a `desert`) a question asks for the name (empty name: the button is off; a name that exists: a message; Esc: nothing is made), then `~/.monacoframe/themes/vim/<name>.json` is made (the folders too), chosen and opened; with the standard colors a file in `monaco/`. Change a color in the file and save: the editor and the window change at once. Save a mistake (a wrong color): the last good colors stay and the message bar names file and place. Delete a file: its scheme is gone from the list and the standard colors come back. The scheme is in Color Theme … ("custom (vim)") and in the settings; after a restart it is still chosen. Check on Windows (`C:\Users\<name>\.monacoframe`), Linux and macOS.
- [ ] Help > Plugins …: lists "Vim color schemes" (comes with MonacoFrame, 34 color schemes) and the folder for plugins of your own. Make `~/.monacoframe/plugins/mine/plugin.json` (`{"api":1,"id":"mine","name":"Mine"}`) and start again: it is listed as "Plugin of the user". Break its JSON: the message bar names the problem at the start and the list shows it in red; the other plugins still work.
- [ ] Syntax colors like Vim (plugin, not in the program): without the plugin installed a Vim scheme colors like Monaco (brackets colored by depth). Help > Plugins > Install from folder … with the folder `plugins/vim-syntax` of the repository: a question says the plugin brings program code; Cancel installs nothing; Install lists "Syntax colors like Vim … with program code" under `~/.monacoframe/plugins/vim-syntax` (6.6 MB, with `syntax/`) and at once (also in a second window) Java, Go, CSS … get the colors of gVim and brackets are not colored by depth. Switch off / Remove: back to Monaco's colors at once, no error. Install it again after a change of `colorizer.js`: the new one is used without restarting. Printing (File > Print / Export as HTML) has the Vim colors only while the plugin is on. Check on Windows (`.js` is served as a module) and macOS/Linux.
- [ ] Color Theme Light … lists "NetBeans Earth"; choosing it gives a white editor, dark blue keywords, orange strings, grey-blue comments and a blue-grey window (tab strip #bcc7d1). Help > Plugins … lists it with "License: Apache-2.0"; Switch off removes it from the list.
- [ ] Help > Plugins … > Switch off for "Vim color schemes" while a Vim scheme is chosen: the list says "switched off", the colors go back to the standard ones, the lists of color themes have no Vim scheme; Switch on brings them back. Make a zip of a folder with a `plugin.json` and install it (Install from ZIP …), then from a folder: it is listed at once, also in a second window; install it again (update); Remove asks first, Cancel keeps it. Installing a folder without plugin.json says what is missing.
- [ ] JSON: a `.json` file shows the language "json" in the status bar and has colors (keys, strings, numbers, true/false/null). Edit > Format Document (and Shift+Alt+F, and the right click) lays out a one-line file; Ctrl+Z takes it back in one step; the tab is marked as changed. A file with a mistake (a comma too many) is not changed and the message bar names line and column. The entry is off for other file types.
- [ ] Help > Manual: the browser shows the manual in the language of the program (settings: German, English, Automatic); the contents links scroll to their place; the colors are those of the chosen scheme; Print/PDF works; with a dark scheme the page is dark.
- [ ] Open two files of the same name from two folders: both tabs show the folder (`main.go  src`); close one and the hint is gone.

**Files**
- [ ] Open (dialog), edit, save, save as, close the tab: the file on disk is right.
- [ ] A file with a BOM and one with CRLF keep both after saving.
- [ ] A file over 20 MB, a file that is not UTF-8, a folder: each gives a clear message, nothing breaks.
- [ ] A read-only file: saving says so.
- [ ] Change an open file in another program, then save here: the dialog asks (overwrite / save as / cancel).
- [ ] Save into a folder that was deleted meanwhile: a message, the text stays in the tab.

**Tabs, tree, Quick Open**
- [ ] Ctrl+Tab, Ctrl+PageUp/PageDown, close with the mouse and with Ctrl+W (also with unsaved changes).
- [ ] Open a folder: expand, open a file, the refresh button, a new file made outside shows after switching back to the window.
- [ ] Right click on a tab: Close, Close Others, Close to the Right, Close Saved, Close All (with unsaved changes it asks, Cancel stops), Copy Path and Copy Relative Path (paste somewhere to check), Reveal in File Explorer / Finder / file manager shows the file, Reveal in Side Bar opens the folders and selects it.
- [ ] Right click in the tree (on a file, on a folder, on the empty space; also the menu key): New File and New Folder (name typed in the row, a taken name or a/b shows a message and stays, Esc stops), Rename (F2; the open tab follows), Cut/Copy/Paste (also Ctrl/Cmd+X/C/V; a copy in the same folder is "name copy"), Delete (asks, the item is in the Recycle Bin / Trash and can be put back; a file with unsaved changes keeps its tab).
- [ ] macOS: the first Delete may ask whether MonacoFrame may control the Finder; "Don't Allow" gives the question about deleting for good. Windows: a file on a network drive asks about deleting for good.
- [ ] Ctrl+P in a big folder (a few thousand files): opens at once, typing is smooth, Enter opens, Esc closes.

**Quit and session**
- [ ] With one window: Close button, Alt+F4 (Windows), Ctrl+Q (Linux), Cmd+Q (macOS) and File > Quit all ask once ("Quit MonacoFrame?"); with unsaved files the dialog names them.
- [ ] After a restart: folder, side bar width, tabs and the cursor of each tab are back.

**Several windows** (needs the real Wails window)
- [ ] File > New Window (Ctrl/Cmd+Shift+N): a second window appears a little lower and to the right, same size, with the start view; both are usable at once (type in one, then the other).
- [ ] File > Open Folder in New Window …: choose a folder, it opens in a window of its own. Choose the same folder again (or from another window): the existing window comes to the front, no third window. In Open Recent Folders …, Shift+Enter does the same, plain Enter replaces the folder of this window.
- [ ] Each window has its own folder and tabs; the title names file and folder (`main.go - site - MonacoFrame`), so the taskbar tells them apart.
- [ ] Change the font size, the color scheme or the language in one window: the other window follows at once (and keeps the change after a restart).
- [ ] Open the same file in two windows, change and save it in the first, change it in the second and save: the second asks "changed outside of MonacoFrame … overwrite?".
- [ ] Close button of one window (two windows open): "Close this window?" (unsaved files: the usual dialog); the other window stays; after a restart that window does not come back.
- [ ] File > Quit with two windows: the first asks "Quit MonacoFrame?", then the second window comes to the front and asks its unsaved files (none: it closes without a question); after a restart both come back. Cancel in the second window: the quit stops, the first window is closed, the second stays.
- [ ] Cmd+Q (macOS) and Ctrl+Q (Linux) do the same as File > Quit. About (macOS menu bar) shows the dialog in the window that is in front only.
- [ ] Setting "Windows at start": *All* (both come back), *The one used last* (only the window used last), *None* (one empty window). A window that was moved to the second monitor comes back there; with that monitor unplugged it comes back on screen.
- [ ] Start the program again while it runs (`monacoframe <folder>` in a shell, or double-click a file in the file manager): no second program; a window opens in the running one (an open folder: that window comes to the front). Linux without a session bus, or with `MONACOFRAME_NO_SINGLE_INSTANCE=1`: every start is a program of its own.
- [ ] View > Open in Browser in the second window serves the folder of that window; after that a reload in the browser tab from the first window shows the other folder (known limit).
- [ ] 12 windows are open: another New Window shows "At most 12 windows can be open."

**Tables** (`daten/FORMAT.md`; the example projects: `node tools/make-daten-demo.mjs <folder>`; the expected result of each file is in `grenzfaelle-demo/ERWARTET.md`)
- [ ] Open the folder `kunden-demo`, then `.monacoframe\daten\kunden.daten.json`: it shows as a list (button "View" in the status line); click a header: up, down, the order of the file; `Ctrl+Shift+V` switches to the source and back. A file `x.daten.json` outside `.monacoframe` is a normal text file.
- [ ] Open the files of `grenzfaelle-demo\.monacoframe\daten`: umlaute, werte (⚠ marks), the broken ones (a message instead of a list, with the reason), `d-api-neuer` (read only). `gross` shows the first 5000 of 20000 records and stays fluent.
- [ ] Form: a click on a row opens the record beside the list (the row is marked); Esc closes it. Change a field and Save (button, `Ctrl+S` or `Ctrl+Enter`): the list shows it, the tab has no dot (it is saved), the file in a second editor shows only that line changed. In the source `Ctrl+Z` takes the change back.
- [ ] Wrong values: a rating of 9, "abc" or 2,5 in a whole-number column, a date like 31.2.2026, a name left empty (required): each says why under its field and nothing is written. `5.1.2026` in a date is saved as `2026-01-05`; `2,5` in a number is saved as `2.5`.
- [ ] "New record": the default values are in the fields (`status` "neu"); after Save the record is at the end with the next number (`nextId` is 1 higher). Delete asks; Cancel keeps it; after Delete the number is not used again (the next new record gets the next higher one).
- [ ] The form is closed by another tab, by the source view, and asks before it discards a change you made (Esc, another row, "New record").
- [ ] Change the data file in another program while the form is open, then Save: "changed outside" asks; Cancel keeps the form open and writes nothing; Overwrite writes. Make the file read-only (Windows: Properties, Read-only) and Save: an error in the message bar, the form stays open, the tab has no unsaved change.
- [ ] `crlf.daten.json` is saved with LF, `bom.daten.json` without BOM (status line: "LF", "UTF-8"); `unbekannt.daten.json`: after saving a record `legacy`, `z` and `rest` are still in the file.

**Menus and keys**
- [ ] Every menu item does what it says, with the mouse and with Alt+letter, arrows, Enter, Esc (Windows, Linux).
- [ ] Alt pressed and released alone does nothing odd (WebView2 / GTK).
- [ ] Edit > Paste (menu) works, not only Ctrl+V. If not, the menu needs the clipboard of Go.
- [ ] Toggle Line Comment works on a German keyboard; the keys shown in the menus are the ones that work.
- [ ] Ctrl+= / Ctrl+- / Ctrl+0 change the font size (also with the numpad and on a German keyboard).

**Settings**
- [ ] Each setting works at once and is still there after a restart: theme, language, font size, font (pick one from the list, "System font", or "Custom …" with the name of an installed font; "Default" goes back; also in the hex view and in View > Show as HTML), line height (100 to 250 percent; the editor and the hex view follow at once, 150 is the default), tab width, spaces/tab, detect indentation, word wrap, minimap, scroll bar, whitespace.
- [ ] Theme "like the system" follows the system when you switch it while MonacoFrame runs.
- [ ] Language: menus, dialogs, status bar and the open settings page change together.
- [ ] Color schemes (Settings, General): pick a light and a dark one (e.g. morning, desert); with Appearance "like the system" the right one follows the system. Editor, tabs, side bar, status bar, the menus and the dialogs (Quick Open, Help) all take the colors; the text stays readable. "Reset" brings back MonacoFrame's colors.
- [ ] Contrast: with evening, koehler, blue, zaibatsu (dark) and catppuccin, retrobox (light) the chosen line of a menu, of Quick Open and of the color theme list is easy to read; hints and the key names in the menus are dimmed but readable; an error message (e.g. try to open a folder that is gone) is readable.
- [ ] Hex view: open a .exe/.zip/.pdf (or any file with zero bytes) from the tree, with Ctrl/Cmd+P and with Open: it shows as hex and ASCII (red control characters, orange bytes from 80), a file above 64 KB has working section buttons, a file of several hundred MB opens at once; View > Hex View on a text file shows its bytes and a second click brings the editor back (cursor kept); with unsaved changes it says so; the item is checked and grayed for a file that is binary anyway; Ctrl/Cmd+S does nothing; text can be selected with the mouse and Ctrl/Cmd+A selects the lines; compare the first lines with `xxd` or `Format-Hex`.
- [ ] SVG: a .svg file (tree, Open, command line) opens as text in a tab, in the view (a light check pattern, the picture fills the window); the button in the status bar says "View", a click (and Ctrl/Cmd+Shift+V) shows the source and back; typing in the source changes the view; a file with `<script>` or `onload` gives the message naming them, a file of Inkscape alone gives none; a **\*** follows the name of such a file in its tab (it goes away after Clean SVG) and in the file tree; Edit > Clean SVG removes them as one step (Ctrl/Cmd+Z brings them back), a text that is no XML says so; the view runs and loads nothing (a `<script>`, an external `href`).
- [ ] View and source: open a .md file: it starts in the view, front matter at the top is a folded box with the title; the status bar button, View > Show Source (and Ctrl/Cmd+Shift+V) switch to the source and back at the same place; the item is grayed for other files and absent for .html; a new tab (Ctrl/Cmd+N) starts in the source; the choice is kept after a restart; the color theme changes the page; images and a style sheet beside the file show, a picture from the web shows its description; a link to `#heading` scrolls, a web link opens the system browser, a link to a .md file opens it in a tab; Ctrl/Cmd+S and Ctrl/Cmd+P work with the focus in the view; the right click in the editor, on the tab and in the view offers the switch.
- [ ] View, more: a double click on a paragraph of Markdown goes to the source with the cursor in its line; in a .md file `<p align="center"><img src="logo.png"></p>`, `<details>` and a task list show, `<script>` and `<img onerror=…>` do nothing; the arrow keys and Page Up/Down scroll the view.
- [ ] Browser: with a folder open, View > Open in Browser (menu, context menu of editor and tab, and of a file in the file tree) opens a .html, a .md (as a page, with images), a .txt and a .png at their addresses; the message at the top gives the address of the server; a file in a sub-folder opens at `name.localhost`; a file outside the opened folder says so (an .html file opens as a file of the system); unsaved changes give the note that the browser shows the saved file. Closing MonacoFrame ends the server.
- [ ] Printing: View > Show as HTML for a source file (with a light and with a dark color scheme, with the standard colors and with a scheme of Vim), a .md file, an .svg file and an .html file: the page opens in the browser with line numbers (code) or as the view shows it; the browser's print preview is black on white, dark schemes without colors; the temporary folder `monacoframe-html-…` is gone after quitting.
- [ ] Pictures: open a .png with transparency, a .jpg, a .gif, a .ico and a .webp from the tree, with Ctrl/Cmd+P and with Open: each shows in a tab (type, pixels and size in the status bar), a click toggles real size, a big one scrolls; the text tabs and the settings page still work next to it (switch back and forth, the editor is back with the cursor); Ctrl/Cmd+S on a picture does nothing; closing it and restarting MonacoFrame restores it; a damaged file named x.png gives a message and no tab; the colors of all schemes look right around it (dark scheme: the checkerboard follows the scheme).
- [ ] Color theme (File > Color Theme Light … / Dark …, sorted by name, one look each; Ctrl/Cmd+K, Ctrl/Cmd+T opens the list of the look that is shown): also with the cursor in the file tree. Up/Down change the whole window at once, Esc brings the old colors back, Enter keeps the theme (it is still there after a restart); a theme of the other look (light/dark) switches the look; after Esc or Enter typing in the editor works at once (no key is lost). On macOS the keys are Cmd+K, Cmd+T.
- [ ] Syntax colors like Vim (Settings, Editor): with a Vim scheme (e.g. desert) open a C, Python, HTML, Markdown, shell and JSON file and compare with gVim; an unsaved file has Monaco's colors until it is saved with a name (Save As x.py); the switch in the settings turns it off and on; typing in a large file (10000 lines or more) stays fluent, also at its end, and the colors are right after scrolling a long way down (compare with gVim); a file of an unknown type keeps Monaco's colors.
- [ ] The settings page: opens with Ctrl/Cmd+, as a tab, search finds settings (try "tab", "dark"), a changed setting shows a bar and "Reset", Esc / Ctrl/Cmd+W / × / a click on a file tab close it and the editor is back with the cursor in it.
- [ ] A damaged `settings.json` (type some nonsense in it): MonacoFrame starts with the defaults.

**Install** (see the README)
- [ ] The install script: fresh install, update while the program runs (it waits), remove. Start menu / application menu / Launchpad entry has the icon.
- [ ] Settings are still there after update and after remove.
- [ ] Queries: open the folder `kunden-demo`, then `.monacoframe\abfragen\aktive-kunden.abfrage.json`: it shows as a list (button "View"), with the rules in words, a link "Table: Kunden" and the records that fit; a click on the link opens the data of the table in a new tab. `kunden-pro-status` shows groups with their number, `vip-kunden` and `handwerk` a filter on a tick and on a list, `offene-aufgaben` two sort keys.
- [ ] A click on a header sorts the shown result (arrow; up, down, back to the order of the query); the file is not changed. A click on a row opens nothing (no form).
- [ ] Change a value in the data of the table, save, then switch the query to Source and back to View: the result shows the change (no live update; an unsaved change is not seen).
- [ ] Edit the query in the source (a new condition, `limit`, `groupBy`), save, View: the result follows. Wrong ones in `grenzfaelle-demo\.monacoframe\abfragen` (`abfrage-feld`, `-operator`, `-wert`, `-verschachtelt`, `-ohne-tabelle`, `-tabelle-kaputt`, `-json`, `-api-neuer`): a message with the place ("Condition 1") and the reason, nothing is run; `abfrage-ok` and `abfrage-gruppe` show ⚠ marks for wrong values. A query on a table without data file shows "No record fits the conditions."
- [ ] View > Show as HTML on a query: the browser shows the same page without a button for new records. Dark and light color schemes are readable.
- [ ] Care of tables (`daten/FORMAT.md`, "Verwaltung"), in a copy of `kunden-demo` (the tests change files): right click on the folder `tabellen`, `abfragen`, `.monacoframe` or the project folder: "New Table …" and "New Query …" are there (not on other folders). New Table "projekte": the file appears in the tree, opens, has one column `name`. A bad name ("Projekte", "a b", "con") or a taken one is refused while typing, the button stays off.
- [ ] New Query …: with more than one table a list asks which; the new query opens and shows "No record fits …" or the records. Right click on a table or data file: "New Query for This Table …", "Duplicate Table …" (copy with data; check that the original's queries were not copied), "Rename Table …" (F2), "Delete Table …" (Delete). On a query: "Duplicate Query …" and Rename (F2) asks for the name only.
- [ ] Rename a table while one of its queries is open in a tab: it says which file and does nothing; close the tab, try again: table, data, the `table` in the queries and the form follow, and the queries show the new table name. The table or data file may stay open in a tab: it follows.
- [ ] Delete a table: the question lists the queries, forms, data and table; Cancel keeps everything; "Move to Trash" removes them (check the trash) and closes their tabs. On a system without trash it then asks about deleting for good.
- [ ] Windows: names with the system's own rules (an existing file "x.tabelle.json" on a case-insensitive disk), long paths, a project on a network drive: each operation either works or says why.
