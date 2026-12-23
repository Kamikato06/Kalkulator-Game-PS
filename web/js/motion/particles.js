import { element } from "../shared/dom.js";
import { motionAllowed } from "./preference.js";

const SHAPES = ["triangle", "circle", "cross", "square"];

/** Throws confetti from the middle of `source`. `power` is how far it flies, in pixels. */
export function burst(source, { count, power }) {
  if (!motionAllowed()) return;
  const { left, top, width, height } = source.getBoundingClientRect();

  const layer = element("div", "particles");
  layer.style.left = `${left + width / 2}px`;
  layer.style.top = `${top + height / 2}px`;
  document.body.append(layer);

  const flights = Array.from({ length: count }, (_, index) =>
    launch(layer, SHAPES[index % SHAPES.length], power)
  );
  Promise.allSettled(flights).then(() => layer.remove());
}

function launch(layer, shape, power) {
  const particle = element("i", `particle particle-${shape}`);
  layer.append(particle);

  const angle = Math.random() * Math.PI * 2;
  const distance = power * (0.4 + Math.random() * 0.6);
  const x = Math.cos(angle) * distance;
  const y = Math.sin(angle) * distance - power * 0.35;
  const spin = (Math.random() - 0.5) * 900;

  return particle.animate(
    [
      { translate: "0 0", rotate: "0deg", scale: 0.3, easing: "cubic-bezier(0.15, 0.8, 0.4, 1)" },
      { translate: `${x}px ${y}px`, rotate: `${spin * 0.6}deg`, scale: 1, opacity: 1, offset: 0.45, easing: "ease-in" },
      { translate: `${x * 1.15}px ${y + power * 0.9}px`, rotate: `${spin}deg`, scale: 0.5, opacity: 0 }
    ],
    { duration: 700 + power * (1 + Math.random()), fill: "both" }
  ).finished;
}
