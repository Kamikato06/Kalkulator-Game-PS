// Slides elements with a `data-reveal` attribute into view when they're scrolled to.

const observer = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      reveal(target);
    }
  },
  { threshold: 0.01, rootMargin: "0px 0px -10px 0px" }
);

export function revealIn(root) {
  for (const element of root.querySelectorAll("[data-reveal]:not(.is-revealed)")) {
    observer.observe(element);
  }
}

/** Plays the animations again, for a view that is shown again. */
export function replayReveal(root) {
  for (const element of root.querySelectorAll("[data-reveal]")) {
    observer.unobserve(element);
    element.classList.remove("is-revealed", "reveal-done");
  }
  requestAnimationFrame(() => revealIn(root));
}

function reveal(element) {
  element.classList.add("is-revealed");
  element.addEventListener("animationend", function finish(event) {
    if (event.target !== element) return;
    element.classList.add("reveal-done");
    element.removeEventListener("animationend", finish);
  });
}
