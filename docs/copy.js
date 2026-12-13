// A "Copy" button at the top right of every command block.
document.addEventListener("DOMContentLoaded", () => {
  for (const pre of document.querySelectorAll("pre")) {
    const block = document.createElement("div");
    block.className = "block";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "copy";
    button.textContent = "Copy";
    button.setAttribute("aria-live", "polite");
    pre.before(block);
    block.append(pre, button);

    let timer;
    button.addEventListener("click", async () => {
      const code = pre.querySelector("code") || pre;
      try {
        await navigator.clipboard.writeText(code.textContent.trimEnd());
        button.textContent = "Copied";
      } catch {
        // No access to the clipboard: select the text, to be copied by hand.
        getSelection().selectAllChildren(code);
        button.textContent = "Selected";
      }
      clearTimeout(timer);
      timer = setTimeout(() => { button.textContent = "Copy"; }, 2000);
    });
  }
});
