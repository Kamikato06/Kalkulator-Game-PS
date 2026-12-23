import { button, element, icon } from "../shared/dom.js";

/** Adds a button to every password field that shows or hides what was typed. */
export function initPasswordFields() {
  document.querySelectorAll('input[type="password"]').forEach(addToggle);
}

function addToggle(input) {
  const wrap = element("div", "password-field");
  const toggle = button("password-toggle", "", () => render(input.type === "password"));

  function render(isShown) {
    input.type = isShown ? "text" : "password";
    toggle.innerHTML = icon(isShown ? "eye-off" : "eye");
    toggle.setAttribute("aria-label", isShown ? "Sembunyikan password" : "Tampilkan password");
  }

  input.replaceWith(wrap);
  wrap.append(input, toggle);
  render(false);
}
