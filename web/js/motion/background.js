// Shows the gamepad symbols that float behind the page. `background-worker.js` draws them, so the
// page itself has no work to do for each frame.

import { element } from "../shared/dom.js";
import { motionAllowed } from "./preference.js";

const MAX_PIXEL_RATIO = 1.5;
/** The custom properties of `base.css` with the colors of the symbols, their outline, and their shadow. */
const COLORS = ["triangle", "circle", "cross", "square", "line", "shade"];

export function initBackground() {
  const canvas = element("canvas", "background-shapes");
  // Without this, the page still has the moving rays and dots of `motion.css`.
  if (!canvas.transferControlToOffscreen) return;
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);

  const worker = new Worker(new URL("./background-worker.js", import.meta.url), { type: "module" });
  const surface = canvas.transferControlToOffscreen();
  // Phones draw half the frames, to save their battery.
  const framesPerSecond = matchMedia("(pointer: coarse)").matches ? 30 : 60;
  worker.postMessage({ type: "start", surface, framesPerSecond }, [surface]);

  const sendColors = () => worker.postMessage({ type: "recolor", colors: themeColors() });
  sendColors();
  new MutationObserver(sendColors).observe(document.documentElement, { attributeFilter: ["data-theme"] });

  const sendSize = () =>
    worker.postMessage({
      type: "resize",
      width: innerWidth,
      height: innerHeight,
      ratio: Math.min(devicePixelRatio, MAX_PIXEL_RATIO)
    });
  sendSize();
  addEventListener("resize", sendSize);
  if (motionAllowed()) animateShapes(worker);
}

function themeColors() {
  const theme = getComputedStyle(document.documentElement);
  return Object.fromEntries(COLORS.map((name) => [name, theme.getPropertyValue(`--${name}`).trim()]));
}

function animateShapes(worker) {
  const sendVisibility = () => worker.postMessage({ type: "animate", isOn: !document.hidden });
  const movePointer = (pointer) => worker.postMessage({ type: "point", pointer });

  sendVisibility();
  document.addEventListener("visibilitychange", sendVisibility);
  addEventListener("scroll", () => worker.postMessage({ type: "scroll", top: scrollY }), { passive: true });
  addEventListener("pointermove", ({ clientX, clientY }) => movePointer({ x: clientX, y: clientY }));
  addEventListener("pointerdown", ({ clientX, clientY }) =>
    worker.postMessage({ type: "push", from: { x: clientX, y: clientY } })
  );
  for (const type of ["pointerup", "pointercancel"]) {
    addEventListener(type, ({ pointerType }) => {
      if (pointerType !== "mouse") movePointer(null);
    });
  }
  document.documentElement.addEventListener("pointerleave", () => movePointer(null));
}
