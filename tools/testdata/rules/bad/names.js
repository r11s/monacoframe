// want: F6 F6 F6 F6 F6
const a = 1;
let bb = 2;

function go(c, middle) {
  return c + middle;
}

try {
  go(1, 2);
} catch (e) {
  report(e);
}
