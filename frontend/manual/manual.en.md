# MonacoFrame manual

- [What MonacoFrame is](#what-monacoframe-is)
- [The first start](#the-first-start)
- [The window](#the-window)
- [Keys](#keys)
- [Files and folders](#files-and-folders)
- [View and source of Markdown and SVG](#view-and-source-of-markdown-and-svg)
- [Browser and printing](#browser-and-printing)
- [Pictures and hex](#pictures-and-hex)
- [Color schemes](#color-schemes)
- [Own color schemes](#own-color-schemes)
- [Plugins](#plugins)
- [Settings](#settings)
- [What is saved](#what-is-saved)
- [Limits](#limits)

## What MonacoFrame is

MonacoFrame is a simple editor in its own window. The editing is done by Monaco, the
editor of VS Code, so typing, selecting, find and replace work as you know them. MonacoFrame
adds the window around it: menu bar, file tree, tabs, a status bar, a view of Markdown and SVG, and
settings. It has no extensions, no terminal and no Git view, on purpose.

## The first start

On the first start the window shows a start view with a few buttons (Open Folder, Open File, New File,
Recent Folders), not an empty file. Use **File > Open Folder …** to choose a
folder: its files appear in the file tree on the left, and a click opens a file in a tab.
You can also start MonacoFrame with a folder or files on the command line:

```
monacoframe C:\work\project
monacoframe notes.md todo.txt
```

Files and folders named on the command line come on top of the last session.

## The window

### Menu bar

File, Edit, View, Go and Help. The menus are part of the page, so they are the same on Windows,
Linux and macOS. Click, or press Alt and a letter (Alt+F, Alt+E and so on on Windows and
Linux; the letter is underlined while Alt is held), then use the arrow keys, Enter and Esc.
**Help > Keyboard Shortcuts** lists all shortcuts. It is made from the menus,
so it is always right. **Help > Manual** shows this manual in your browser, in the language of the program.

### File tree

Click opens a file in a tab. In the tree the arrow keys, Enter and Space work. The folders
`.git`, `node_modules`, `.svn` and `.hg` are not shown.
The tree reads the folders again when the window gets the focus, and with the reload button.
The side bar is shown or hidden with **View > Side Bar** (Ctrl/Cmd+B).

### Tabs

Every open file is a tab, marked when it has unsaved changes. Ctrl+Tab and Ctrl+Shift+Tab
switch between the tabs.

### Status bar

Line and column, the encoding, the line ending and the language of the file.

### Context menus

Right-click works as in VS Code. **A tab:** Close, Close Others, Close to the Right, Close
Saved, Close All, Copy Path, Copy Relative Path, Reveal in File Explorer (Finder, file manager),
Reveal in Side Bar. **The tree:** New File, New Folder, Reveal in File Explorer, Cut,
Copy, Paste, Copy Path, Copy Relative Path, Rename (F2) and Delete. A new name is typed in the row
itself. Delete asks first and moves the item to the trash of the system; where that is not
possible it asks again before deleting for good. Open tabs follow a rename or a move. Cut and Copy
work inside the tree, one item at a time. **The editor:** the usual clipboard actions, Word
Wrap, and the entries of the view and the browser below.

## Keys

Ctrl on Windows and Linux, Cmd on macOS. There are no special keys of MonacoFrame beyond
those of the menus.

| Key | What it does |
| --- | --- |
| `Ctrl+N` | New file |
| `Ctrl+Shift+N` | New window |
| `Ctrl+O` | Open file |
| `Ctrl+S`, `Ctrl+Shift+S` | Save, Save As |
| `Ctrl+W` | Close the file (the tab) |
| `Ctrl+Tab`, `Ctrl+Shift+Tab` | Next, previous tab (also `Ctrl+PageDown`, `Ctrl+PageUp`) |
| `Ctrl+P` | Quick Open |
| `Ctrl+G` | Go to line |
| `Ctrl+B` | Show or hide the side bar |
| `Ctrl+,` | Settings |
| `Ctrl+K`, then `Ctrl+T` | Color themes of the look that is shown |
| `Ctrl+Shift+V` | View or source of Markdown or SVG |
| `Ctrl+F`, `Ctrl+H` | Find, Replace (on macOS `Alt+Cmd+F` for Replace) |
| `Alt+Up`, `Alt+Down` | Move the line |
| `Shift+Alt+Down` | Duplicate the line |
| `Shift+Alt+F` | Format Document (JSON files) |
| `Alt+Click`, `Ctrl+Alt+Up/Down` | More cursors |
| `Ctrl+Plus`, `Ctrl+-`, `Ctrl+0` | Larger, smaller, normal font |
| `F2` | Rename in the file tree |
| `Ctrl+Q` | Quit all windows (Linux; Cmd+Q on macOS) |

Everything else is Monaco, with its usual keys: `Ctrl+Z` undo, `Ctrl+D` the next
match, `Ctrl+/` comment and so on.

## Files and folders

### Quick Open

`Ctrl+P` opens a small window: type a few letters of a file name, or of its path
(`js/set`), and the files of the open folder appear, best match first. Up and Down
choose, Enter opens, Esc closes. With an empty field the files of the open tabs come first. The
list is read again every time, so new files are found. At most 20000 files are searched.

### Open Recent

**File > Open Recent Folders …** and **Open Recent Files …** list the folders or the files you opened last,
the newest first. Type a few letters to search, Enter opens. A folder replaces the open one (the open
files are closed first, with one question about unsaved changes); a file opens in a tab. What is open
already is not listed, and neither is what cannot be found now. **Clear Both Lists** at the end empties
both lists.

### Another folder

Opening another folder (File > Open Folder or Open Recent Folders) closes the open files first. If some of
them have unsaved changes, one dialog names them: Save All, Don't Save or Cancel. Cancel keeps everything
as it was. Two open files with the same name show their folder beside the name in the tab
(`main.go  src`).

### Closing files and folders

**File > Close File** (`Ctrl+W`) closes the tab that is shown. There is no empty "Untitled" file left behind: after the last file
the window shows the start view (without a folder) or an empty place (with a folder). **File > Close Folder** closes all files
(with one question about unsaved changes, like opening another folder) and empties the file tree. Both are off when there is
nothing to close.

### Closing and unsaved files

Closing a window (and Quit, Cmd+Q on macOS) asks once, in one dialog that names the files with unsaved
changes: Save All, Don't Save or Cancel. Without unsaved changes it asks "Close this window?" or "Quit MonacoFrame?".

### Several windows

**File > New Window** (`Ctrl+Shift+N`) opens another window next to this one, without a folder. **File > Open Folder in New
Window …** asks for a folder and shows it in a window of its own. In the list of **Open Recent Folders …** `Shift+Enter`
does the same. If another window shows that folder already, that window comes to the front. So you can work in two folders side by
side: put the windows next to each other with the means of your system (on Windows `Win` + arrow keys). Up to 12 windows can be open.

Every window has its own folder, tabs and side bar. They share the settings (a change in one window is taken over by the
others at once), the lists of recent folders and files, and the color schemes. The title of a window names the file and the
folder. If the same file is open in two windows and you save it in both, the second window finds that the file was
changed (see "Files changed by another program") and asks before it overwrites anything.

- **Closing a window** with its close button (`Alt+F4` on Windows) closes that window only; it does not come back at the next start.
  The last window closes MonacoFrame.
- **File > Quit** (`Cmd+Q` on macOS, `Ctrl+Q` on Linux) asks every window in turn, this one first, about unsaved changes. All windows
  come back at the next start. Cancel in any window stops the quit.
- **Starting MonacoFrame again** (opening a file or folder from the file manager, or `monacoframe C:\work\site` in a shell) opens a window in
  the program that is running instead of a second program.
- **View > Open in Browser** has one site folder at a time: that of the window that last opened a folder or used it.

### Files changed by another program

Every file has a fingerprint from the moment it was read or saved. Before saving, MonacoFrame
compares it with the file on disk. If another program changed the file in the meantime, a dialog
asks: Overwrite, Save As, or Cancel. The check happens on saving only; open tabs are not
reloaded by themselves.

### The session

On the next start MonacoFrame shows the windows where they were (if that place is still on a
screen), each with the folder of the tree, the side bar, and the tabs with their files and cursors. Files
that are gone are left out. Texts that were not saved are not remembered: closing asks about
them. The setting **Windows at start** says which windows come back: all, only the one used last, or none (one empty window).

## View and source of Markdown and SVG

A file ending in `.md`, `.markdown` or `.svg` shows either its **source** (the editor) or its **rendered
view**. **View > Show Source** / **Show Rendered View** (`Ctrl+Shift+V`), the button "View" / "Source" at the
right of the status bar and the context menus of the editor, the tab and the view switch. A file that you
open starts in the view; a new tab without a file starts in the source. Each tab remembers its choice,
also after a restart, and the place in the text stays when you switch.

- **Markdown:** a double click on a block goes to the source, with the cursor in its line.
- **Links:** `#name` scrolls to a place in the page, a web address opens in
  the browser of the system, a link to a file beside it (a `.md` file, say) opens it in a new
  tab.
- **Front matter:** the fields at the top of a file (`---` ... `---`, `+++` ... `+++` or a JSON object, as Hugo
  and Jekyll use them) are shown as a folded box with the title.
- **HTML in Markdown:** a short list of safe tags stays (`<details>`,
  tables, aligned images, task list check boxes); scripts, event attributes, styles and forms are
  removed.
- **SVG** is text and is edited as text. When a file that you open or save contains scripts, event
  attributes, embedded HTML or web addresses, a message at the top names them and a **\*** follows its name in the tab and in the
  file tree; the view never runs or loads any of it. **Edit > Clean SVG** removes them (and editor data such as Inkscape's) as one step that
  you can undo.
- **HTML files** have no view; **View > Open in Browser** shows them.

Nothing in the view can run. It has no scripts, a strict content policy, and what would load
or lead somewhere is removed. Style sheets, images and fonts beside the file are read from the
opened folder (or the folder of the file) and put into the page; pictures from the web are never
loaded, their description is shown instead.

## Browser and printing

Two entries of the View menu (also in the context menus of the editor and the tab, and
**Open in Browser** in that of a file in the tree) show a file in your browser.

### Open in Browser

Shows the saved file at its address on a small **web server**, like the one at a
hoster. The folder in the file tree is the site (`http://localhost:8080/`; if that port
is taken the next free one up to 8099, and the message at the top says which). Every sub-folder is a
site of its own: `shop/` is at `http://shop.localhost:8080/`, so links such as
`/css/style.css` work as they will at the hoster, scripts run, and `fetch()` works.
A folder shows its `index.html`, nothing is listed. A Markdown file is shown as a page, with
its local images; `?raw` at the end of the address gives the text. The browser shows the file
on the disk: unsaved changes are not in it, and a change shows after a reload.

The server listens on `127.0.0.1` only, answers only to the names
`localhost`, `127.0.0.1` and `*.localhost`, reads files and writes
nothing. Files and folders whose name starts with a dot (`.git`, `.env`) are never
sent, and no link leads out of the folder. It starts with the first use and ends with MonacoFrame.

### Show as HTML (for printing)

Makes a page **for printing** and shows it in the browser, where you print it or save it
as PDF. For a Markdown or SVG file it is the page as the view shows it. For any other file it is the
text with the colors of the editor and line numbers; long lines wrap. On paper it is black on white;
with a dark color scheme the syntax colors are left out too, a light scheme keeps them. The page is a
copy: show it again after a change.

## Pictures and hex

A file ending in .png, .jpg, .jpeg, .gif, .bmp, .ico, .webp, or .avif opens in a tab as a picture,
all of it in the window and never larger than it is. A click shows its real size, a second click goes
back. A checkerboard shows the transparent parts, and the status bar names the type and the size.
A picture cannot be edited. (SVG is text: see above.)

A file that is no text (programs, archives, documents) opens as **hex and ASCII**, read
only:

```
00000000  25 50 44 46 2d 31 2e 37  0a 25 e2 e3 cf d3 0a 31  |%PDF-1.7.%.....1|
```

Buttons move through the file, which is read in sections, so a file of any size opens at once. Control
characters are red and the bytes from 80 on (umlauts, byte order mark, no-break space) are orange, so
hidden characters stand out. **View > Hex View** shows any file this way, also a text or a
picture, and takes it back.

## Color schemes

**File > Color Theme Light …** and **Color Theme Dark …** each open a list of the color schemes of that
look, sorted by name. `Ctrl+K`, then `Ctrl+T` opens the list of the look that is shown now. Up and Down show
the theme at once on the whole window, Enter keeps it, Esc brings back the old one. Typing searches. A theme
from the other look's list switches the look as well.

The 34 color schemes are the ones of [Vim](https://www.vim.org)
(`desert`, `evening`, `habamax`, `retrobox` and so on, with
the names Vim gives them), plus **MonacoFrame** as the standard. They color the editor, the
tabs, the side bar and the dialogs. Since the colors come from Vim, which does not care for this window,
MonacoFrame works out the colors of a chosen line, of messages and of dimmed text so that they are always
easy to read (contrast of at least 4.5:1). The colors of the code stay as Vim has them.

**Syntax colors like Vim** (a setting in Editor): with a color scheme of Vim chosen, the code
is colored with the syntax rules of Vim itself, so it looks as it does in gVim. Vim does not have to be
installed. It works for 87 languages and formats; any other file keeps the colors of Monaco. The rules are the plugin
**Syntax colors like Vim**, which is not part of the program (see Plugins); without it the setting does nothing.

### Own color schemes

**File > New Color Scheme from the Current One …** copies the scheme that is shown (any of the
34, or MonacoFrame) into a new file. It asks for a name first; the name is shown in the lists and is the
name of the file (`My Desert` becomes `My-Desert.json`). Then the scheme is chosen
and the file opens in a tab. Change a color and save: the
editor and the window change at once. If the file has a mistake, the last good colors stay and the message
bar names the file and the place. Your schemes are in the lists of Color Theme Light … / Dark … and in the settings, marked
“custom (vim)” or “custom (monaco)”.

The files are in your home folder, like the ones of VS Code: `~/.monacoframe/themes/vim` and
`~/.monacoframe/themes/monaco` (on Windows `C:\Users\<name>\.monacoframe\themes`).
The folders are made with the first file. A new file never replaces another one
(a name that is taken is refused). MonacoFrame reads normal
`.json` files only, 50 of each kind at most, 64 KB each.

**vim/ – the colors of a color scheme of Vim.**

```
{
  "name": "desert custom",
  "type": "dark",
  "base": "desert",
  "colors": { "background": "#333333", "foreground": "#ffffff" },
  "syntax": { "Comment": "87ceeb", "Statement": "f0e68c b", "Constant": "ffa0a0" }
}
```

`base` is one of the 34 schemes: whatever the file leaves out comes from it, so
`{ "base": "desert", "syntax": { "Comment": "ff0000 i" } }` is a whole scheme. Without
`base` the file needs `type` (`light` or `dark`). The other keys of
`colors` are `selection`, `lineHighlight`, `lineNumber` and
`cursor`; `window` sets `bar`, `line`, `accent`,
`errorBg` and `errorFg` (the tabs, the borders and the highlight of the window). A color in
`syntax` is `rrggbb` and then `b` (bold), `i` (italic) or
`u` (underline). It works with Syntax colors like Vim, and for the languages that only Monaco knows.

| Group | Colors |
| --- | --- |
| `Normal` | text that nothing else colors |
| `Comment` | comments |
| `Constant` | strings, numbers, constants |
| `Special` | escapes in strings, regular expressions |
| `Statement` | keywords, tags, keys in JSON and YAML |
| `PreProc` | directives, annotations, meta |
| `Type` | types, attribute names |
| `Identifier` | variables, predefined names |
| `Underlined` | links |
| `Error` | invalid text |

**monaco/ – what Monaco's `defineTheme` takes.** A copy of MonacoFrame itself is one of these:

```
{
  "name": "MonacoFrame custom",
  "base": "vs-dark",
  "inherit": true,
  "rules": [{ "token": "comment", "foreground": "6a9955" }],
  "colors": { "editor.background": "#1e1e1e", "editor.foreground": "#d4d4d4" }
}
```

`base` is `vs`, `vs-dark`, `hc-black` or `hc-light` and decides
whether the scheme is light or dark. `rules` color Monaco's tokens (`token`,
`foreground` as `rrggbb`, `background`, `fontStyle`), `colors`
are the colors of the editor (`editor.selectionBackground`, `editorLineNumber.foreground` and
so on, the names of VS Code and Monaco). `window` works as above. Such a scheme colors with
Monaco's own rules, not with the ones of Vim.

## Plugins

A plugin brings something extra to MonacoFrame. The 34 color schemes of Vim are the plugin **Vim color schemes**, the light scheme
**NetBeans Earth** (white background, dark blue keywords, orange strings) is a plugin too; both
come with the program. **Help > Plugins …** lists the plugins that are loaded, where the plugins of your own are, and what
is wrong with a plugin, if something is.

In that window each plugin has a button **Switch off** (or **Switch on**); the plugins that come with the program
cannot be deleted, but they can be switched off. Your own plugins also have **Remove** (it asks first and deletes the folder). **Install from folder …**
and **Install from ZIP …** at the bottom take a plugin from a folder or a `.zip` file and put it into your plugin folder; a plugin with the
same id is replaced, so this is also how you update one. A change works at once, in all windows. If a color scheme that you use
is gone because its plugin is off or removed, the standard colors come back. Color schemes of your own that name a scheme of a
plugin as their `base` (for example `"base": "delek"`) are not offered while that plugin is off; they come back when it is switched on.

A plugin is a folder with a file `plugin.json`. Your own plugins go into `~/.monacoframe/plugins`
(on Windows `C:\Users\<name>\.monacoframe\plugins`), one folder for each:

```json
{ "api": 1, "id": "mine", "name": "My colors", "version": "1.0.0",
  "contributes": { "schemes": "schemes.json" } }
```

`id` is the name of the folder (lower case letters, digits and `-`). A plugin with the id of one that comes with the program
replaces it. Most plugins only bring data (color schemes), they cannot run
code. A plugin that colors text brings program code (a JavaScript module): MonacoFrame asks before it installs one, and only
plugins that you trust should be installed. If a plugin or one of its schemes has a mistake, the message bar says so at the start and **Help > Plugins …** shows
the place; the rest still works.

The plugin **Syntax colors like Vim** is in the folder `optional-plugins/vim-syntax` of the MonacoFrame repository (6.6 MB, it is not part of the program). Install it with
**Help > Plugins … > Install from folder …**; switch it off or remove it and the editor goes back to the colors of Monaco.

If the plugin **Vim color schemes** is missing, only the standard colors are there, and a setting that names a
scheme of the plugin goes back to the standard colors.

## Settings

**File > Settings …** (`Ctrl+,`) opens the settings page, like in VS Code. It has a tab
of its own (close it with Esc, `Ctrl+W` or the × of the tab). At the top is a search box, at the left
the categories, and each setting has a title, an explanation and its control. A setting that differs from
the default has a bar at its left edge and a Reset link; Reset all restores the defaults. Changes work
at once.

| Setting | What it does |
| --- | --- |
| Appearance | Like the system, light or dark |
| Color schemes | One for the light look and one for the dark look, also your own |
| Language | Automatic, German or English (the built-in menus and the find box of Monaco stay English) |
| Windows at start | Which windows come back at the next start: all, the one used last, or none |
| Font size | 8 to 40 pixels (also Ctrl+Plus, Ctrl+-, Ctrl+0) |
| Font | A list of known fonts, the font of the system, or an own name. It is used in the editor, the hex view and the print page. A font that is not installed gives the default font. |
| Line height | The distance of the lines in percent of the font size, 100 to 250 (150 is the default: at font size 14 a line is 21 pixels high). It is used in the editor and the hex view. |
| Tab width, spaces, detect indentation | How a tab is shown and what the Tab key inserts |
| Word wrap | Also in the View menu and the context menu of the editor |
| Minimap | The small overview at the right edge |
| Scroll bar | Can be hidden; scrolling by wheel, touch pad and keys still works |
| Show whitespace | None, selection or all |
| Syntax colors like Vim | On or off |

## What is saved

Three files in the settings folder of your user: `settings.json`, `session.json` and
`recent.json` (the lists of File > Open Recent Folders / Files). Your own color schemes are not there but in
`.monacoframe/themes` in your home folder (see [Own color schemes](#own-color-schemes)).

| System | Folder |
| --- | --- |
| Windows | `%AppData%\MonacoFrame` |
| Linux | `~/.config/MonacoFrame` |
| macOS | `~/Library/Application Support/MonacoFrame` |

A wrong or missing value in `settings.json` is replaced by the default. Deleting
`session.json` starts clean. The session is written a second after a change, so a crash loses
almost nothing.

## Limits

- Text files in UTF-8, up to 20 MB. A file with mixed line endings gets one kind when saved.
- Pictures up to 32 MB. Pictures and hex are shown, not edited.
- No extensions, no terminal, no Git view, no search across all files. Use your terminal for those
  (`git`, `grep`); start MonacoFrame again for another folder.
- MonacoFrame is MIT licensed. The color schemes and the Vim coloring come from Vim and are under the
  Vim license. All components are listed in
  [THIRD-PARTY-NOTICES.md](https://github.com/r11s/monacoframe/blob/main/THIRD-PARTY-NOTICES.md).
