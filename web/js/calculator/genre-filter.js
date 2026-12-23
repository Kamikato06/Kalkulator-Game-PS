// Shows only the games of one genre. The most common genres are in a row above the games, and a panel
// that opens below it has every genre.

import { countGenres } from "../shared/catalog.js";
import { button, byId, element } from "../shared/dom.js";
import { keepFocus } from "../shared/focus.js";
import { allGames, onCatalogChange } from "../shared/selection.js";

const QUICK_GENRES = 6;

const filter = byId("genreFilter");
const quickRow = byId("quickGenres");
const moreButton = byId("moreGenresBtn");
const panel = byId("genrePanel");
const searchInput = byId("genreSearch");
const list = byId("genreList");

let genres = new Map();
let chosen = null;

/** The genre that the visitor chose, or `null` for every genre. */
export const chosenGenre = () => chosen;
export const hasChosenGenre = (game) => !chosen || Boolean(game.genres?.includes(chosen));

/** Calls `onChoose` when the visitor chooses another genre. */
export function initGenreFilter(onChoose) {
  const choose = (genre) => {
    chosen = genre;
    render(choose);
    onChoose();
  };

  onCatalogChange(() => {
    genres = countGenres(allGames());
    if (!genres.has(chosen)) chosen = null;
    filter.classList.toggle("hidden", genres.size === 0);
    render(choose);
  });
  initPanel();
}

function initPanel() {
  moreButton.addEventListener("click", () => (isOpen() ? closePanel() : openPanel()));
  searchInput.addEventListener("input", searchList);
  filter.addEventListener("keydown", ({ key }) => {
    if (key !== "Escape" || !isOpen()) return;
    closePanel();
    moreButton.focus();
  });
  document.addEventListener("click", ({ target }) => {
    if (!filter.contains(target)) closePanel();
  });
}

const isOpen = () => !panel.classList.contains("hidden");

function openPanel() {
  panel.classList.remove("hidden");
  moreButton.setAttribute("aria-expanded", "true");
  searchInput.value = "";
  searchList();
  list.scrollTop = 0;
  // On a phone, this would cover the list with the keyboard.
  if (matchMedia("(pointer: fine)").matches) searchInput.focus();
}

function closePanel() {
  panel.classList.add("hidden");
  moreButton.setAttribute("aria-expanded", "false");
}

function searchList() {
  const query = searchInput.value.trim().toLowerCase();
  for (const item of list.children) item.classList.toggle("hidden", !item.dataset.key.toLowerCase().includes(query));
  byId("genreEmpty").classList.toggle("hidden", Boolean(list.querySelector(":scope > :not(.hidden)")));
}

function render(choose) {
  const names = [...genres.keys()];
  const quick = names.slice(0, QUICK_GENRES);
  const isInPanel = Boolean(chosen) && !quick.includes(chosen);

  keepFocus(quickRow, () =>
    quickRow.replaceChildren(
      genreButton("key", "Semua", !chosen, () => choose(null)),
      ...quick.map((name) => genreButton("key", name, name === chosen, () => choose(name)))
    )
  );

  byId("moreGenresLabel").textContent = isInPanel ? chosen : "Lainnya";
  moreButton.classList.toggle("is-chosen", isInPanel);
  list.replaceChildren(
    ...names.sort((a, b) => a.localeCompare(b)).map((name) => {
      const item = genreButton("genre-item", name, name === chosen, () => {
        closePanel();
        moreButton.focus();
        choose(name);
      });
      item.append(element("span", "genre-count", genres.get(name)));
      return item;
    })
  );
}

function genreButton(className, name, isChosen, onClick) {
  const node = button(className, name, onClick);
  node.dataset.key = name;
  node.setAttribute("aria-pressed", isChosen);
  return node;
}
