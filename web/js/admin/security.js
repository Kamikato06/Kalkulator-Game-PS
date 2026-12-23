import { post, request } from "../shared/api.js";
import { byId, whileBusy } from "../shared/dom.js";
import { showError, showSuccess } from "./message.js";

const emailInput = byId("smtpEmail");
const appPasswordInput = byId("smtpAppPassword");

export function initSecurity() {
  byId("adminSmtpForm").addEventListener("submit", saveSmtp);
  byId("adminChangePassForm").addEventListener("submit", changePassword);
}

export async function loadSmtp() {
  const { configured, email } = await request("/api/admin/smtp");
  const summary = byId("dashSmtpStatus");
  const badge = byId("smtpStatusBadge");

  emailInput.value = email;
  summary.textContent = configured ? "Aktif" : "Belum Diatur";
  setTone(summary, configured);
  badge.textContent = configured ? `Aktif (${email})` : "Belum diatur";
  setTone(badge, configured);
}

function setTone(element, isConfigured) {
  element.classList.toggle("tone-success", isConfigured);
  element.classList.toggle("tone-warning", !isConfigured);
}

async function saveSmtp(event) {
  event.preventDefault();

  try {
    const { message } = await whileBusy(event.submitter, () =>
      post("/api/admin/smtp", { email: emailInput.value, appPassword: appPasswordInput.value })
    );
    appPasswordInput.value = "";
    await loadSmtp();
    showSuccess(message);
  } catch (error) {
    showError(error);
  }
}

async function changePassword(event) {
  event.preventDefault();
  const form = event.currentTarget;

  try {
    const { message } = await whileBusy(event.submitter, () =>
      post("/api/admin/change-password", {
        currentPassword: byId("currentAdminPass").value,
        newPassword: byId("newAdminPass").value
      })
    );
    form.reset();
    showSuccess(message);
  } catch (error) {
    showError(error);
  }
}
