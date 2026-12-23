// Tells screen readers about changes that happen away from the keyboard focus.

const PAUSE_MS = 400;

const region = document.createElement("div");
region.className = "sr-only";
region.setAttribute("role", "status");
document.body.append(region);

let timer;

/** Waits for a pause, so only the last of several quick changes is read out. */
export function announce(text) {
  clearTimeout(timer);
  region.textContent = ""; // Otherwise the same text wouldn't be read out twice.
  timer = setTimeout(() => (region.textContent = text), PAUSE_MS);
}
