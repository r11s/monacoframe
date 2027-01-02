// Checks that the Go files are formatted the way gofmt wants. It only lists, it changes no file.
//
//   node tools/check-gofmt.mjs             check the whole project
//   node tools/check-gofmt.mjs folder ...  check these folders or files instead
//
// The program gofmt comes with Go. GOFMT in the environment names another one (for example a newer Go that is not on the PATH).
// Exit code: 0 all is formatted, 1 some files are not (they are listed), 2 gofmt could not run.

import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

// The lines of the output of `gofmt -l`: one file in each.
function listedFiles(output) {
  const files = [];
  for (const line of output.split("\n")) {
    const name = line.trim();
    if (name !== "") files.push(name);
  }
  return files;
}

// Runs gofmt, lists the files that are not formatted, and gives the exit code.
function main() {
  const places = process.argv.slice(2);
  const program = process.env.GOFMT || "gofmt";
  const run = spawnSync(program, ["-l", ...(places.length > 0 ? places : ["."])], { cwd: root, encoding: "utf8" });
  if (run.error) {
    console.error(`check-gofmt: ${program} could not run (${run.error.message}). Is Go installed and on the PATH?`);
    return 2;
  }
  if (run.status !== 0) {
    console.error(`check-gofmt: ${program} failed:\n${run.stderr}`);
    return 2;
  }
  const files = listedFiles(run.stdout);
  for (const file of files) console.log(`${file}  is not formatted`);
  console.log(`check-gofmt: ${files.length} files are not formatted`);
  if (files.length > 0) console.log("gofmt -w <file> formats a file; gofmt -d <file> shows what would change");
  return files.length > 0 ? 1 : 0;
}

process.exitCode = main();
