# Loops

**L1. There is only `for`.** Go has one keyword for loops, and so do we. It comes in four forms:

| Go | JavaScript | Use |
| --- | --- | --- |
| `for x := range list` | `for (const x of list)` | every item of a list |
| `for i := 0; i < n; i++` | `for (let i = 0; i < n; i++)` | when the counter itself is needed |
| `for cond { ... }` | `for (; cond; )` | as long as something holds |
| `for { ... }` | `for (;;)` | without end; it leaves with `break` or `return` |

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: our own checker and Biome `noForIn`,
`noForEach`, `useForOf` (see [checks.md](checks.md)). The rule of Biome that asks for `while` (`useWhile`) stays off.

**L2. These are not used:** `while`, `do ... while`, `for ... in`, `forEach`, `map`, `filter`, `find`, `findIndex`,
`some`, `every`, `reduce`. A loop that collects things is a `for` with a `push`. The reason is reading, not speed: there is one way to write a
loop over a list, so all logic reads the same, every step is there to be seen, and the body of a `for ... of` can use
`break`, `return` and `await`. We have not measured the speed and do not claim anything about it.

Since 2026-12-31 · reason rewritten 2027-01-02 · review by 2027-06-30 · status: decided · checked by: our own checker

**L3. A loop that answers a question is a function with a name.** "Is there an entry with this path?" is
`findEntry(list, path)`, a `for` with a `return` inside. The name says what is asked, and the loop is written once.

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: review

**L4. Methods that take a function get a function with a name (F2).** Sorting needs a comparison; it is written as
`function byName(a, b) { ... }` and given to `sort`.

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: our own checker (F1 finds a function without a name)
