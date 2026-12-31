// message.js: the line at the top of the window: errors and information.

import { t } from "../i18n.js";
import { $ } from "./state.js";

export function showError(code, detail, name) {
  $("message").textContent = t(`err_${code}`, detail || name);
  $("message").classList.remove("info");
  $("message").hidden = false;
}

export const clearError = () => {
  $("message").hidden = true;
  $("message").classList.remove("info");
};

// Shows a message that is no error (the bar of the errors, in the colors of the bar).
export function showInfo(text) {
  $("message").textContent = text;
  $("message").classList.add("info");
  $("message").hidden = false;
}
