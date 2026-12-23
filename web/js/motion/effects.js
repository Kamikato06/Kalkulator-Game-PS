// Short animations that draw attention to an element. They use the separate `scale`, `rotate`, and
// `translate` properties, so they combine with an element's own `transform`.

import { motionAllowed } from "./preference.js";

/** Returns `null` when the visitor prefers no motion. */
export function animate(element, keyframes, options) {
  return motionAllowed() ? element.animate(keyframes, options) : null;
}

export function pop(element) {
  animate(element, { scale: [1, 1.12, 0.96, 1.03, 1] }, { duration: 420, easing: "ease-out" });
}

export function shake(element) {
  animate(
    element,
    {
      translate: ["0", "-8px", "8px", "-7px", "7px", "-4px", "4px", "0"],
      rotate: ["0deg", "-0.6deg", "0.6deg", "-0.5deg", "0.5deg", "-0.3deg", "0.3deg", "0deg"]
    },
    { duration: 560, easing: "ease-out" }
  );
}
