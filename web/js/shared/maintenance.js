import { request } from "./api.js";
import { button, byId, element } from "./dom.js";

/** Covers the page during maintenance, or only reminds a logged-in admin of it. */
export async function checkMaintenance() {
  let status;
  try {
    status = await request("/api/maintenance", { cache: "no-store" });
  } catch {
    return; // Without the API, the site still works with the catalog it ships with.
  }

  if (!status.active) return;
  if (status.adminBypass) {
    showAdminReminder();
  } else {
    byId("maintenanceOverlay").classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }
}

function showAdminReminder() {
  const pill = element("div", "admin-maint-pill", "<span>🛠️ Mode Maintenance Aktif (Akses Admin)</span>");
  const close = button("", "×", () => pill.remove());
  close.setAttribute("aria-label", "Tutup");
  pill.append(close);
  document.body.append(pill);
}
