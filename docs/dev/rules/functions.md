# Functions and names

**F1. Every function has a name.** A function is written as `function name() { ... }`. There are no arrow functions
(`x => ...`) and no function expressions without a name.

Why: a function that is passed on directly has no name. It shows up as "anonymous" when something fails, and
`removeEventListener` cannot take it away again, because nobody holds it. An arrow function exists mainly to keep
`this` of the outside, and we do not use `this` (F5).

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: our own checker. The rule of Biome
that asks for arrow functions (`useArrowFunction`) stays off.

**F2. Handlers and callbacks are named functions.** What is given to `addEventListener`, `setTimeout`, `sort`, `replace`
and the like is a function with a name that can be kept and, when needed, removed again.

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: our own checker

**F3. What is repeated, or cannot be read at a glance, is a function with a name.** A calculation that stands in more than
one place, or that a reader has to work out, gets a name that says what it is. Example: the same "keep a value between a
low and a high" was written in eleven places; it is one function now, `clamp(value, low, high)` in `frontend/js/clamp.js`
(since 2027-01-01; when `high` is smaller than `low` the answer is `low`, the test `test-logic.mjs` checks it).

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: review

**F4. One line, one task. Readable before short.** We do not pack as much as possible into a line. A line that needs a
trick to be understood is split, and the parts get names.

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: review

**F5. No classes, no inheritance, no `this`.** The building blocks are functions, plain objects and modules.

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: our own checker

**F6. Names are written out.** A name says what a thing is (`unsavedNote`, not `un`), and has three letters at least. The
exceptions are `i j k n` (counters), `x y` (coordinates), `id`, `at` and `ui`, and the two helpers that the whole window
uses: `t()` gives a text (`i18n.js`) and `$()` finds an element by its id (`app/state.js`). The checker reads what the code
declares (`const`, `let`, `var`, functions and their parameters, methods, `catch`). The keys and properties of objects are
not names of ours (`colors.bg`, `{ fg: ... }`), because other code decides them.

Since 2026-12-31 · decided 2027-01-02 · review by 2027-06-30 · status: decided, advice (shown, it does not stop the check) · checked by: our own checker

**F7. Comments are English, one sentence above a function.** The sentence says what the function does and, when it is not
obvious, why. It stands directly above the function (no blank line in between), and it is one to three lines long.
A function of 10 lines or more (from `function` to its last `}`) always has it. Short functions (a getter, a one-line
wrapper of a call) need one only when the name does not say enough.

Since 2026-12-31 · decided 2027-01-02 · review by 2027-06-30 · status: decided, advice (since 2027-01-02) · checked by: our own
checker for the comment above a function of 10 lines or more; review for English and for the reason (no program can read that)
