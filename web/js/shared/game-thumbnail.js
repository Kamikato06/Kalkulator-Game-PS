import { element } from "./dom.js";
import { mediaUrl } from "./media-url.js";

const PLACEHOLDER = '<span class="game-thumb-placeholder">PS4 GAME</span>';

/** The frame for a game's cover, which shows a placeholder until there's an image. */
export function createThumbnail(game) {
  const frame = element("div", "game-thumb-wrap", PLACEHOLDER);
  if (game.imageUrl) showThumbnail(frame, game.imageUrl);
  return frame;
}

export function showThumbnail(frame, url) {
  const image = element("img", "game-thumb");
  image.alt = ""; // The name of the game is next to it.
  image.loading = "lazy";
  image.decoding = "async";
  image.onerror = () => (frame.innerHTML = PLACEHOLDER);
  image.onload = () => image.classList.remove("is-loading");
  image.src = mediaUrl(url);
  image.classList.toggle("is-loading", !image.complete);
  frame.replaceChildren(image);
}
