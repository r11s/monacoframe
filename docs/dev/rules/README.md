# Rules for the JavaScript of MonacoFrame

These rules say how we write the JavaScript of the window (`frontend/js/`). They are the rules of Go,
carried over to JavaScript: one way to do a thing, nothing hidden, and a tool that says "no" when a rule is broken.
What the rules do not allow is "Murks": code we do not write.

The rules are for MonacoFrame first. Other projects (Hugo sites, the back end) will get their own rules later and can
use what we learn here.

## At a glance

| Topic | How we write it |
| --- | --- |
| Variables | `const`; `let` only when the value changes (T5) |
| Functions | `function name()`, no arrow functions (F1) |
| Objects | a function that returns `{ ... }`; no `class`, no `this` (F5) |
| Lists | `for ... of` (L2) |
| Other loops | `for` with a counter, or `for (;;)` with a `break`; no `while` (L2) |
| Comparing | `===` and `!==` (T4) |
| Waiting | `await`, no `.then` (E3) |
| Text | a template, not `+` (T1); only a name or a simple access in `${...}` (T2, advice) |
| HTML and CSS | more than 8 lines is a file in `frontend/templates/` (T9) |
| Text to number | `Number(input)`, no `parseInt`, `parseFloat` or `+input` (T8) |
| Tidying | no unused names (T7), a `catch` that does nothing says why (E4) |
| Names | three letters at least (F6, advice) |
| Comments | one sentence, English, directly above a function; always for 10 lines or more (F7, advice) |
| Modules | no import cycles, only `app/` knows `backend.js` (M3) |

There is no exception for `class`: nothing in the window needs one. `new` stays for what is built in (`Date`, `Map`).

## The documents

| Document | What it is about |
| --- | --- |
| [functions.md](functions.md) | Functions and names: every function has a name, no arrows, no classes, no `this` |
| [loops.md](loops.md) | Loops: only `for`, in the four forms of Go |
| [text-and-types.md](text-and-types.md) | Text with templates, calculations only with numbers, `Number(...)` for text, `===`, no unused names |
| [errors.md](errors.md) | Errors as answers, `try/catch` only at the edges, `async` functions |
| [modules.md](modules.md) | Modules and imports: who may know whom, one file for the back end |
| [tests.md](tests.md) | Tests the way Go does them: next to the code, in tables, with `testdata/` |
| [checks.md](checks.md) | The tools that check the rules: Biome, our own checker, the check of the syntax, the check tasks |
| [decisions.md](decisions.md) | What is decided, what is open, what was rejected, with dates |

## How a rule is written

Each rule has an id (`F1`, `L2`, ...), the rule itself, the reason in one or two sentences, and one line of facts:

    Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: Biome `noVar`

- **Since** is the day the rule starts to count. **Review by** is the day we look at it again: a rule that nobody can
  explain any more is dropped or rewritten. A rule that ends gets an end date and stays in the text.
- **Status** is `decided` or `proposal`. A proposal is not binding yet; it is written down so that it can be said yes
  or no to.
- **Advice** is a rule that is shown and does not stop the check (`status: decided, advice`). It is for rules whose value
  is reading, not protection against faults: F6, F7 and T2. Every other rule must hold.
- **Checked by** says who finds a violation: a rule of Biome, our own checker, a test, or the review of a change.
  A rule that nothing checks is marked `review`.

## What counts as a change of the code

- New and changed code follows the rules. A change of behavior has a test (see [tests.md](tests.md)).
- Existing code is converted step by step, one module at a time, the smallest first. Every step ends with all tests
  green and is one commit of its own, so that it can be taken back alone.
- A change of a rule is a new version with a date. The old version stays in [decisions.md](decisions.md).

## The tools

    node tools/check-rules.mjs                     the rules of these documents, against tools/rules-baseline.json
    node tools/check-rules.mjs --list              every violation with file, line and column (advice too, marked)
    node tools/check-rules.mjs --write-baseline    write the baseline after a conversion (the numbers only go down)
    node tools/test-rules.mjs                      the tests of the checker (also part of npm test)
    node tools/check-syntax.mjs                    the syntax of HTML, CSS, Markdown, JSON, SVG and their links (C8)
    node tools/test-syntax.mjs                     the tests of that checker (also part of npm test)
    node tools/check-gofmt.mjs                     the Go files are formatted like gofmt wants (lists, changes nothing)
    biome lint frontend/js                         Biome, with biome.json (the program Biome 2.6.12 is needed)

In TaskFrame: the tasks "Rules of the code", "Syntax of the files", "Go formatting" and "Biome", and as steps of "Check everything". More in
[checks.md](checks.md).

## Order of work

1. These documents. (done 2026-12-31)
2. The tools: our own checker, `testdata/`, the configuration of Biome, a step for them in the tasks `check-all` and
   `check-window` (see [checks.md](checks.md)). (done 2026-12-31)
3. A count of what breaks the rules today (in [checks.md](checks.md); `--list` shows every place). (done 2026-12-31)
4. The conversion of the modules, step by step, the smallest first; each step lowers the baseline.
