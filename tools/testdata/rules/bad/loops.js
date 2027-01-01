// want: L2 L2 L2 L2 L2 L2 L2 L2 L2 L2 L2
while (waiting) {
  wait();
}
do {
  step();
} while (running);
for (const key in object) {
  use(key);
}
list.forEach(show);
const names = list.map(nameOf);
const dirs = list.filter(isDir);
const first = list.find(isFile);
const index = list.findIndex(isFile);
const any = list.some(isDir);
const all = list.every(isDir);
const sum = list.reduce(add, 0);
