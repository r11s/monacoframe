# The checks

The rules are checked by tools. Where no tool can do it, a person does it when a change is read (marked `review`).

**C1. Biome helps, it does not decide.** [Biome](https://biomejs.dev/) finds many inconsistencies, but it does not know
all our rules. It runs as `biome lint` (it only reads) and never with `--write` or `--fix` on a whole project without a
look at what it changes.

**C2. Our own checker does the rest.** A small script in Node (planned: `tools/check-rules.mjs`) reads the files of
`frontend/js/` and stops with a message and the line for every violation of a rule that Biome does not know: arrow
functions, `while`, `forEach`, `map`, `class`, `this`, an expression in `${...}`, and the like. Nothing that is not
allowed passes. There is no list of exceptions in the code; an exception is a rule that is changed in these documents.

**C3. `testdata/` proves the checker.** A folder with code that is wrong on purpose, and a test that every piece of it is
found (TS5). If a rule is added, a piece of wrong code is added with it.

**C4. The existing checks get the rule checks as a step.** The TaskFrame tasks `check-all` and `check-window` (in
`.tasks/`) run `go-vet`, `go-test` and `npm-test` (and the browser tests) and stop at the first one that fails. A step
for Biome and for our checker is put in front of the tests, so that a broken rule stops the build like a red test does.

**C5. Types are not checked by a compiler.** We do not use `tsc` for MonacoFrame. The rules, Biome, our checker and the
tests carry the work.

Since 2026-12-31 · review by 2027-06-30 · status: decided (C1 to C5); the checker, the new step in the tasks and
`testdata/` are planned and not built yet.

## The rules of Biome

Biome starts with no rules (`"preset": "none"`) and only the rules below are on, as errors. The configuration is written
when the tools are built. Rules that exist in Biome 2.6.12 (looked up on 2026-12-31) and what they are used for here:

| Rule of Biome | Rule here |
| --- | --- |
| `noUndeclaredVariables`, `noUnusedVariables`, `noUnusedImports`, `noUnreachable`, `noConstAssign` | T7 |
| `noDoubleEquals` | T4 |
| `noVar`, `useConst` | T5 |
| `useTemplate` | T1 |
| `useOptionalChain` | T6 |
| `noForIn`, `noForEach`, `useForOf` | L1, L2 |
| `useIterableCallbackReturn` | L2 (a callback that returns a value) |
| `useValidTypeof`, `useIsNan`, `noSelfCompare`, `noCompareNegZero`, `noDuplicateObjectKeys`, `noDuplicateCase`, `noFallthroughSwitchClause`, `noShadowRestrictedNames`, `noUselessCatch`, `noImplicitAnyLet`, `noInvalidBuiltinInstantiation` | plain faults, no rule of ours needed |

These rules of Biome must stay **off**, because they ask for the opposite of what we write: `useArrowFunction` (F1) and
`useWhile` (L1).

An intended exception in the code is written at the place, with the reason, for example the removal of control
characters in `settings/pluginparse.js` (`noControlCharactersInRegex`): the expression keeps strange characters of a
plugin out of the window on purpose.

## Where the code stood on 2026-12-31

Counted with a text search over `frontend/js/` before the conversion starts. The own checker will replace these numbers.

| Form | Number |
| --- | --- |
| `for (... of ...)` | 80 |
| `for (let i ...; ...; ...)` | 18 |
| `for (;;)` | 3 |
| `while (...)` | 7 |
| `do { ... } while` | 2 |
| `for (... in ...)` | 0 |
| `.forEach(` | 13 |
| `.reduce(` | 1 |
| `.map(` | 56 |
| `.filter(` | 34 |
| `.some(` and `.every(` | 13 |
| `.find(` and `.findIndex(` | 21 |

The arrow functions are not counted yet.

Open: a formatter like `gofmt`. Proposal: not for MonacoFrame now, because it would rewrite every file at once; for new
projects yes.
