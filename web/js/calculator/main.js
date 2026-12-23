// Runs once the calculator's HTML is on the page: directly on /kalkulator, or after the landing
// page has loaded it (see `landing/navigation.js`).

import { cacheCatalog, cachedCatalog, fetchPublicCatalog } from "../shared/catalog.js";
import { revealIn } from "../shared/reveal.js";
import { setCatalog } from "../shared/selection.js";
import { initCatalog, showCatalogError, showCatalogLoading } from "./catalog.js";
import { initMobileSlides } from "./mobile-slides.js";
import { initOrderForm } from "./order-form.js";
import { initOrderHistory } from "./order-history.js";
import { initSummary } from "./summary.js";

initCatalog();
initMobileSlides();
initSummary();
initOrderForm();
initOrderHistory();
revealIn(document);
loadCatalog();

async function loadCatalog() {
  const cached = cachedCatalog();
  if (cached) setCatalog(cached);
  else showCatalogLoading();

  try {
    const catalog = await fetchPublicCatalog();
    if (JSON.stringify(catalog) === JSON.stringify(cached)) return;
    cacheCatalog(catalog);
    setCatalog(catalog);
  } catch (error) {
    if (!cached) showCatalogError(error.message, loadCatalog);
  }
}
