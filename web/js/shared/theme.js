import { transitionView } from "../motion/view-transition.js";
import { save } from "./storage.js";

/** `theme-boot.js` reads this when a page loads. */
const KEY = "kazugames_theme_v1";

const root = document.documentElement;

/** Makes every `.theme-toggle` button switch the theme, including those that are added later. */
export function initTheme() {
  matchBrowserBar();
  document.addEventListener("click", (event) => {
    if (event.target.closest(".theme-toggle")) transitionView(toggle, event);
  });
}

function toggle() {
  root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
  save(KEY, root.dataset.theme);
  matchBrowserBar();
}

/** Gives the phone browser's own bar the color of the topbar. */
function matchBrowserBar() {
  const topbar = document.querySelector(".topbar");
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(topbar).backgroundColor;
}
