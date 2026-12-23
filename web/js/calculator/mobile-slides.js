import { byId } from "../shared/dom.js";
import { onCatalogChange, onSelectionChange, usage } from "../shared/selection.js";
import { initTabs } from "../shared/tabs.js";

const track = byId("slidesTrack");
const catalogTab = byId("catalogTab");
const calculatorTab = byId("calculatorTab");

let showSlide;

export function initMobileSlides() {
  showSlide = initTabs(byId("mobileTabs"), (tab) => {
    track.classList.toggle("slide-calc", tab === calculatorTab);
    updateLabels();
    window.scrollTo({ top: 0 });
  });
  byId("mobileSlideFab").addEventListener("click", () => showSlide(isCalculatorShown() ? catalogTab : calculatorTab));
  onCatalogChange(updateLabels);
  onSelectionChange(updateLabels);
}

export function showCalculatorSlide() {
  if (!isCalculatorShown()) showSlide(calculatorTab);
}

const isCalculatorShown = () => track.classList.contains("slide-calc");

function updateLabels() {
  const { count, totalGB } = usage();

  byId("mobileTabCount").textContent = count;
  byId("mobileFabText").textContent = isCalculatorShown()
    ? "← Kembali ke Daftar Game"
    : `Kalkulator (${count} Game • ${totalGB.toFixed(1)} GB) →`;
}
