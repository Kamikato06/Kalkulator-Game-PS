import { post, request } from "../shared/api.js";
import { byId, showStatus, whileBusy } from "../shared/dom.js";
import { checkFields } from "../shared/field-errors.js";

const section = byId("authSection");
const dashboard = byId("adminDashboard");
const setupForm = byId("adminSetupForm");
const loginForm = byId("adminLoginForm");
const logoutButton = byId("adminLogoutBtn");
const message = byId("authStatusMsg");

const checkConfirmation = checkFields([
  [
    byId("setupPasswordConfirm"),
    ({ value }) => (value === byId("setupPassword").value ? "" : "Belum sama dengan password di atas.")
  ]
]);

let loadDashboard;

/** Asks for the password first, and calls `onLogin` to fill the dashboard before it shows. */
export function initAuth(onLogin) {
  loadDashboard = onLogin;
  setupForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (checkConfirmation()) submitPassword(event, "/api/admin/setup", byId("setupPassword").value);
  });
  loginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    submitPassword(event, "/api/admin/login", byId("loginPassword").value);
  });
  logoutButton.addEventListener("click", () => attempt(() => post("/api/admin/logout")));
  attempt(() => {});
}

function submitPassword({ currentTarget: form, submitter }, url, password) {
  whileBusy(submitter, () =>
    attempt(async () => {
      await post(url, { password });
      form.reset();
    })
  );
}

/** Runs an action that may log the admin in or out, and shows the matching section. */
async function attempt(action) {
  try {
    await action();
    const { initialized, authenticated } = await request("/api/admin/status");
    if (authenticated) await loadDashboard();
    message.classList.add("hidden");
    show({ initialized, authenticated });
  } catch (error) {
    showStatus(message, "error", error.message);
  }
}

function show({ initialized, authenticated }) {
  section.classList.toggle("hidden", authenticated);
  dashboard.classList.toggle("hidden", !authenticated);
  logoutButton.classList.toggle("hidden", !authenticated);
  setupForm.classList.toggle("hidden", initialized);
  loginForm.classList.toggle("hidden", !initialized);
  byId("authTitle").textContent = initialized ? "Login Admin" : "Setup Password Admin";
  byId("authSubtitle").textContent = initialized
    ? "Masukkan password untuk mengakses dashboard CRUD"
    : "Buat password pertama kali untuk mengamankan dashboard";
}
