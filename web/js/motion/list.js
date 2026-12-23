import { keepFocus } from "../shared/focus.js";
import { animate } from "./effects.js";
import { motionAllowed } from "./preference.js";

const STAGGER_MS = 28;
const MAX_STAGGERED = 10;

/**
 * Replaces the items of a list. Items that stay (with the same `data-key`) slide to their new
 * place, and new ones pop in.
 */
export function updateList(container, items) {
  const replace = () => keepFocus(container, () => container.replaceChildren(...items));
  const isVisible = container.offsetParent !== null;
  if (!isVisible || !motionAllowed()) return replace();

  const before = positions(container);
  replace();
  const after = positions(container);

  let entered = 0;
  for (const item of items) {
    const from = before.get(item.dataset.key);
    if (from) {
      slide(item, from, after.get(item.dataset.key));
    } else {
      enter(item, Math.min(entered++, MAX_STAGGERED) * STAGGER_MS);
    }
  }
}

const positions = (container) =>
  new Map(Array.from(container.children, (item) => [item.dataset.key, item.getBoundingClientRect()]));

function slide(item, from, to) {
  const x = from.left - to.left;
  const y = from.top - to.top;
  if (x === 0 && y === 0) return;

  animate(item, { translate: [`${x}px ${y}px`, "0 0"] }, { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
}

function enter(item, delay) {
  animate(
    item,
    { opacity: [0, 1], scale: [0.86, 1], translate: ["0 14px", "0 0"] },
    { duration: 380, delay, fill: "backwards", easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" }
  );
}
