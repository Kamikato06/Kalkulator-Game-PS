import { pop } from "../motion/effects.js";
import { post, request } from "../shared/api.js";
import { byId, whileBusy } from "../shared/dom.js";
import { showError, showSuccess } from "./message.js";

const badge = byId("adminMaintBadge");
const toggleButton = byId("adminMaintToggleBtn");

let isActive = false;

export function initMaintenance() {
  toggleButton.addEventListener("click", toggle);
}

export async function loadMaintenance() {
  const { active } = await request("/api/maintenance", { cache: "no-store" });
  render(active);
}

async function toggle() {
  const wasActive = isActive;
  render(!wasActive);
  pop(badge);

  try {
    await whileBusy(toggleButton, () => post("/api/admin/maintenance", { active: isActive }));
    showSuccess(
      isActive
        ? "Notifikasi Maintenance DIAKTIFKAN di web publik."
        : "Notifikasi Maintenance DIMATIKAN. Web kembali normal."
    );
  } catch (error) {
    render(wasActive);
    showError(error);
  }
}

function render(active) {
  isActive = active;
  badge.textContent = active ? "Aktif" : "Nonaktif (normal)";
  badge.classList.toggle("tone-warning", active);
  badge.classList.toggle("tone-success", !active);
  toggleButton.textContent = active ? "Matikan Notif Maintenance" : "Aktifkan Notif Maintenance";
  toggleButton.classList.toggle("btn-primary", !active);
}
