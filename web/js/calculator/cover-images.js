import { request } from "../shared/api.js";
import { showThumbnail } from "../shared/game-thumbnail.js";
import { load, save } from "../shared/storage.js";

const CACHE_KEY = "kazugames_ps4_imgs_v3";

/** Cover URLs by game name, or `null` for games without a cover in any store. */
const covers = load(CACHE_KEY, {});

/** Looks up a cover for a game whose catalog entry has no image. */
export async function findCover(game, frame) {
  if (covers[game.name] === undefined) {
    try {
      const { imageUrl } = await request(`/api/steam-image?name=${encodeURIComponent(game.name)}`);
      covers[game.name] = imageUrl;
      save(CACHE_KEY, covers);
    } catch {
      return; // Tries again the next time the game shows.
    }
  }
  if (covers[game.name]) showThumbnail(frame, covers[game.name], game.name);
}
