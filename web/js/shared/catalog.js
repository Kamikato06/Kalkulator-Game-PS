import { request } from "./api.js";
import { load, save } from "./storage.js";

const CACHE_KEYS = { games: "kazugames_games_cache_v1", harddisks: "kazugames_hdds_cache_v1" };

export async function fetchCatalog() {
  const [games, harddisks] = await Promise.all([
    request("/api/games?fresh=1"),
    request("/api/harddisks?fresh=1")
  ]);
  return { games, harddisks };
}

/** The catalog, or the copy that ships with the site while the API is unavailable. */
export async function fetchPublicCatalog() {
  const [games, harddisks] = await Promise.all([
    request("/api/games?fresh=1").catch(() => request("/data/games.json")),
    request("/api/harddisks?fresh=1").catch(() => request("/data/harddisks.json"))
  ]);
  return { games, harddisks };
}

/** The catalog from the previous visit, which shows until the current one has loaded. */
export function cachedCatalog() {
  const games = load(CACHE_KEYS.games, []);
  const harddisks = load(CACHE_KEYS.harddisks, []);

  return games.length > 0 && harddisks.length > 0 ? { games, harddisks } : null;
}

export function cacheCatalog({ games, harddisks }) {
  save(CACHE_KEYS.games, games);
  save(CACHE_KEYS.harddisks, harddisks);
}

export function searchGames(games, text) {
  const query = text.trim().toLowerCase();

  return games.filter((game) => `${game.name} ${game.no}`.toLowerCase().includes(query));
}

/** How many games each genre has, from the genre with the most games to the one with the fewest. */
export function countGenres(games) {
  const counts = new Map();
  for (const { genres = [] } of games) {
    for (const genre of genres) counts.set(genre, (counts.get(genre) ?? 0) + 1);
  }
  return new Map([...counts].sort(([nameA, a], [nameB, b]) => b - a || nameA.localeCompare(nameB)));
}

export function gameSize(game) {
  return game.displaySize || formatSize(game.sizeGB);
}

function formatSize(gb) {
  if (!gb || gb <= 0) return "0 GB";
  if (gb < 1) return `${Math.round(gb * 1024)} MB`;
  return `${Number(gb.toFixed(2))} GB`;
}
