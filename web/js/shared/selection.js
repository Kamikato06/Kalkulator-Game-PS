// The catalog, and the games and harddisk that the visitor chose. The landing page and the calculator
// share them, so a game that is chosen on one is also chosen on the other.

import { load, save } from "./storage.js";

const SELECTED_KEY = "kazugames_selected_ids_v2";
const DEFAULT_HARDDISK = { name: "Harddisk External 500 GB", capacityGB: 465 };

const selectedIds = new Set(load(SELECTED_KEY, []));
const catalogListeners = [];
const selectionListeners = [];
let games = [];
let harddisks = [];
let harddiskId = null;

/** Calls `listener` when the games or harddisks have loaded. */
export const onCatalogChange = (listener) => catalogListeners.push(listener);

/**
 * Calls `listener` when the chosen games or harddisk change. It receives the game that was toggled,
 * if there's exactly one.
 */
export const onSelectionChange = (listener) => selectionListeners.push(listener);

export const allGames = () => games;
export const allHarddisks = () => harddisks;
export const isSelected = (game) => selectedIds.has(game.id);
export const selectedGames = () => games.filter(isSelected);

export function setCatalog(catalog) {
  games = catalog.games;
  harddisks = catalog.harddisks;
  catalogListeners.forEach((listener) => listener());
}

export function toggleGame(game) {
  if (!selectedIds.delete(game.id)) selectedIds.add(game.id);
  selectionChanged(game);
}

/** Returns a function that puts the chosen games back. */
export function clearSelection() {
  const cleared = [...selectedIds];
  selectedIds.clear();
  selectionChanged();

  return () => {
    cleared.forEach((id) => selectedIds.add(id));
    selectionChanged();
  };
}

export function chooseHarddisk(harddisk) {
  harddiskId = harddisk.id;
  selectionChanged();
}

export function chosenHarddisk() {
  return harddisks.find(({ id }) => id === harddiskId) ?? harddisks[0] ?? DEFAULT_HARDDISK;
}

/** The size of the chosen games compared with the chosen harddisk. */
export function usage() {
  const chosen = selectedGames();
  const totalGB = chosen.reduce((sum, game) => sum + game.sizeGB, 0);
  const { capacityGB } = chosenHarddisk();

  return { count: chosen.length, totalGB, capacityGB, remainingGB: capacityGB - totalGB };
}

function selectionChanged(toggledGame) {
  save(SELECTED_KEY, [...selectedIds]);
  selectionListeners.forEach((listener) => listener(toggledGame));
}
