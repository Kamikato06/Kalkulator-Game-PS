import { escapeHtml } from "./dom.js";

/** The genres of a game for its card, as HTML. */
export function genreTags({ genres = [] }) {
  if (genres.length === 0) return "";
  const tags = genres.map((genre) => `<span class="genre-tag">${escapeHtml(genre)}</span>`);
  return `<div class="game-genres">${tags.join("")}</div>`;
}
