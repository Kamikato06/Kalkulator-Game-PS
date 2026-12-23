// Tilts elements with a `data-tilt` attribute towards the mouse. `motion.css` turns the custom
// properties that this sets into the tilt.

import { motionAllowed } from "./preference.js";

const MAX_DEGREES = 9;
const PROPERTIES = ["--tilt-x", "--tilt-y"];

let tilted = null;

export function initTilt() {
  if (!motionAllowed() || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  document.addEventListener("pointermove", ({ target, clientX, clientY }) => {
    const element = target.closest("[data-tilt]");
    if (tilted && tilted !== element) PROPERTIES.forEach((property) => tilted.style.removeProperty(property));
    tilted = element;
    if (element) tilt(element, clientX, clientY);
  });
}

function tilt(element, clientX, clientY) {
  const { left, top, width, height } = element.getBoundingClientRect();
  const x = (clientX - left) / width;
  const y = (clientY - top) / height;
  element.style.setProperty("--tilt-x", `${((0.5 - y) * MAX_DEGREES).toFixed(2)}deg`);
  element.style.setProperty("--tilt-y", `${((x - 0.5) * MAX_DEGREES).toFixed(2)}deg`);
}
