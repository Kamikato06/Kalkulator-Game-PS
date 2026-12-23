import { element } from "./dom.js";

const PLACEHOLDER = '<span class="game-thumb-placeholder">PS4 GAME</span>';

/** The frame for a game's cover, which shows a placeholder until there's an image. */
export function createThumbnail(game) {
  const frame = element("div", "game-thumb-wrap", PLACEHOLDER);
  if (game.imageUrl) showThumbnail(frame, game.imageUrl, game.name);
  return frame;
}

export function showThumbnail(frame, url, alt) {
  const image = element("img", "game-thumb");
  image.alt = alt;
  image.loading = "lazy";
  image.decoding = "async";
  image.onerror = () => (frame.innerHTML = PLACEHOLDER);
  image.src = url;
  frame.replaceChildren(image);
}
