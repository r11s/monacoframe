// want: F7 F7 F7

function noComment() {
  work();
  work();
  work();
  work();
  work();
  work();
  work();
  work();
}

// A comment that stands apart from its function.

function apart() {
  work();
  work();
  work();
  work();
  work();
  work();
  work();
  work();
}

export async function exported() {
  work();
  work();
  work();
  work();
  work();
  work();
  work();
  work();
}

// Does the job: short functions need no comment.
function small() {
  work();
}

function short() {
  work();
}
