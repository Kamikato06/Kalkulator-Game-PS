import { motionAllowed } from "./preference.js";

const DURATION_MS = 650;

/** The number that each element shows right now, and the frame that will update it. */
const counters = new WeakMap();

/** Counts from the number that `element` shows to `value`. */
export function countTo(element, value, format = (number) => Math.round(number)) {
  const from = counters.get(element)?.shown ?? 0;
  cancelAnimationFrame(counters.get(element)?.frame);

  const show = (shown, frame) => {
    counters.set(element, { shown, frame });
    element.textContent = format(shown);
  };
  if (from === value || !motionAllowed()) return show(value);

  const start = performance.now();
  const step = (now) => {
    const progress = Math.min(1, Math.max(0, now - start) / DURATION_MS);
    if (progress === 1) return show(value);
    const eased = 1 - (1 - progress) ** 4;
    show(from + (value - from) * eased, requestAnimationFrame(step));
  };
  show(from, requestAnimationFrame(step));
}
