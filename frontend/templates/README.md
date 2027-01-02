# Templates

Pages of HTML and CSS that the program makes are files here, not texts in the JavaScript.

- A file is `<name>.html` with places `{{name}}` (letters, digits and `_`). `fill()` in `frontend/js/preview/template.js`
  puts the values in, in one pass over the template: a `{{name}}` inside a value stays as it is.
- A value goes in as it is. The one who makes the value escapes it for the place where it goes (HTML text, CSS): a
  template cannot know.
- A place that has no value, a value that has no place and a `{{` that is no place are mistakes of the program: `fill()`
  throws.
- One brace of CSS is no place. A place before a closing brace reads `{{name}}}`.
- The files are read once, when the window starts (`loadTemplates()`), so a function that makes a page does not wait.
- A new file is added to `TEMPLATE_NAMES` in `template.js`; `frontend/embed.go` carries this folder; `tools/test-logic.mjs`
  checks that the list and the files are the same.
