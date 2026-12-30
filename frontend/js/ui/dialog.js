// dialog.js: a question with buttons, as a promise. Esc gives the id of the
// last button (the one that cancels).
const dialog = document.getElementById("ask");
const text = document.getElementById("ask-text");
const buttons = document.getElementById("ask-buttons");
const field = document.getElementById("ask-input");
const problem = document.getElementById("ask-problem");

// ask(message, [{ id, label }, ...]) gives the id of the chosen button.
export function ask(message, choices) {
  field.hidden = true;
  problem.hidden = true;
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

// prompt(message, { ok, cancel, placeholder, value, check }) asks for a text (value: what stands in the field at first). The answer is the text (trimmed),
// or null if the user cancelled (Esc or the button). check(text) gives { ok, error }: the OK button
// waits for ok, and an error is shown under the field.
export function prompt(message, { ok, cancel, placeholder = "", value = "", check }) {
  text.textContent = message;
  buttons.replaceChildren();
  field.value = value;
  field.placeholder = placeholder;
  field.hidden = false;
  problem.hidden = true;
  return new Promise(resolve => {
    const make = (label, onClick) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click", onClick);
      buttons.append(button);
      return button;
    };
    const finish = value => {
      dialog.removeEventListener("cancel", onCancel);
      field.removeEventListener("input", update);
      field.removeEventListener("keydown", onKey);
      field.hidden = true;
      problem.hidden = true;
      dialog.close();
      resolve(value);
    };
    const okButton = make(ok, () => finish(field.value.trim()));
    make(cancel, () => finish(null));
    const update = () => {
      const result = check(field.value.trim());
      problem.textContent = result.error || "";
      problem.hidden = !result.error;
      okButton.disabled = !result.ok;
    };
    const onKey = event => {
      if (event.key === "Enter") {
        event.preventDefault();
        if (!okButton.disabled) okButton.click();
      }
    };
    const onCancel = event => {
      event.preventDefault();
      finish(null);
    };
    field.addEventListener("input", update);
    field.addEventListener("keydown", onKey);
    dialog.addEventListener("cancel", onCancel);
    update();
    dialog.showModal();
    field.focus();
    field.select();
  });
}
