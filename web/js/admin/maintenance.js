import { post, request } from "../shared/api.js";
import { byId } from "../shared/dom.js";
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
  toggleButton.disabled = true;

  try {
    await post("/api/admin/maintenance", { active: isActive });
    showSuccess(
      isActive
        ? "Notifikasi Maintenance DIAKTIFKAN di web publik."
        : "Notifikasi Maintenance DIMATIKAN. Web kembali normal."
    );
  } catch (error) {
    render(wasActive);
    showError(error);
  } finally {
    toggleButton.disabled = false;
  }
}

function render(active) {
  isActive = active;
  badge.textContent = active ? "🟠 AKTIF" : "🟢 NONAKTIF (Normal)";
  badge.style.background = active ? "#fed7aa" : "#bbf7d0";
  toggleButton.textContent = active ? "✅ Matikan Notif Maintenance" : "⚠️ Aktifkan Notif Maintenance";
  toggleButton.classList.toggle("btn-primary", !active);
  toggleButton.classList.toggle("btn-secondary", active);
}
