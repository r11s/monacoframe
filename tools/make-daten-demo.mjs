// The example projects for tables, queries and forms (daten/FORMAT.md): node tools/make-daten-demo.mjs <folder>
// makes <folder>/kunden-demo and <folder>/grenzfaelle-demo. It never overwrites: if one of them is there already,
// nothing is written. Open the two folders in MonacoFrame; ERWARTET.md in grenzfaelle-demo says what each file
// must show.
import fs from "node:fs";
import path from "node:path";
import { makeCases } from "./daten-cases.mjs";

const target = process.argv[2];
if (!target) {
  console.error("usage: node tools/make-daten-demo.mjs <folder>");
  process.exit(2);
}
const { files } = makeCases();
const projects = [...new Set(files.map(file => file.project))];
for (const project of projects) {
  if (fs.existsSync(path.join(target, project))) {
    console.error(`${path.join(target, project)} exists already: nothing was written`);
    process.exit(1);
  }
}
for (const file of files) {
  const full = path.join(target, file.project, ...file.rel.split("/"));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, file.text, "utf8");
}
console.log(`${files.length} files in ${projects.map(project => path.join(target, project)).join(" and ")}`);
