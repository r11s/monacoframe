# Tests

We write the tests of the JavaScript the way Go tests are written. What exists today and what to try by hand in the real
window is in [../TESTING.md](../TESTING.md).

**TS1. Without a test nothing is built.** A change of behavior comes with a test, and the test has failed before the
change was made. (Sabotage is the way to see it: break the code, the test turns red, repair it, the test turns green.)
A change of a text or of a comment goes through the checks but needs no test of its own.

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: review; the tasks `check-all` and `check-window` stop on a red test

**TS2. The tests lie in `tools/` and one command runs them all.** A test file has the name of what it tests
(`tools/test-<module>.mjs`), and `npm test` runs them all, like `go test ./...`. They do not lie next to the code,
because the program carries the whole folder `frontend/js/` inside (`go:embed`), and a test file there would be carried
too. Today: `test-logic.mjs` (texts, settings, shortcuts, `clamp`), `test-fuzzy.mjs`, `test-vim.mjs`, `test-rules.mjs`
and `tools/browser/`.

Since 2026-12-31 · changed 2027-01-01 (first: next to the code) · review by 2027-06-30 · status: decided · checked by:
the tasks `check-all` and `check-window`

**TS3. Tests are tables.** A list of cases, each with a name, an input and what is wanted, and one loop over the list. A
failure says the name of the case and what was `got` and what was `want`.

    const cases = [
      { name: "inside", value: 5, low: 0, high: 10, want: 5 },
      { name: "below", value: -3, low: 0, high: 10, want: 0 },
      { name: "high smaller than low", value: 5, low: 0, high: -2, want: 0 },
    ];

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: review

**TS4. Tests need no framework.** Which help is used (the `node:test` of Node or our own small helper like in
`test-logic.mjs`) is not decided yet. `tools/test-rules.mjs` uses `node:assert` and a small `check(name, got, want)`
that says the name, what was got and what was wanted; it is the first test written to these rules and can serve as the
example.

Since 2026-12-31 · review by 2027-06-30 · status: proposal (open) · checked by: review

**TS5. `testdata/` holds code that is wrong on purpose.** Go leaves folders of that name alone, and so do we. One test
checks that our checker finds every piece of it. That is the sabotage of TS1 as a test that stays. The first line of
a file says what must be found (`// want: F1 L2`); `tools/testdata/rules/bad/` holds the wrong code and
`tools/testdata/rules/ok/` code that must pass. A new rule comes with a piece of wrong code in `bad/`.

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: `tools/test-rules.mjs`

**TS6. Time is a parameter.** A function that needs the date or the clock gets it as an argument, and a test gives it a
fixed one. Nothing reads the clock inside the logic.

Since 2026-12-31 · review by 2027-06-30 · status: proposal (open) · checked by: review
