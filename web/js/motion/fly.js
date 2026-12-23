import { pop } from "./effects.js";
import { motionAllowed } from "./preference.js";

/** Throws a copy of `source` in an arc to `target`, which pops when it lands. */
export async function flyTo(source, target) {
  if (!motionAllowed()) return;
  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();

  const copy = source.cloneNode(true);
  copy.classList.add("flying");
  copy.style.cssText = `left: ${from.left}px; top: ${from.top}px; width: ${from.width}px; height: ${from.height}px;`;
  document.body.append(copy);

  const x = to.left + to.width / 2 - (from.left + from.width / 2);
  const y = to.top + to.height / 2 - (from.top + from.height / 2);
  const peak = Math.min(0, y) - 70;

  await copy
    .animate(
      [
        { translate: "0 0", scale: 1, rotate: "0deg", easing: "cubic-bezier(0.3, 0, 0.6, 1)" },
        { translate: `${x * 0.45}px ${peak}px`, scale: 0.6, rotate: "-10deg", offset: 0.5, easing: "cubic-bezier(0.5, 0, 0.8, 0.6)" },
        { translate: `${x}px ${y}px`, scale: 0.12, rotate: "14deg", opacity: 0.7 }
      ],
      { duration: 620 }
    )
    .finished.catch(() => {});
  copy.remove();
  pop(target);
}
