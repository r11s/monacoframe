// Light unless chosen. Loaded in <head>, so the colors do not flash.
(() => {
  const root = document.documentElement;
  try {
    if (localStorage.getItem("theme") === "dark") root.dataset.theme = "dark";
  } catch {}

  document.addEventListener("DOMContentLoaded", () => {
    const button = document.getElementById("theme");
    // The label names the colors a click switches to.
    const label = () => { button.textContent = root.dataset.theme === "light" ? "Dark" : "Light"; };
    button.addEventListener("click", () => {
      const next = root.dataset.theme === "light" ? "dark" : "light";
      root.dataset.theme = next;
      try { localStorage.setItem("theme", next); } catch {}
      label();
    });
    label();
    button.hidden = false;
  });
})();
