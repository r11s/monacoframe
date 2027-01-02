// Tests of tools/check-gofmt.mjs. They need gofmt (it comes with Go); without it they say so and stop.

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { check, checksDone } from "./testhelp.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const script = path.join(root, "tools", "check-gofmt.mjs");
const GOOD = "package demo\n\nfunc add(a, b int) int {\n\treturn a + b\n}\n";
const BAD = "package demo\nfunc add(a,b int) int {\nreturn a+b }\n";

// Runs the check with these arguments and this environment; the lines of the output and the exit code.
function runCheck(args, extraEnvironment) {
  const run = spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: "utf8", env: { ...process.env, ...extraEnvironment } });
  const lines = [];
  for (const line of run.stdout.split("\n")) {
    if (line !== "") lines.push(line);
  }
  return { status: run.status, lines, errors: run.stderr };
}

const probe = spawnSync("gofmt", ["-h"], { encoding: "utf8" });
if (probe.error) {
  console.log("test-gofmt: gofmt is not there, the tests are skipped (install Go)");
  process.exit(0);
}

const folder = mkdtempSync(path.join(os.tmpdir(), "check-gofmt-"));
const goodFolder = path.join(folder, "good");
const badFolder = path.join(folder, "bad");
mkdirSync(goodFolder);
mkdirSync(badFolder);
writeFileSync(path.join(goodFolder, "good.go"), GOOD);
writeFileSync(path.join(badFolder, "good.go"), GOOD);
writeFileSync(path.join(badFolder, "bad.go"), BAD);

const good = runCheck([goodFolder], {});
check("gofmt: a formatted folder, the exit code", good.status, 0);
check("gofmt: a formatted folder, the output", good.lines, ["check-gofmt: 0 files are not formatted"]);

const bad = runCheck([badFolder], {});
check("gofmt: a folder with a file that is not formatted, the exit code", bad.status, 1);
const badFile = path.join(badFolder, "bad.go");
check("gofmt: only the bad file is listed", bad.lines[0], `${badFile}  is not formatted`);
check("gofmt: the summary", bad.lines[1], "check-gofmt: 1 files are not formatted");
check("gofmt: the hint", bad.lines.length, 3);

check("gofmt: a single file", runCheck([path.join(badFolder, "good.go")], {}).status, 0);
const missing = runCheck([goodFolder], { GOFMT: path.join(folder, "no-such-program") });
check("gofmt: a program that is not there, the exit code", missing.status, 2);
check("gofmt: a program that is not there, the message", missing.errors.includes("could not run"), true);
check("gofmt: a folder that is not there", runCheck([path.join(folder, "nothing")], {}).status, 2);

rmSync(folder, { recursive: true });
const total = checksDone();
console.log(`test-gofmt: ${total} checks ok`);
