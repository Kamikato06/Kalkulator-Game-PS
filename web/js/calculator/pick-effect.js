import { flyTo } from "../motion/fly.js";
import { burst } from "../motion/particles.js";
import { byId } from "../shared/dom.js";
import { isMobile } from "./viewport.js";

/** Throws a chosen game's cover to the calculator, or to the button that opens it. */
export function celebratePick(card) {
  const target = isMobile() ? byId("mobileSlideFab") : byId("totalCount").closest(".stat-box");

  burst(card.querySelector(".game-check"), { count: 9, power: 70 });
  flyTo(card.querySelector(".game-thumb-wrap"), target);
}
