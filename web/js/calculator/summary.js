import { countTo } from "../motion/count.js";
import { pop, shake } from "../motion/effects.js";
import { updateList } from "../motion/list.js";
import { announce } from "../shared/announce.js";
import { gameSize } from "../shared/catalog.js";
import { button, byId, element, escapeHtml, icon } from "../shared/dom.js";
import { keepFocus } from "../shared/focus.js";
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
} from "../shared/selection.js";
import { offerUndo } from "../shared/undo-toast.js";
import { showCalculatorSlide } from "./mobile-slides.js";
import { isMobile } from "./viewport.js";

const NEARLY_FULL_PERCENT = 85;
const TOPBAR_HEIGHT = 72;

const inGB = (size) => `${size.toFixed(2)} GB`;

const presets = byId("harddiskPresets");
const progress = byId("storageProgress");
const warning = byId("storageWarning");

export function initSummary() {
  byId("clearSelectedBtn").addEventListener("click", clearGames);
  onCatalogChange(render);
  onSelectionChange(() => {
    render();
    announceUsage();
  });
}

function clearGames() {
  const { count } = usage();
  if (count === 0) return;
  offerUndo(`${count} game dihapus dari daftar.`, clearSelection());
}

function announceUsage() {
  const { count, totalGB, remainingGB } = usage();
  const remaining = remainingGB < 0 ? `kurang ${inGB(-remainingGB)}` : `sisa ${inGB(remainingGB)}`;
  announce(`${count} game dipilih, total ${inGB(totalGB)}, ${remaining}.`);
}

/** Scrolls to the warning that the games don't fit, and shakes it. */
export function remindOfFullStorage() {
  const card = warning.closest(".storage-card");
  const { top, bottom } = card.getBoundingClientRect();
  const isVisible = !isMobile() && top >= TOPBAR_HEIGHT && bottom <= innerHeight - 20;

  if (isVisible) {
    shake(warning);
    return;
  }
  if (isMobile()) showCalculatorSlide();
  card.scrollIntoView({ block: "center" });
  setTimeout(() => shake(warning), 340);
}

function render() {
  renderHarddisks();
  renderUsage();
  renderSelectedGames();
}

function renderHarddisks() {
  const chosen = chosenHarddisk();

  const buttons = allHarddisks().map((harddisk) => {
    const name = harddisk.name.replace(/^harddisk(\s+external)?\s+/i, "");
    const preset = button("key preset-btn", `${name} (${harddisk.capacityGB} GB)`, () => {
      chooseHarddisk(harddisk);
      pop(presets.querySelector('[aria-pressed="true"]'));
    });
    preset.setAttribute("aria-pressed", harddisk === chosen);
    return preset;
  });
  keepFocus(presets, () => presets.replaceChildren(...buttons));
}

function renderUsage() {
  const { count, totalGB, capacityGB, remainingGB } = usage();
  const percent = (totalGB / capacityGB) * 100;
  const isOverfull = remainingGB < 0;

  countTo(byId("totalCount"), count);
  countTo(byId("totalSizeGB"), totalGB, inGB);

  progress.style.width = `${Math.min(100, percent).toFixed(1)}%`;
  progress.classList.toggle("danger", isOverfull);
  progress.classList.toggle("warning", !isOverfull && percent >= NEARLY_FULL_PERCENT);
  byId("usagePercent").textContent = `${percent.toFixed(1)}% terpakai`;
  byId("remainingSpace").textContent = isOverfull
    ? `Kurang: ${inGB(-remainingGB)}`
    : `Sisa: ${inGB(remainingGB)}`;

  const remaining = byId("remainingMemoryStat");
  countTo(remaining, remainingGB, inGB);
  remaining.classList.toggle("danger", isOverfull);
  warning.classList.toggle("hidden", !isOverfull);
}

function renderSelectedGames() {
  const items = selectedGames().map((game, index) => {
    const item = element(
      "li",
      "selected-item",
      `<div class="selected-item-info">
        <span class="muted">${index + 1}.</span>
        <span class="selected-item-name">${escapeHtml(game.name)}</span>
      </div>
      <div class="selected-item-right">
        <span class="selected-item-size">${escapeHtml(gameSize(game))}</span>
      </div>`
    );
    item.dataset.key = game.id;
    const remove = button("key remove-btn", "", () => toggleGame(game));
    remove.innerHTML = icon("close");
    remove.setAttribute("aria-label", `Hapus ${game.name}`);
    item.lastElementChild.append(remove);
    return item;
  });

  updateList(
    byId("selectedList"),
    items.length > 0
      ? items
      : [element("li", "empty-state", "Belum ada game dipilih. Klik game untuk menambahkan.")]
  );
}
