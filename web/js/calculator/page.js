import { initMotion } from "../motion/main.js";
import { checkMaintenance } from "../shared/maintenance.js";
import { initTheme } from "../shared/theme.js";
import "./main.js";

initTheme();
initMotion();
checkMaintenance();
