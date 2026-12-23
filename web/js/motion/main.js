import { initBackground } from "./background.js";
import { initTilt } from "./tilt.js";

/** Starts the motion that every page has. */
export function initMotion() {
  initBackground();
  initTilt();
}
