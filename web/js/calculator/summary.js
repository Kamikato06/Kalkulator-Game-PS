import { gameSize } from "../shared/catalog.js";
import { button, byId, element, escapeHtml } from "../shared/dom.js";
import { showCalculatorSlide } from "./mobile-slides.js";
import {
  allHarddisks,
  chooseHarddisk,
  chosenHarddisk,
  clearSelection,
  onCatalogChange,
  onSelectionChange,
  selectedGames,
  toggleGame,
  usage
} from "./state.js";
import { isMobile } from "./viewport.js";

const NEARLY_FULL_PERCENT = 85;
const TOPBAR_HEIGHT = 72;

const progress = byId("storageProgress");
const warning = byId("storageWarning");

export function initSummary() {
  byId("clearSelectedBtn").addEventListener("click", clearSelection);
  warning.addEventListener("animationend", () => warning.classList.remove("is-shaking"));
  onCatalogChange(render);
  onSelectionChange(render);
}

/** Scrolls to the warning that the games don't fit, and shakes it. */
export function remindOfFullStorage() {
  const card = warning.closest(".storage-card");
  const { top, bottom } = card.getBoundingClientRect();
  const isVisible = !isMobile() && top >= TOPBAR_HEIGHT && bottom <= innerHeight - 20;

  if (isVisible) {
    shakeWarning();
    return;
  }
  if (isMobile()) showCalculatorSlide();
  card.scrollIntoView({ behavior: "smooth", block: "center" });
  setTimeout(shakeWarning, 340);
}

function shakeWarning() {
  warning.classList.remove("is-shaking");
  void warning.offsetWidth; // Restarts the animation if it's still running.
  warning.classList.add("is-shaking");
}

function render() {
  renderHarddisks();
  renderUsage();
  renderSelectedGames();
}

function renderHarddisks() {
  const chosen = chosenHarddisk();

  byId("harddiskPresets").replaceChildren(
    ...allHarddisks().map((harddisk) => {
      const name = harddisk.name.replace(/^harddisk(\s+external)?\s+/i, "");
      return button(
        `preset-btn${harddisk === chosen ? " active" : ""}`,
        `${name} (${harddisk.capacityGB} GB)`,
        () => chooseHarddisk(harddisk)
      );
    })
  );
}

function renderUsage() {
  const { count, totalGB, capacityGB, remainingGB } = usage();
  const percent = (totalGB / capacityGB) * 100;
  const isOverfull = remainingGB < 0;

  byId("totalCount").textContent = count;
  byId("totalSizeGB").textContent = `${totalGB.toFixed(2)} GB`;

  progress.style.width = `${Math.min(100, percent).toFixed(1)}%`;
  progress.classList.toggle("danger", isOverfull);
  progress.classList.toggle("warning", !isOverfull && percent >= NEARLY_FULL_PERCENT);
  byId("usagePercent").textContent = `${percent.toFixed(1)}% terpakai`;
  byId("remainingSpace").textContent = isOverfull
    ? `Kurang: ${(-remainingGB).toFixed(2)} GB`
    : `Sisa: ${remainingGB.toFixed(2)} GB`;

  const remaining = byId("remainingMemoryStat");
  remaining.textContent = `${remainingGB.toFixed(2)} GB`;
  remaining.classList.toggle("danger", isOverfull);
  warning.classList.toggle("hidden", !isOverfull);
}

function renderSelectedGames() {
  const items = selectedGames().map((game, index) => {
    const name = escapeHtml(game.name);
    const item = element(
      "li",
      "selected-item",
      `<div class="selected-item-info">
        <span class="muted">${index + 1}.</span>
        <span class="selected-item-name" title="${name}">${name}</span>
      </div>
      <div class="selected-item-right">
        <span class="selected-item-size">${escapeHtml(gameSize(game))}</span>
      </div>`
    );
    const remove = button("remove-btn", "×", () => toggleGame(game));
    remove.title = "Hapus";
    item.lastElementChild.append(remove);
    return item;
  });

  byId("selectedList").replaceChildren(
    ...(items.length > 0
      ? items
      : [element("li", "empty-state", "Belum ada game dipilih. Klik game untuk menambahkan.")])
  );
}
