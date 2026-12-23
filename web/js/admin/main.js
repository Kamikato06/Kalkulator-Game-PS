import { initAuth } from "./auth.js";
import { loadCatalog } from "./catalog.js";
import { initGames } from "./games.js";
import { initHarddisks } from "./harddisks.js";
import { initMaintenance, loadMaintenance } from "./maintenance.js";
import { initOrders, loadOrders } from "./orders.js";
import { initSecurity, loadSmtp } from "./security.js";
import { initTabs } from "./tabs.js";

initTabs();
initGames();
initHarddisks();
initOrders();
initMaintenance();
initSecurity();
initAuth(() => Promise.all([loadCatalog(), loadOrders(), loadMaintenance(), loadSmtp()]));
