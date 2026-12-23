import { byId } from "../shared/dom.js";
import { initTabs } from "../shared/tabs.js";

const panels = document.querySelectorAll(".tab-panel");

export function initAdminTabs() {
  initTabs(byId("adminTabs"), (tab) => {
    panels.forEach((panel) => panel.classList.toggle("hidden", panel.id !== tab.getAttribute("aria-controls")));
  });
}
