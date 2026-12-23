import { gameSize, searchGames } from "../shared/catalog.js";
import { byId, element, escapeHtml } from "../shared/dom.js";
import { createThumbnail } from "../shared/game-thumbnail.js";
import { paginate, renderPagination } from "../shared/pagination.js";
import { revealIn } from "../shared/reveal.js";
import { findCover } from "./cover-images.js";
import { allGames, isSelected, onCatalogChange, onSelectionChange, toggleGame } from "./state.js";
import { isMobile } from "./viewport.js";

const PAGE_SIZE = 18;
const SEARCH_DELAY_MS = 60;
const PRESS_MS = 115;

const collator = new Intl.Collator("id");
const SORT_ORDERS = {
  "no-asc": (a, b) => a.no - b.no,
  "name-asc": (a, b) => collator.compare(a.name, b.name),
  "size-desc": (a, b) => b.sizeGB - a.sizeGB,
  "size-asc": (a, b) => a.sizeGB - b.sizeGB,
  "selected-first": (a, b) => isSelected(b) - isSelected(a)
};

const grid = byId("gameGrid");
const paginationBar = byId("paginationBar");
const searchInput = byId("searchInput");
const sortSelect = byId("sortSelect");

let currentPage = 1;
let hasRevealedCards = false;

export function initCatalog() {
  let searchTimer;
  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(renderFirstPage, SEARCH_DELAY_MS);
  });
  sortSelect.addEventListener("change", renderFirstPage);

  onCatalogChange(() => {
    byId("catalogTotalCount").textContent = allGames().length;
    render();
  });
  onSelectionChange((toggledGame) => {
    if (toggledGame && sortSelect.value !== "selected-first") {
      updateCard(toggledGame);
    } else {
      render();
    }
  });
}

export function showCatalogError(message) {
  grid.replaceChildren(emptyState(`Gagal memuat database game (${escapeHtml(message)}).`));
}

function renderFirstPage() {
  currentPage = 1;
  render();
}

function goToPage(page) {
  if (page === currentPage) return;
  const direction = page > currentPage ? "next" : "prev";
  currentPage = page;
  render(direction);
  if (isMobile()) grid.closest(".catalog-panel").scrollIntoView({ behavior: "smooth" });
}

/** `direction` is set when the visitor turns the page, which slides the cards in. */
function render(direction) {
  const games = searchGames(allGames(), searchInput.value).sort(SORT_ORDERS[sortSelect.value]);
  const view = paginate(games, currentPage, PAGE_SIZE);
  currentPage = view.page;

  grid.classList.remove("page-anim-next", "page-anim-prev");
  renderPagination(paginationBar, view, goToPage);
  if (view.items.length === 0) {
    grid.replaceChildren(emptyState("Tidak ada game yang cocok."));
    return;
  }

  grid.replaceChildren(
    ...view.items.map((game, index) => {
      const card = createCard(game);
      animateCard(card, index, direction);
      return card;
    })
  );
  if (direction) {
    grid.classList.add(`page-anim-${direction}`);
  } else if (!hasRevealedCards) {
    hasRevealedCards = true;
    revealIn(grid);
  }
}

function createCard(game) {
  const card = element(
    "div",
    "game-card",
    `<div class="game-card-top">
      <div class="game-title">${escapeHtml(game.name)}</div>
      <div class="game-check"></div>
    </div>
    <div class="game-meta">
      <span class="badge">#${game.no || "-"}</span>
      <span class="size-pill">${escapeHtml(gameSize(game))}</span>
    </div>`
  );
  const thumbnail = createThumbnail(game);
  if (!game.imageUrl) findCover(game, thumbnail);
  card.prepend(thumbnail);

  card.dataset.gameId = game.id;
  card.tabIndex = 0;
  card.setAttribute("role", "checkbox");
  markSelected(card, isSelected(game));

  card.addEventListener("click", () => toggleGame(game));
  card.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    toggleGame(game);
  });
  return card;
}

function animateCard(card, index, direction) {
  const step = Math.min(index, 8);

  if (direction) {
    card.classList.add("card-enter");
    card.style.setProperty("--enter-delay", `${step * 35}ms`);
    card.addEventListener("animationend", (event) => {
      if (event.target === card) card.classList.replace("card-enter", "reveal-done");
    });
    return;
  }

  card.dataset.reveal = index % 2 === 0 ? "left" : "right";
  card.style.setProperty("--reveal-delay", `${step * 45}ms`);
  if (hasRevealedCards) card.classList.add("is-revealed", "reveal-done");
}

function updateCard(game) {
  const card = grid.querySelector(`[data-game-id="${CSS.escape(game.id)}"]`);
  if (!card) return;

  card.classList.add("reveal-done", "is-pressing");
  setTimeout(() => card.classList.remove("is-pressing"), PRESS_MS);
  markSelected(card, isSelected(game));
}

function markSelected(card, selected) {
  card.classList.toggle("selected", selected);
  card.setAttribute("aria-checked", selected);
  card.querySelector(".game-check").textContent = selected ? "✓" : "";
}

function emptyState(html) {
  const message = element("div", "empty-state", html);
  message.style.gridColumn = "1 / -1";
  return message;
}
