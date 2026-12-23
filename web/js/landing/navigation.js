// Opens the calculator without leaving the page, so the tutorial video can keep playing in a
// picture-in-picture window.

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
    showCurrentView();
  });
  window.addEventListener("popstate", showCurrentView);
}

function showCurrentView() {
  if (location.pathname.startsWith(CALCULATOR_PATH)) {
    showCalculator();
  } else {
    showLanding();
  }
}

async function showCalculator() {
  pauseVideo();
  landingView.classList.add("view-hidden-pip-safe");
  calculatorView.classList.remove("hidden");
  document.title = CALCULATOR_TITLE;
  window.scrollTo(0, 0);

  if (calculator) {
    replayReveal(calculatorView);
    return;
  }
  try {
    calculator = loadCalculator();
    await calculator;
  } catch {
    location.reload(); // Opens the calculator as a page of its own.
  }
}

function showLanding() {
  calculatorView.classList.add("hidden");
  landingView.classList.remove("view-hidden-pip-safe");
  document.title = LANDING_TITLE;
  window.scrollTo(0, 0);
  replayReveal(landingView);
}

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
