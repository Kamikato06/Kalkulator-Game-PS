// The genre field of the game form: text with commas, and buttons for the genres that games already have.

import { countGenres } from "../shared/catalog.js";
import { button, byId } from "../shared/dom.js";
import { keepFocus } from "../shared/focus.js";
import { games, onCatalogChange } from "./catalog.js";

const input = byId("adminGameGenres");
const choices = byId("adminGenreChoices");

let knownGenres = [];

export function initGenreField() {
  input.addEventListener("input", markChosen);
  onCatalogChange(() => {
    knownGenres = [...countGenres(games()).keys()];
    keepFocus(choices, () => choices.replaceChildren(...knownGenres.map(createChoice)));
    markChosen();
  });
}

/** The genres in the field, each once, and spelled as in the other games. */
export function genres() {
  const names = input.value.split(",").map((name) => name.trim()).filter(Boolean);
  return [...new Set(names.map((name) => knownGenres.find((known) => isSame(known, name)) ?? name))];
}

export function setGenres(names) {
  input.value = names.join(", ");
  markChosen();
}

function createChoice(name) {
  const choice = button("key", name, () => {
    const current = genres();
    setGenres(current.includes(name) ? current.filter((genre) => genre !== name) : [...current, name]);
  });
  choice.dataset.key = name;
  return choice;
}

function markChosen() {
  const chosen = genres();
  for (const choice of choices.children) choice.setAttribute("aria-pressed", chosen.includes(choice.dataset.key));
}

const isSame = (a, b) => a.toLowerCase() === b.toLowerCase();
