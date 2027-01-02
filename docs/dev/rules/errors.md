# Errors and `async`

**E1. The flow of the program runs on answers, not on exceptions.** A call that can fail gives an answer with `err`
(a code) and `detail`; the window looks at it and shows the text of the code (German and English; `test-logic.mjs` checks
that every code has a text). That is the same idea as the `error` value of Go.

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: `tools/test-logic.mjs` (the texts), review

**E2. `try/catch` stands only at the edges.** The edges are the calls of the back end, `JSON.parse` and the clipboard.
There the exception is turned into an answer (E1) at once, and nothing is thrown further through the layers.

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: review

**E3. `async` and `await` are allowed, because the calls of the back end need them.** They are written as
`async function name() { ... }` (F1). There are no `.then`, `.catch` or `.finally` chains.

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: our own checker

**E4. A `catch` that does nothing says why.** `catch { /* the file may be gone */ }` is fine; an empty `catch` without a word
is not. The comment between the brackets says why nothing is done.

Since 2026-12-31 · decided 2027-01-02 · review by 2027-06-30 · status: decided · checked by: our own checker
