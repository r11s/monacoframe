// dialog.js: a question with buttons, as a promise. Esc gives the id of the
// last button (the one that cancels).
const dialog = document.getElementById("ask");
const text = document.getElementById("ask-text");
const buttons = document.getElementById("ask-buttons");

// ask(message, [{ id, label }, ...]) gives the id of the chosen button.
export function ask(message, choices) {
  text.textContent = message;
  buttons.replaceChildren();
  return new Promise(resolve => {
    const close = id => {
      dialog.removeEventListener("cancel", onCancel);
      dialog.close();
      resolve(id);
    };
    const onCancel = event => {
      event.preventDefault();
      close(choices[choices.length - 1].id);
    };
    for (const choice of choices) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = choice.label;
      button.addEventListener("click", () => close(choice.id));
      buttons.append(button);
    }
    dialog.addEventListener("cancel", onCancel);
    dialog.showModal();
    buttons.firstElementChild.focus();
  });
}
