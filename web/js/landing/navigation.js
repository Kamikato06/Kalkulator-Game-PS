// Opens the calculator without leaving the page, so the tutorial video can keep playing in a
// picture-in-picture window.

import { transitionView } from "../motion/view-transition.js";
import { byId } from "../shared/dom.js";
import { replayReveal } from "../shared/reveal.js";

const CALCULATOR_PATH = "/kalkulator";
const CALCULATOR_TITLE = "Daftar Game & Kalkulator — KazuGames";
const LANDING_TITLE = document.title;

const landingView = byId("landingView");
const calculatorView = byId("kalkulatorView");

let calculator = null;
let calculatorHtml = null;

export function initNavigation() {
  // Loads the page ahead of time, so it opens at once. A failure only matters when it opens.
  calculatorHtml = fetchCalculatorHtml().catch(() => null);

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    const path = event.target.closest("a[href]")?.getAttribute("href");
    if (path !== "/" && path !== CALCULATOR_PATH) return;
    event.preventDefault();
    history.pushState(null, "", path);
    transitionView(showCurrentView, event);
  });
  window.addEventListener("popstate", () => {
    // The skip link changes the address too, but not the view.
    const isShown = !calculatorView.classList.contains("hidden");
    if (isShown !== isCalculatorPath()) transitionView(showCurrentView);
  });
}

const isCalculatorPath = () => location.pathname.startsWith(CALCULATOR_PATH);

function showCurrentView() {
  if (isCalculatorPath()) {
    showCalculator();
  } else {
    showLanding();
  }
}

async function showCalculator() {
  pauseVideo();
  landingView.classList.add("view-hidden-pip-safe");
  landingView.inert = true;
  calculatorView.classList.remove("hidden");
  document.title = CALCULATOR_TITLE;
  scrollToTop();

  if (calculator) {
    replayReveal(calculatorView);
  } else {
    try {
      calculator = loadCalculator();
      await calculator;
    } catch {
      location.reload(); // Opens the calculator as a page of its own.
    }
  }
  focusMain(calculatorView);
}

function showLanding() {
  calculatorView.classList.add("hidden");
  landingView.classList.remove("view-hidden-pip-safe");
  landingView.inert = false;
  document.title = LANDING_TITLE;
  scrollToTop();
  replayReveal(landingView);
  focusMain(landingView);
}

const scrollToTop = () => window.scrollTo({ top: 0, behavior: "instant" });

/** Continues from the new view with the keyboard and screen readers. */
const focusMain = (view) => view.querySelector("main")?.focus({ preventScroll: true });

async function loadCalculator() {
  const html = (await calculatorHtml) ?? (await fetchCalculatorHtml());
  const page = new DOMParser().parseFromString(html, "text/html");
  page.querySelectorAll("script, #maintenanceOverlay").forEach((node) => node.remove());
  calculatorView.replaceChildren(...page.body.childNodes);

  await import("../calculator/main.js");
}

async function fetchCalculatorHtml() {
  const response = await fetch(CALCULATOR_PATH);
  if (!response.ok) throw new Error(`Gagal memuat kalkulator (${response.status}).`);
  return response.text();
}

function pauseVideo() {
  const video = landingView.querySelector("video");
  const isPictureInPicture =
    document.pictureInPictureElement || video.webkitPresentationMode === "picture-in-picture";

  if (!isPictureInPicture) video.pause();
}
