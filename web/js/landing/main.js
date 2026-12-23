import { countTo } from "../motion/count.js";
import { initMotion } from "../motion/main.js";
import { splitWords } from "../motion/words.js";
import { cacheCatalog, cachedCatalog, fetchPublicCatalog } from "../shared/catalog.js";
import { byId } from "../shared/dom.js";
import { checkMaintenance } from "../shared/maintenance.js";
import { revealIn } from "../shared/reveal.js";
import { allGames, onCatalogChange, setCatalog } from "../shared/selection.js";
import { initTheme } from "../shared/theme.js";
import { initCoverWall } from "./cover-wall.js";
import { initNavigation } from "./navigation.js";
import { initTutorialPlayer } from "./tutorial-player.js";

initTheme();
initMotion();
splitWords(byId("heroTitle"));
revealIn(document);
initTutorialPlayer();
initCoverWall();
initNavigation();
checkMaintenance();
onCatalogChange(showGameCount);
loadCatalog();

/** Also caches the catalog, so the calculator opens without waiting for it. */
async function loadCatalog() {
  const cached = cachedCatalog();
  if (cached) setCatalog(cached);

  try {
    const catalog = await fetchPublicCatalog();
    cacheCatalog(catalog);
    setCatalog(catalog);
  } catch {} // The page is still useful with the cached catalog, or without one.
}

function showGameCount() {
  countTo(byId("landGameCount"), allGames().length, (count) => `${Math.round(count).toLocaleString("id-ID")} Game`);
}
