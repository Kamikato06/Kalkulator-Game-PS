import { cacheCatalog, fetchPublicCatalog } from "../shared/catalog.js";
import { byId } from "../shared/dom.js";
import { checkMaintenance } from "../shared/maintenance.js";
import { revealIn } from "../shared/reveal.js";
import { initNavigation } from "./navigation.js";
import { initTutorialPlayer } from "./tutorial-player.js";

revealIn(document);
initTutorialPlayer();
initNavigation();
checkMaintenance();
showGameCount();

/** Also caches the catalog, so the calculator opens without waiting for it. */
async function showGameCount() {
  try {
    const catalog = await fetchPublicCatalog();
    cacheCatalog(catalog);
    byId("landGameCount").textContent = `${catalog.games.length.toLocaleString("id-ID")} Game`;
  } catch {} // The page already shows an approximate count.
}
