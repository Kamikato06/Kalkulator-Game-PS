const FOCUSABLE = "button:not(:disabled), [tabindex]";

/**
 * Runs `update`, which rebuilds the contents of `container`, and puts the keyboard focus back: on
 * the same control of the same item (by `data-key`), or else on the control that took its place.
 */
export function keepFocus(container, update) {
  const active = document.activeElement;
  if (active === container || !container.contains(active)) return update();

  const place = controlsIn(container).indexOf(active);
  const item = active.closest("[data-key]");
  const placeInItem = item && controlsIn(item).indexOf(active);
  update();

  const sameItem = item && container.querySelector(`[data-key="${CSS.escape(item.dataset.key)}"]`);
  const controls = controlsIn(container);
  const next = (sameItem && controlsIn(sameItem)[placeInItem]) ?? controls[Math.min(place, controls.length - 1)];
  (next ?? container).focus({ preventScroll: true });
}

const controlsIn = (root) =>
  [root, ...root.querySelectorAll("*")].filter((node) => node.matches(FOCUSABLE));
