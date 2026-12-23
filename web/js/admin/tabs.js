const buttons = document.querySelectorAll(".tab-btn");
const panels = document.querySelectorAll(".tab-panel");

export function initTabs() {
  buttons.forEach((button) => button.addEventListener("click", () => showTab(button.dataset.tab)));
}

function showTab(tab) {
  buttons.forEach((button) => button.classList.toggle("active", button.dataset.tab === tab));
  panels.forEach((panel) => panel.classList.toggle("hidden", panel.dataset.panel !== tab));
}
