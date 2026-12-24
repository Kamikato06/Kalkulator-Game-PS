// Rows of covers that slide past in opposite directions.

import { byId, element } from "../shared/dom.js";
import { mediaUrl } from "../shared/media-url.js";
import { onCatalogChange } from "../shared/selection.js";
import { WALL, findGames } from "./featured-games.js";

const wall = byId("coverWall");

export function initCoverWall() {
  // Loads the covers shortly before the visitor scrolls to them.
  const observer = new IntersectionObserver(
    ([{ isIntersecting }]) => {
      if (!isIntersecting) return;
      observer.disconnect();
      onCatalogChange(render);
      render();
    },
    { rootMargin: "500px" }
  );
  observer.observe(wall);
}

function render() {
  if (wall.childElementCount > 0) return;
  const rows = WALL.map(findGames).filter((games) => games.length > 0);
  wall.append(...rows.map(createRow));
}

/** Has every cover twice, so the row can start over without a jump. */
function createRow(games) {
  const row = element("div", "wall-row");
  row.append(...[...games, ...games].map(createCover));
  return row;
}

function createCover({ imageUrl }) {
  const cover = element("img", "wall-cover");
  cover.alt = "";
  cover.width = 400;
  cover.height = 225;
  cover.loading = "lazy";
  cover.decoding = "async";
  cover.src = mediaUrl(imageUrl);
  return cover;
}
