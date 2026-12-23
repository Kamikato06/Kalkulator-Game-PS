import { motionAllowed } from "./preference.js";

/** Opens the view that `update` shows in a growing circle, from where the visitor clicked. */
export function transitionView(update, { clientX, clientY } = {}) {
  if (!document.startViewTransition || !motionAllowed()) return update();

  const { style } = document.documentElement;
  style.setProperty("--view-x", `${clientX || innerWidth / 2}px`);
  style.setProperty("--view-y", `${clientY || innerHeight / 2}px`);
  // Doesn't wait for a view that is still loading, because the page is frozen until `update` ends.
  const { ready } = document.startViewTransition(() => void update());
  ready.catch(() => {}); // The browser skips the animation when the window is resized, for example.
}
