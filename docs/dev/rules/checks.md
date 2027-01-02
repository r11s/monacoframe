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
`.tasks/`) run `biome-lint` and `check-rules` in front of `go-vet`, `go-test` and `npm-test` (and the browser tests)
and stop at the first one that fails, so a broken rule stops the build like a red test does. `npm test` also runs
`tools/test-rules.mjs`. The scripts `scripts/test-and-build.*` run the checker of the rules after `npm test`; Biome is
not part of them, because it is a program of its own and not everybody has it.

**C5. Types are not checked by a compiler.** We do not use `tsc` for MonacoFrame. The rules, Biome, our checker and the
tests carry the work.

**C6. The baseline lets old code pass, never new code.** The code was written before the rules, so the checker knows
how many violations of each rule each file has today: `tools/rules-baseline.json`. A file that is not in the file may
have none. The check fails when a file has more violations of a rule than the baseline says. `node tools/check-rules.mjs
--write-baseline` lowers the numbers after a conversion and refuses to write when a number would go up. When the last
file is converted the baseline is empty and the file is deleted. `node tools/check-rules.mjs --list` shows every
violation, whatever the baseline says; `node tools/check-rules.mjs <file or folder>` checks only that place.

**C7. A rule is a must or advice.** F6 and T2 are advice (the set `ADVICE` in `tools/rules/rules.mjs`): `check-rules` shows
them in a list after the summary line and with `--list`, but they never fail the check and they are not in the baseline.
Every other rule must hold. The new code of the checker itself follows advice as well (a test says so).

Since 2026-12-31 · review by 2027-06-30 · status: decided (C1 to C6); built on 2026-12-31 (checker, `testdata/`, the tasks,
`biome.json`). C7 decided 2027-01-02.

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
