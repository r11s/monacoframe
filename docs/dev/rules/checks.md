# The checks

The rules are checked by tools. Where no tool can do it, a person does it when a change is read (marked `review`).

**C1. Biome helps, it does not decide.** [Biome](https://biomejs.dev/) finds many inconsistencies, but it does not know
all our rules. It runs as `biome lint` (it only reads) and never with `--write` or `--fix` on a whole project without a
look at what it changes.

**C2. Our own checker does the rest.** A small script in Node, `tools/check-rules.mjs`, reads the files of
`frontend/js/` and says file, line and column for every violation of a rule that Biome does not know: arrow functions
and functions without a name, `class`, `this`, `while`, `forEach`, `map`, `.then`, a calculation or a call in `${...}`,
a `+` next to a text, a `catch` that does nothing and says nothing (E4), a name of one or two letters (F6), a `parseInt`, `parseFloat` or a `+` in front of a value (T8), HTML or CSS of more than 8 lines in the code (T9), and the like. It cuts the text into tokens (`tools/rules/lexer.mjs`, no parser), so it is not
fooled by the same words in texts, comments and regular expressions. There is no way to switch a rule off in the code;
an exception is a rule that is changed in these documents.

**C3. `testdata/` proves the checker.** `tools/testdata/rules/bad/` holds code that is wrong on purpose and
`tools/testdata/rules/ok/` code that must pass; `tools/test-rules.mjs` checks that every piece is found, and also tests the
lexer, every rule with small pieces of code, the baseline and the command (TS5). If a rule is added, a piece of wrong
code is added with it. The test was itself checked by sabotage: 16 faults built into the checker were all found.

**C4. The existing checks get the rule checks as a step.** The TaskFrame tasks `check-all` and `check-window` (in
`.tasks/`) run the checks in the order of C9 and stop at the first one that fails, so a broken rule stops the build like a
red test does. `npm test` also runs
`tools/test-rules.mjs` and `tools/test-syntax.mjs`. The scripts `scripts/test-and-build.*` run the checkers of the rules and of the syntax after `npm test`; Biome is
not part of them, because it is a program of its own and not everybody has it.

**C5. Types are not checked by a compiler.** We do not use `tsc` for MonacoFrame. The rules, Biome, our checker and the
tests carry the work.

**C6. The baseline lets old code pass, never new code.** The code was written before the rules, so the checker knows
how many violations of each rule each file has today: `tools/rules-baseline.json`. A file that is not in the file may
have none. The check fails when a file has more violations of a rule than the baseline says. `node tools/check-rules.mjs
--write-baseline` lowers the numbers after a conversion and refuses to write when a number would go up. When the last
file is converted the baseline is empty and the file is deleted. `node tools/check-rules.mjs --list` shows every
violation, whatever the baseline says; `node tools/check-rules.mjs <file or folder>` checks only that place.

**C7. A rule is a must or advice.** F6, F7 and T2 are advice (the set `ADVICE` in `tools/rules/rules.mjs`): `check-rules` shows
them in a list after the summary line and with `--list`, but they never fail the check and they are not in the baseline.
Every other rule must hold. The new code of the checker itself follows advice as well (a test says so).

**C8. The syntax of the other files is checked too.** `tools/check-syntax.mjs` reads the HTML, CSS, Markdown, JSON and SVG
files of the project (not `vendor/`, `node_modules/`, `testdata/`, `temp/`, `_to_delete/`, `dist/`) and says file, line and column of every error in the
syntax, in the style of `check-rules`. It does not judge the looks: no colors, no sizes, no layout, because there are too
many opinions about them. What it checks:

- **HTML and SVG:** comments, tags and quotes are closed, start and end tags fit (end tags that HTML lets you leave out are
  fine), no attribute twice, ids are unique, a whole page has a doctype, a title and a charset, an SVG file has `xmlns`,
  `<div/>` is not written (HTML ignores the slash).
- **CSS:** comments, strings, parentheses and blocks are closed, every line in a block is `name: value`. The names,
  values and selectors are asked from Chromium (Playwright), the judge of what CSS is, so there is no list of names to
  keep. Without Playwright the check says so and goes on with the rest. The places `{{name}}` of the files in
  `frontend/templates/` are filled with valid values first (`CSS_PLACES` in the tool).
- **Markdown:** it is read with the same `marked` and the same heading ids as the app. Code fences are closed, a
  reference link has its definition, every row of a table has as many cells as the header (a `|` in a code span splits a
  cell too: write `\|`), and the HTML inside the text has no broken tag.
- **Links, in HTML and Markdown:** a `#anchor` needs its heading or id in the same file, a file needs to exist, and
  `file#anchor` needs the anchor in that file.
- **JSON:** it parses. **All files:** no byte order mark, no CR.

It does not check: links to other sites (there is no network), links that start with `/` (the root of a site is not
known), CSS in `<style>` and `style="..."`, JavaScript, code in Markdown, and whether an image shows what it should.

There is no baseline: the files were clean when the check was built (it found one broken table cell in `decisions.md`, now
fixed), so a syntax error is fixed, not counted. The tests are `tools/test-syntax.mjs` and `tools/testdata/syntax/`
(`ok/` must pass, `bad/` must be found at the lines of the test); every code below is provoked by a test, and a test
compares this list with the codes in the tool.

**C9. The order of the checks: what is quick and reads first, what is slow last.** The tasks `check-all`, `check-window` and
`release` and the scripts `scripts/test-and-build.*` run the steps in this order and stop at the first failure:

| Step | Task | Why here |
| --- | --- | --- |
| 1 | `test-rules` | the checker of the rules itself: when it is wrong, the checks after it mean nothing |
| 2 | `biome-lint` | only reads `frontend/js`, finds faults |
| 3 | `check-rules` | only reads, our rules of the code |
| 4 | `check-syntax` | only reads, the syntax of HTML, CSS, Markdown, JSON, SVG and their links |
| 5 | `check-gofmt` | only reads, the formatting of the Go files (`tools/check-gofmt.mjs`, it lists and changes nothing) |
| 6 | `go-vet` | looks for mistakes in the Go code, without running it |
| 7 | `npm-test` | the tests of the page; they run the code, and also the tests of both checkers again (so that `npm test` is complete alone) |
| 8 | `go-test` | the Go tests, the slowest of the steps without a browser |
| 9 | `npm-test-browser` (window) or `build` (release) | the window in Chromium, or the build that only happens when all was green |

What only reads comes before what runs code, and what is cheap before what is expensive. The scripts have no Biome step
(it is a program of its own), and they skip the steps that need Node when Node is missing.

Since 2026-12-31 · review by 2027-06-30 · status: decided (C1 to C6); built on 2026-12-31 (checker, `testdata/`, the tasks,
`biome.json`). C7 decided 2027-01-02. C8 decided and built 2027-01-02. C9 decided and built 2027-01-02.

## The codes of the syntax check

| Code | What it finds |
| --- | --- |
| SH1 | a comment `<!-- ...` is not closed |
| SH2 | a declaration `<!...>` or `<?...>` is not closed |
| SH3 | the quote of an attribute is not closed |
| SH4 | a value without quotes has a quote, `<`, `=` or a backtick in it |
| SH5 | a tag is not closed with `>` |
| SH6 | a `<script>`, `<style>`, `<textarea>` or `<title>` is not closed |
| SH7 | an attribute is there twice in one tag |
| SH8 | an `id` is empty or has a space |
| SH9 | an `id` is there twice in one file |
| SH10 | an end tag of a tag that has none (`</br>`) |
| SH11 | an end tag without a start tag |
| SH12 | a tag is not closed |
| SH13 | a page without `<!doctype html>` |
| SH14 | a page without `<title>` |
| SH15 | a page without `<meta charset>` |
| SH16 | an SVG file whose `<svg>` has no `xmlns` |
| SH17 | a slash on a tag that HTML does not close with it (`<div/>`, outside of an `<svg>`) |
| SC1 | a CSS comment is not closed |
| SC2 | a CSS string is not closed |
| SC3 | text outside of a rule |
| SC4 | a declaration directly in `@media`, `@supports`, `@layer` or `@container` |
| SC5 | a line in a block that is not `name: value` |
| SC6 | a declaration without a value |
| SC7 | a parenthesis is not opened or not closed |
| SC8 | a block without a selector |
| SC9 | a `}` without its `{` |
| SC10 | a block is not closed |
| SC11 | the browser does not know the property or does not accept the value |
| SC12 | the browser does not accept the selector or the head of an at-rule |
| SM1 | a code fence is not closed |
| SM2 | a reference link `[a][b]` without its definition |
| SM3 | a row of a table has other cells than its header |
| SL1 | a link with an empty address |
| SL2 | a link `#anchor` without that anchor in the file |
| SL3 | a link to a file that does not exist |
| SL4 | a link `file#anchor` without that anchor in the file |
| SJ1 | the JSON does not parse |
| SG1 | the file starts with a byte order mark |
| SG2 | the file has CR characters |

## The rules of Biome

`biome.json` in the project folder starts with no rules (`"preset": "none"`), looks only at `frontend/js/` and has only
the rules below on, as errors. They are the rules that find real faults and the rules that the code already follows.
Rules that exist in Biome 2.6.12 (looked up on 2026-12-31) and what they are used for here:

| Rule of Biome | Rule here |
| --- | --- |
| `noUndeclaredVariables`, `noUnusedVariables`, `noUnusedImports`, `noUnreachable`, `noConstAssign` | T7 |
| `noDoubleEquals` | T4 |
| `noVar`, `useConst` | T5 |
| `useTemplate` | T1 |
| `useOptionalChain` | T6 |
| `noForIn`, `noForEach`, `useForOf` | L1, L2 |
| `useIterableCallbackReturn` | L2 (a callback that returns a value) |
| `useValidTypeof`, `useIsNan`, `noSelfCompare`, `noCompareNegZero`, `noDuplicateObjectKeys`, `noDuplicateCase`, `noFallthroughSwitchClause`, `noShadowRestrictedNames`, `noUselessCatch`, `noImplicitAnyLet`, `noInvalidBuiltinInstantiation`, `noControlCharactersInRegex` | plain faults, no rule of ours needed |

These rules of Biome must stay **off**, because they ask for the opposite of what we write: `useArrowFunction` (F1) and
`useWhile` (L1).

The rules of Biome for loops and for an assignment inside an expression (`noForEach`, `noForIn`, `useForOf`,
`useIterableCallbackReturn`, `noAssignInExpressions`) are on since 2027-01-01, after the last places that broke them
were converted. Our own checker finds what Biome does not: `while`, `do`, and the other loop methods like `map` (L2).

An intended exception in the code is written at the place, with the reason: the four expressions that keep control
characters out of a file name, a text, a link or a JSON string (`noControlCharactersInRegex`, in `settings/pluginparse.js`,
`settings/schemeimport.js`, `preview/svgprofile.js` and `editor/jsonformat.js`) carry a `biome-ignore` line that says why.

Biome is a program of its own (not in `npm install`). The version of the tests is 2.6.12; `biome lint frontend/js` runs the check.

## Where the code stood on 2026-12-31

The first count was a text search over `frontend/js/` before the tools were built. The own checker counted again once it
existed; its numbers are the ones to go by:

| Rule | What it finds | Number |
| --- | --- | --- |
| F1 | an arrow function, or a function without a name | 528 |
| F5 | `class`, `this`, `super` | 4 |
| L2 | `while`, `do`, `for ... in`, `forEach`, `map`, `filter`, `find`, `findIndex`, `some`, `every`, `reduce` | 146 |
| E3 | `.then`, `.catch`, `.finally` | 4 |
| T1 | `+` or `+=` next to a text | 7 |
| T2 | a calculation, a condition or a call in `${...}` | 46 |
| T4 | `==` or `!=` | 1 |
| T5 | `var` | 0 |

In 53 of the 57 files: 736 violations. The text search of the first count (for-of 80, `for (let ...)` 18, `for (;;)` 3, `while` 7,
`do ... while` 2, `forEach` 13, `reduce` 1, `map` 56, `filter` 34, `some` and `every` 13, `find` and `findIndex` 21) agrees with the
L2 count (147 at that time; the `do ... while` is counted once, and one `map` was in the unused function `hex`, removed since).

The conversion goes down from here. Each step lowers the baseline.

Open: a formatter like `gofmt`. Proposal: not for MonacoFrame now, because it would rewrite every file at once; for new
projects yes.
