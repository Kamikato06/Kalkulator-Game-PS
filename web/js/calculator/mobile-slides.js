import { byId } from "../shared/dom.js";
import { onCatalogChange, onSelectionChange, usage } from "./state.js";

const CATALOG = 0;
const CALCULATOR = 1;

const track = byId("slidesTrack");
const tabs = document.querySelectorAll(".mobile-tab-btn");

let currentSlide = CATALOG;

export function initMobileSlides() {
  tabs.forEach((tab) => tab.addEventListener("click", () => showSlide(Number(tab.dataset.slide))));
  byId("mobileSlideFab").addEventListener("click", () =>
    showSlide(currentSlide === CATALOG ? CALCULATOR : CATALOG)
  );
  onCatalogChange(updateLabels);
  onSelectionChange(updateLabels);
}

export function showCalculatorSlide() {
  if (currentSlide !== CALCULATOR) showSlide(CALCULATOR);
}

function showSlide(slide) {
  currentSlide = slide;
  track.classList.toggle("slide-calc", slide === CALCULATOR);
  tabs.forEach((tab) => tab.classList.toggle("active", Number(tab.dataset.slide) === slide));
  updateLabels();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function updateLabels() {
  const { count, totalGB } = usage();

  byId("mobileTabCount").textContent = count;
  byId("mobileFabText").textContent =
    currentSlide === CATALOG
      ? `Kalkulator (${count} Game • ${totalGB.toFixed(1)} GB) →`
      : "← Kembali ke Daftar Game";
}
