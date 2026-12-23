const reduced = matchMedia("(prefers-reduced-motion: reduce)");

/** Whether the visitor's device allows motion. `motion.css` does the same for CSS animations. */
export const motionAllowed = () => !reduced.matches;
