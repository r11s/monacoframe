# Text and types

JavaScript has types for values (number, string, ...) but not for variables, and it converts silently:
`"1" + 1` is `"11"`, `"3" * 2` is `6`. The rules below keep that from happening.

**T1. Text is built with templates, never with `+`.** `` `MonacoFrame ${version}` ``, not `"MonacoFrame " + version`.

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: Biome `useTemplate` and our own checker
(a `+` or `+=` next to a text; a text with `.length` or `[0]` is a number and is let through)

**T2. In `${...}` stand only names or simple accesses** (`${version}`, `${plugin.name}`). No calculation, no condition, no
call. What has to be calculated is calculated first and gets a name:

    const left = Math.max(0, Math.min(x, maxLeft));
    list.style.left = `${left}px`;

Since 2026-12-31 · review by 2027-06-30 · status: decided, advice (shown, it does not stop the check) · checked by: our own checker (`tools/check-rules.mjs`)

**T3. Calculations only with numbers.** `+`, `-`, `*`, `/` are used between numbers. Numbers and text are not mixed;
a number that goes into a text goes in through a template (T1).

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: review (a checker cannot know the types)

**T4. Only `===` and `!==`.**

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: Biome `noDoubleEquals` and our own checker (it also finds `== null`)

**T5. `const` unless the name is set again, then `let`. Never `var`.**

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: Biome `noVar`, `useConst`, and our own checker (`var`)

**T6. `?.` instead of `a && a.b`.** `before?.focus` is the newer, shorter way to ask "is there something, and has it
this?". It is used where the value is an object, `null` or `undefined`.

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: Biome `useOptionalChain`

**T7. Like in Go, what is not used does not stay.** Unused names, unused imports and code that can never run are errors.

Since 2026-12-31 · review by 2027-06-30 · status: decided · checked by: Biome `noUnusedVariables`,
`noUnusedImports`, `noUnreachable`

**T8. Text becomes a number with `Number(...)`.** `Number(text)`, and for a hexadecimal number ``Number(`0x${digits}`)``
after the digits were checked (a pattern like `/^[0-9a-f]+$/i`). `parseInt` and `parseFloat` read as much as they can and
leave the rest: `parseInt("12abc")` is `12`, and a `+text` in front of a name is easy to overlook. `Number` gives `NaN` for a
text that is not a number, and `Number.isNaN` finds it. Mind that `Number("")` is `0`: a text that may be empty is
checked first.

Since 2027-01-02 · decided 2027-01-02 · review by 2027-06-30 · status: decided · checked by: our own checker (`parseInt`,
`parseFloat`, a `+` in front of a value)

**T9. HTML and CSS of more than 8 lines is a file.** A page or a style sheet is a file in `frontend/templates/`
(`code-page.html`, `markdown.css`, ...) with places `{{name}}`, read when the window starts (`preview/template.js`). In the
code stays what is short: a tag or a few rules in one to eight lines. The checker counts the lines of a template (a text in
backticks) that holds a tag (`<div`, `</p>`, `<!--`) or a block of CSS (`{ ... : ... ; }`). A long list of words or a long
sentence is no markup and stays. The reason is reading: HTML and CSS are read in a file with the tools for them, and the
JavaScript holds only the calculation.

Since 2027-01-02 · decided 2027-01-02 · review by 2027-06-30 · status: decided · checked by: our own checker (a template of
more than 8 lines with a tag or a CSS block; a list of pieces that is put together with `join` is not found: review)
