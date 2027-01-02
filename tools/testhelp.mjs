// testhelp.mjs: the small help for tests (TS4). A test file imports `check` and `checksDone`; there is no framework.
import assert from "node:assert/strict";

let checks = 0;

// One check: what was got is the same as what was wanted (deep, with ===). A failure says the name and both values.
export function check(name, got, want) {
  const gotText = JSON.stringify(got);
  const wantText = JSON.stringify(want);
  assert.deepEqual(got, want, `${name}: got ${gotText}, want ${wantText}`);
  checks++;
}

// The number of checks that have passed so far in this process.
export function checksDone() {
  return checks;
}
