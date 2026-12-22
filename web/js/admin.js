const ADMIN_PAGE_SIZE = 50;
let allGames = [];
let allHarddisks = [];
let adminCurrentPage = 1;

const authSection = document.getElementById("authSection");
const authTitle = document.getElementById("authTitle");
const authSubtitle = document.getElementById("authSubtitle");
const adminSetupForm = document.getElementById("adminSetupForm");
const setupPassword = document.getElementById("setupPassword");
const setupPasswordConfirm = document.getElementById("setupPasswordConfirm");
const adminLoginForm = document.getElementById("adminLoginForm");
const loginPassword = document.getElementById("loginPassword");
const authStatusMsg = document.getElementById("authStatusMsg");

const adminDashboard = document.getElementById("adminDashboard");
const adminLogoutBtn = document.getElementById("adminLogoutBtn");
const adminStatusMsg = document.getElementById("adminStatusMsg");

const dashGameCount = document.getElementById("dashGameCount");
const dashHddCount = document.getElementById("dashHddCount");
const dashOrderCount = document.getElementById("dashOrderCount");
const dashSmtpStatus = document.getElementById("dashSmtpStatus");
const adminMaintBadge = document.getElementById("adminMaintBadge");
const adminMaintToggleBtn = document.getElementById("adminMaintToggleBtn");
let isMaintenanceActive = false;

const tabBtns = document.querySelectorAll(".tab-btn");
const tabGames = document.getElementById("tabGames");
const tabHarddisks = document.getElementById("tabHarddisks");
const tabOrders = document.getElementById("tabOrders");
const tabSecurity = document.getElementById("tabSecurity");

// CRUD Games
const adminGameForm = document.getElementById("adminGameForm");
const adminGameId = document.getElementById("adminGameId");
const adminGameName = document.getElementById("adminGameName");
const adminGameSize = document.getElementById("adminGameSize");
const adminGameUnit = document.getElementById("adminGameUnit");
const adminGameImageFile = document.getElementById("adminGameImageFile");
const adminGameImageUrl = document.getElementById("adminGameImageUrl");
const adminGameClearImgBtn = document.getElementById("adminGameClearImgBtn");
const adminGameImagePreviewWrap = document.getElementById("adminGameImagePreviewWrap");
const adminGameImagePreview = document.getElementById("adminGameImagePreview");
const adminGameImageStatus = document.getElementById("adminGameImageStatus");
const adminGameSubmitBtn = document.getElementById("adminGameSubmitBtn");
const adminGameCancelBtn = document.getElementById("adminGameCancelBtn");
const adminGameSearch = document.getElementById("adminGameSearch");
const adminGameList = document.getElementById("adminGameList");
const adminPaginationBar = document.getElementById("adminPaginationBar");

// CRUD Harddisks
const adminHddForm = document.getElementById("adminHddForm");
const adminHddId = document.getElementById("adminHddId");
const adminHddName = document.getElementById("adminHddName");
const adminHddCap = document.getElementById("adminHddCap");
const adminHddNote = document.getElementById("adminHddNote");
const adminHddSubmitBtn = document.getElementById("adminHddSubmitBtn");
const adminHddCancelBtn = document.getElementById("adminHddCancelBtn");
const adminHddList = document.getElementById("adminHddList");

// Orders & Security
const adminOrderList = document.getElementById("adminOrderList");
const refreshOrdersBtn = document.getElementById("refreshOrdersBtn");
const adminSmtpForm = document.getElementById("adminSmtpForm");
const smtpEmailInput = document.getElementById("smtpEmail");
const smtpAppPasswordInput = document.getElementById("smtpAppPassword");
const smtpStatusBadge = document.getElementById("smtpStatusBadge");
const adminChangePassForm = document.getElementById("adminChangePassForm");
const currentAdminPass = document.getElementById("currentAdminPass");
const newAdminPass = document.getElementById("newAdminPass");

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatSize(gb) {
  if (!gb || gb <= 0) return "0 GB";
  if (gb < 1) return `${Math.round(gb * 1024)} MB`;
  return `${Number(gb.toFixed(2))} GB`;
}

function showAuthMsg(type, text) {
  authStatusMsg.className = `status-message ${type}`;
  authStatusMsg.textContent = text;
  authStatusMsg.classList.remove("hidden");
}

function showAdminMsg(type, text) {
  adminStatusMsg.className = `status-message ${type}`;
  adminStatusMsg.textContent = text;
  adminStatusMsg.classList.remove("hidden");
}

async function checkAuth() {
  try {
    const res = await fetch("/api/admin/status");
    const ct = res.headers.get("content-type") || "";
    if (!res.ok || !ct.includes("application/json")) {
      if (ct.includes("application/json")) {
        const errData = await res.json().catch(() => ({}));
        if (errData && errData.error) throw new Error(errData.error);
      }
      throw new Error("API Admin tidak tersedia (pastikan server lokal / Rust API aktif).");
    }
    const status = await res.json();

    adminSetupForm.classList.add("hidden");
    adminLoginForm.classList.add("hidden");

    if (!status.initialized) {
      authSection.classList.remove("hidden");
      adminDashboard.classList.add("hidden");
      adminLogoutBtn.classList.add("hidden");
      authTitle.textContent = "Setup Password Admin";
      authSubtitle.textContent = "Buat password pertama kali untuk mengamankan dashboard";
      adminSetupForm.classList.remove("hidden");
    } else if (!status.authenticated) {
      authSection.classList.remove("hidden");
      adminDashboard.classList.add("hidden");
      adminLogoutBtn.classList.add("hidden");
      authTitle.textContent = "Login Admin";
      authSubtitle.textContent = "Masukkan password untuk mengakses dashboard CRUD";
      adminLoginForm.classList.remove("hidden");
    } else {
      authSection.classList.add("hidden");
      adminDashboard.classList.remove("hidden");
      adminLogoutBtn.classList.remove("hidden");
      await loadDashboardData();
    }
  } catch (err) {
    authSection.classList.remove("hidden");
    adminDashboard.classList.add("hidden");
    showAuthMsg("error", err.message);
  }
}

function renderMaintToggleUI() {
  if (!adminMaintBadge || !adminMaintToggleBtn) return;
  if (isMaintenanceActive) {
    adminMaintBadge.textContent = "🟠 AKTIF";
    adminMaintBadge.style.background = "#fed7aa";
    adminMaintToggleBtn.textContent = "✅ Matikan Notif Maintenance";
    adminMaintToggleBtn.className = "btn btn-secondary btn-sm";
  } else {
    adminMaintBadge.textContent = "🟢 NONAKTIF (Normal)";
    adminMaintBadge.style.background = "#bbf7d0";
    adminMaintToggleBtn.textContent = "⚠️ Aktifkan Notif Maintenance";
    adminMaintToggleBtn.className = "btn btn-primary btn-sm";
  }
}

if (adminMaintToggleBtn) {
  adminMaintToggleBtn.addEventListener("click", async () => {
    const nextState = !isMaintenanceActive;
    isMaintenanceActive = nextState;
    renderMaintToggleUI();
    adminMaintToggleBtn.disabled = true;
    try {
      const saved = await enqueueWrite(() =>
        apiWrite("/api/admin/maintenance", "POST", { active: nextState })
      );
      isMaintenanceActive = !!saved.active;
      renderMaintToggleUI();
      showAdminMsg(
        "success",
        isMaintenanceActive
          ? "Notifikasi Maintenance DIAKTIFKAN di web publik."
          : "Notifikasi Maintenance DIMATIKAN. Web kembali normal."
      );
    } catch (err) {
      isMaintenanceActive = !nextState;
      renderMaintToggleUI();
      showAdminMsg("error", err.message);
    } finally {
      adminMaintToggleBtn.disabled = false;
    }
  });
}

async function loadDashboardData() {
  const [gRes, hRes, oRes, sRes, mRes] = await Promise.all([
    fetch("/api/games?fresh=1"),
    fetch("/api/harddisks?fresh=1"),
    fetch("/api/admin/orders"),
    fetch("/api/admin/smtp"),
    fetch("/api/maintenance?t=" + Date.now(), { cache: "no-store" })
  ]);

  const gData = await gRes.json().catch(() => null);
  if (!gRes.ok || !Array.isArray(gData)) {
    throw new Error((gData && gData.error) || `Gagal memuat daftar game (${gRes.status})`);
  }
  const hData = await hRes.json().catch(() => null);
  if (!hRes.ok || !Array.isArray(hData)) {
    throw new Error((hData && hData.error) || `Gagal memuat daftar harddisk (${hRes.status})`);
  }
  allGames = gData;
  allHarddisks = hData;
  try {
    localStorage.setItem("kazugames_games_cache_v1", JSON.stringify(allGames));
    localStorage.setItem("kazugames_hdds_cache_v1", JSON.stringify(allHarddisks));
  } catch {}
  const orders = oRes.ok ? await oRes.json() : [];
  const smtp = sRes.ok ? await sRes.json() : { configured: false };
  const maint = mRes && mRes.ok ? await mRes.json() : { active: false };
  isMaintenanceActive = !!maint.active;
  renderMaintToggleUI();

  dashGameCount.textContent = allGames.length;
  dashHddCount.textContent = allHarddisks.length;
  dashOrderCount.textContent = orders.length;

  if (smtp.configured) {
    dashSmtpStatus.textContent = "Aktif";
    dashSmtpStatus.style.color = "#34d399";
    smtpEmailInput.value = smtp.email;
    smtpStatusBadge.textContent = `Aktif (${smtp.email})`;
    smtpStatusBadge.style.color = "#6ee7b7";
  } else {
    dashSmtpStatus.textContent = "Belum Diatur";
    dashSmtpStatus.style.color = "#fbbf24";
    smtpStatusBadge.textContent = "Belum diatur";
    smtpStatusBadge.style.color = "";
  }

  renderAdminGames();
  renderAdminHarddisks();
  renderAdminOrders(orders);
}

// ---------- Optimistic CRUD helpers (UI instan + antrean tulis berurutan) ----------
let writeChain = Promise.resolve();
function enqueueWrite(task) {
  const run = writeChain.then(task, task);
  writeChain = run.catch(() => {});
  return run;
}

async function apiWrite(url, method, payload) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: payload === undefined ? undefined : JSON.stringify(payload)
  });
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) throw new Error(data.error || `Gagal menyimpan (${res.status})`);
  return data;
}

function renderAfterLocalChange() {
  try {
    localStorage.setItem("kazugames_games_cache_v1", JSON.stringify(allGames.filter((g) => !String(g.id).startsWith("tmp_"))));
    localStorage.setItem("kazugames_hdds_cache_v1", JSON.stringify(allHarddisks.filter((h) => !String(h.id).startsWith("tmp_"))));
  } catch {}
  dashGameCount.textContent = allGames.length;
  dashHddCount.textContent = allHarddisks.length;
  renderAdminGames();
  renderAdminHarddisks();
}

function sizeToGB(size, unit) {
  return unit === "MB" ? Number((size / 1024).toFixed(4)) : Number(size.toFixed(4));
}

function getAdminPageNumbers(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = [1];
  if (current > 3) pages.push("...");
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let i = start; i <= end; i++) pages.push(i);
  if (current < total - 2) pages.push("...");
  pages.push(total);
  return pages;
}

function renderAdminPagination(totalItems, totalPages) {
  adminPaginationBar.innerHTML = "";
  if (totalItems === 0 || totalPages <= 1) {
    adminPaginationBar.classList.add("hidden");
    return;
  }
  adminPaginationBar.classList.remove("hidden");

  const prevBtn = document.createElement("button");
  prevBtn.type = "button";
  prevBtn.className = "page-btn";
  prevBtn.textContent = "←";
  prevBtn.setAttribute("aria-label", "Halaman sebelumnya");
  prevBtn.disabled = adminCurrentPage <= 1;
  prevBtn.addEventListener("click", () => {
    adminCurrentPage -= 1;
    renderAdminGames();
    adminGameSearch.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  const pagesWrap = document.createElement("div");
  pagesWrap.className = "pagination-pages";

  getAdminPageNumbers(adminCurrentPage, totalPages).forEach((p) => {
    if (p === "...") {
      const dots = document.createElement("span");
      dots.className = "page-dots";
      dots.textContent = "...";
      pagesWrap.appendChild(dots);
    } else {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `page-btn${p === adminCurrentPage ? " active" : ""}`;
      btn.textContent = p;
      btn.addEventListener("click", () => {
        adminCurrentPage = p;
        renderAdminGames();
        adminGameSearch.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      pagesWrap.appendChild(btn);
    }
  });

  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "page-btn";
  nextBtn.textContent = "→";
  nextBtn.setAttribute("aria-label", "Halaman berikutnya");
  nextBtn.disabled = adminCurrentPage >= totalPages;
  nextBtn.addEventListener("click", () => {
    adminCurrentPage += 1;
    renderAdminGames();
    adminGameSearch.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  adminPaginationBar.appendChild(prevBtn);
  adminPaginationBar.appendChild(pagesWrap);
  adminPaginationBar.appendChild(nextBtn);
}

function renderAdminGames() {
  const q = adminGameSearch.value.trim().toLowerCase();
  const allFiltered = allGames.filter(
    (g) => !q || g.name.toLowerCase().includes(q) || String(g.no).includes(q)
  );
  const totalPages = Math.max(1, Math.ceil(allFiltered.length / ADMIN_PAGE_SIZE));
  if (adminCurrentPage > totalPages) adminCurrentPage = totalPages;
  if (adminCurrentPage < 1) adminCurrentPage = 1;

  const startIdx = (adminCurrentPage - 1) * ADMIN_PAGE_SIZE;
  const filtered = allFiltered.slice(startIdx, startIdx + ADMIN_PAGE_SIZE);

  adminGameList.innerHTML = "";
  if (filtered.length === 0) {
    adminGameList.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">Tidak ada game ditemukan.</div>`;
    adminPaginationBar.classList.add("hidden");
    return;
  }

  const frag = document.createDocumentFragment();
  filtered.forEach((g) => {
    const card = document.createElement("div");
    card.className = "game-card admin-game-card";
    const thumbHtml = g.imageUrl
      ? `<img class="game-thumb" src="${escapeHtml(g.imageUrl)}" alt="${escapeHtml(g.name)}" loading="lazy" decoding="async" onerror="this.outerHTML='<span class=\\'game-thumb-placeholder\\'>PS4 GAME</span>'" />`
      : `<span class="game-thumb-placeholder">PS4 GAME</span>`;
    card.innerHTML = `
      <div class="game-thumb-wrap">
        ${thumbHtml}
      </div>
      <div class="game-card-top">
        <div class="game-title">${escapeHtml(g.name)}</div>
      </div>
      <div class="game-meta">
        <span class="badge">#${g.no || "-"}</span>
        <span class="size-pill">${escapeHtml(g.displaySize || formatSize(g.sizeGB))}</span>
      </div>
      <div class="admin-card-actions">
        <button type="button" class="btn btn-secondary btn-xs edit-btn">Edit</button>
        <button type="button" class="btn btn-ghost btn-xs text-danger del-btn">Hapus</button>
      </div>
    `;
    card.querySelector(".edit-btn").addEventListener("click", () => {
      adminGameId.value = g.id;
      adminGameName.value = g.name;
      if (g.sizeGB > 0 && g.sizeGB < 1) {
        adminGameUnit.value = "MB";
        adminGameSize.value = Math.round(g.sizeGB * 1024);
      } else {
        adminGameUnit.value = "GB";
        adminGameSize.value = g.sizeGB;
      }
      adminGameImageFile.value = "";
      adminGameImageUrl.value = g.imageUrl || "";
      updateAdminImagePreview(g.imageUrl || "", g.imageUrl ? "Gambar saat ini" : "");
      adminGameSubmitBtn.textContent = "Simpan Perubahan";
      adminGameCancelBtn.classList.remove("hidden");
      adminGameForm.scrollIntoView({ behavior: "smooth", block: "nearest" });
      adminGameName.focus();
    });
    card.querySelector(".del-btn").addEventListener("click", async () => {
      if (!confirm(`Hapus game "${g.name}"?`)) return;
      allGames = allGames.filter((x) => x.id !== g.id);
      renderAfterLocalChange();
      try {
        await enqueueWrite(() => apiWrite(`/api/games/${encodeURIComponent(g.id)}`, "DELETE"));
        showAdminMsg("success", `Game "${g.name}" berhasil dihapus.`);
      } catch (err) {
        showAdminMsg("error", err.message);
        await loadDashboardData();
      }
    });
    frag.appendChild(card);
  });
  adminGameList.appendChild(frag);

  renderAdminPagination(allFiltered.length, totalPages);
}

function renderAdminHarddisks() {
  adminHddList.innerHTML = "";
  if (allHarddisks.length === 0) {
    adminHddList.innerHTML = `<div class="empty-state">Belum ada data Harddisk External.</div>`;
    return;
  }

  allHarddisks.forEach((h) => {
    const row = document.createElement("div");
    row.className = "admin-row";
    row.innerHTML = `
      <div class="admin-row-info">
        <div class="admin-row-title">${escapeHtml(h.name)}</div>
        <div class="admin-row-sub">${h.capacityGB} GB ${h.note ? "• " + escapeHtml(h.note) : ""}</div>
      </div>
      <div class="admin-row-actions">
        <button type="button" class="btn btn-secondary btn-xs edit-btn">Edit</button>
        <button type="button" class="btn btn-ghost btn-xs text-danger del-btn">Hapus</button>
      </div>
    `;
    row.querySelector(".edit-btn").addEventListener("click", () => {
      adminHddId.value = h.id;
      adminHddName.value = h.name;
      adminHddCap.value = h.capacityGB;
      adminHddNote.value = h.note || "";
      adminHddSubmitBtn.textContent = "Simpan Perubahan";
      adminHddCancelBtn.classList.remove("hidden");
      adminHddName.focus();
    });
    row.querySelector(".del-btn").addEventListener("click", async () => {
      if (!confirm(`Hapus Harddisk External "${h.name}"?`)) return;
      allHarddisks = allHarddisks.filter((x) => x.id !== h.id);
      renderAfterLocalChange();
      try {
        await enqueueWrite(() => apiWrite(`/api/harddisks/${encodeURIComponent(h.id)}`, "DELETE"));
        showAdminMsg("success", `Harddisk External "${h.name}" dihapus.`);
      } catch (err) {
        showAdminMsg("error", err.message);
        await loadDashboardData();
      }
    });
    adminHddList.appendChild(row);
  });
}

function renderAdminOrders(orders) {
  adminOrderList.innerHTML = "";
  if (!orders || orders.length === 0) {
    adminOrderList.innerHTML = `<div class="empty-state">Belum ada riwayat order.</div>`;
    return;
  }
  orders.forEach((o) => {
    const row = document.createElement("div");
    row.className = "admin-row";
    const t = o.createdAt ? new Date(o.createdAt).toLocaleString("id-ID") : "-";
    row.innerHTML = `
      <div class="admin-row-info">
        <div class="admin-row-title"><code>${escapeHtml(o.orderId)}</code> — ${escapeHtml(o.senderName)} (${escapeHtml(o.senderPhone)})</div>
        <div class="admin-row-sub">${o.gameCount} game • ${o.totalSizeGB} GB • ${escapeHtml(o.harddisk)} • ${t}</div>
      </div>
    `;
    adminOrderList.appendChild(row);
  });
}

// Auth Handlers
adminSetupForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (setupPassword.value !== setupPasswordConfirm.value) {
    return showAuthMsg("error", "Konfirmasi password tidak cocok.");
  }
  const res = await fetch("/api/admin/setup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: setupPassword.value })
  });
  const data = await res.json();
  if (!res.ok) return showAuthMsg("error", data.error);
  setupPassword.value = "";
  setupPasswordConfirm.value = "";
  await checkAuth();
});

adminLoginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const res = await fetch("/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: loginPassword.value })
  });
  const data = await res.json();
  if (!res.ok) return showAuthMsg("error", data.error);
  loginPassword.value = "";
  authStatusMsg.classList.add("hidden");
  await checkAuth();
});

adminLogoutBtn.addEventListener("click", async () => {
  await fetch("/api/admin/logout", { method: "POST" });
  await checkAuth();
});

tabBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    tabBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const tab = btn.dataset.tab;
    tabGames.classList.toggle("hidden", tab !== "games");
    tabHarddisks.classList.toggle("hidden", tab !== "harddisks");
    tabOrders.classList.toggle("hidden", tab !== "orders");
    tabSecurity.classList.toggle("hidden", tab !== "security");
  });
});

// CRUD Handlers
adminGameSearch.addEventListener("input", () => {
  adminCurrentPage = 1;
  renderAdminGames();
});

function updateAdminImagePreview(url, statusText) {
  const clean = String(url || "").trim();
  if (clean) {
    adminGameImagePreview.src = clean;
    adminGameImagePreviewWrap.classList.remove("hidden");
    adminGameClearImgBtn.classList.remove("hidden");
    adminGameImageStatus.textContent = statusText || "Preview gambar game";
  } else {
    adminGameImagePreview.removeAttribute("src");
    adminGameImagePreviewWrap.classList.add("hidden");
    adminGameClearImgBtn.classList.add("hidden");
  }
}

adminGameImageUrl.addEventListener("input", () => {
  updateAdminImagePreview(adminGameImageUrl.value, "Preview dari URL/path");
});

adminGameClearImgBtn.addEventListener("click", () => {
  adminGameImageFile.value = "";
  adminGameImageUrl.value = "";
  updateAdminImagePreview("", "");
});

adminGameImageFile.addEventListener("change", async () => {
  const file = adminGameImageFile.files && adminGameImageFile.files[0];
  if (!file) return;
  if (file.size > 3.5 * 1024 * 1024) {
    showAdminMsg("error", "Ukuran file gambar maksimal 3.5 MB.");
    adminGameImageFile.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      adminGameImageStatus.textContent = "Mengunggah gambar...";
      adminGameImagePreview.src = reader.result;
      adminGameImagePreviewWrap.classList.remove("hidden");
      const res = await fetch("/api/upload-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, dataUrl: reader.result })
      });
      const data = await res.json();
      if (!res.ok) {
        showAdminMsg("error", data.error || "Gagal mengunggah gambar.");
        return;
      }
      adminGameImageUrl.value = data.imageUrl;
      updateAdminImagePreview(data.imageUrl, "Gambar terunggah siap disimpan");
    } catch (err) {
      showAdminMsg("error", "Gagal mengunggah gambar.");
    }
  };
  reader.readAsDataURL(file);
});

adminGameCancelBtn.addEventListener("click", () => {
  adminGameForm.reset();
  adminGameId.value = "";
  adminGameImageFile.value = "";
  adminGameImageUrl.value = "";
  updateAdminImagePreview("", "");
  adminGameSubmitBtn.textContent = "+ Tambah Game";
  adminGameCancelBtn.classList.add("hidden");
});

adminGameForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = adminGameId.value;
  const payload = {
    name: adminGameName.value.trim(),
    size: parseFloat(adminGameSize.value),
    unit: adminGameUnit.value,
    imageUrl: adminGameImageUrl.value.trim()
  };
  if (!payload.name || isNaN(payload.size) || payload.size < 0) {
    return showAdminMsg("error", "Nama game dan ukuran valid wajib diisi.");
  }
  const url = id ? `/api/games/${encodeURIComponent(id)}` : "/api/games";
  const method = id ? "PUT" : "POST";

  const sizeGB = sizeToGB(payload.size, payload.unit);
  const displaySize = `${payload.size} ${payload.unit}`;
  const tmpId = `tmp_${Date.now()}`;
  const targetId = id || tmpId;

  if (id) {
    allGames = allGames.map((g) => {
      if (g.id !== id) return g;
      const next = { ...g, name: payload.name, sizeGB, displaySize };
      if (payload.imageUrl) next.imageUrl = payload.imageUrl;
      else delete next.imageUrl;
      return next;
    });
  } else {
    const maxNo = allGames.reduce((m, g) => Math.max(m, g.no || 0), 0);
    const optimistic = { id: tmpId, no: maxNo + 1, name: payload.name, sizeGB, displaySize };
    if (payload.imageUrl) optimistic.imageUrl = payload.imageUrl;
    allGames = [optimistic, ...allGames];
  }
  adminGameCancelBtn.click();
  renderAfterLocalChange();

  try {
    const saved = await enqueueWrite(() => apiWrite(url, method, payload));
    allGames = allGames.map((g) => (g.id === targetId ? saved : g));
    renderAfterLocalChange();
    showAdminMsg("success", id ? "Nama & ukuran game berhasil diperbarui." : "Game baru ditambahkan.");
  } catch (err) {
    showAdminMsg("error", err.message);
    await loadDashboardData();
  }
});

adminHddCancelBtn.addEventListener("click", () => {
  adminHddForm.reset();
  adminHddId.value = "";
  adminHddSubmitBtn.textContent = "+ Tambah Harddisk External";
  adminHddCancelBtn.classList.add("hidden");
});

adminHddForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = adminHddId.value;
  const payload = {
    name: adminHddName.value.trim(),
    capacityGB: parseFloat(adminHddCap.value),
    note: adminHddNote.value.trim()
  };
  if (!payload.name || isNaN(payload.capacityGB) || payload.capacityGB <= 0) {
    return showAdminMsg("error", "Nama Harddisk External dan ukuran kapasitas (GB) wajib diisi.");
  }
  const url = id ? `/api/harddisks/${encodeURIComponent(id)}` : "/api/harddisks";
  const method = id ? "PUT" : "POST";

  const capacityGB = Number(payload.capacityGB.toFixed(2));
  const tmpId = `tmp_${Date.now()}`;
  const targetId = id || tmpId;

  if (id) {
    allHarddisks = allHarddisks.map((h) =>
      h.id === id ? { ...h, name: payload.name, capacityGB, note: payload.note } : h
    );
  } else {
    allHarddisks = [...allHarddisks, { id: tmpId, name: payload.name, capacityGB, note: payload.note }];
  }
  adminHddCancelBtn.click();
  renderAfterLocalChange();

  try {
    const saved = await enqueueWrite(() => apiWrite(url, method, payload));
    allHarddisks = allHarddisks.map((h) => (h.id === targetId ? saved : h));
    renderAfterLocalChange();
    showAdminMsg("success", id ? "Harddisk External berhasil diperbarui." : "Ukuran Harddisk External baru ditambahkan.");
  } catch (err) {
    showAdminMsg("error", err.message);
    await loadDashboardData();
  }
});

refreshOrdersBtn.addEventListener("click", loadDashboardData);

adminSmtpForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const res = await fetch("/api/admin/smtp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: smtpEmailInput.value.trim(),
      appPassword: smtpAppPasswordInput.value.trim()
    })
  });
  const data = await res.json();
  if (!res.ok) return showAdminMsg("error", data.error);
  smtpAppPasswordInput.value = "";
  await loadDashboardData();
  showAdminMsg("success", data.message);
});

adminChangePassForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const res = await fetch("/api/admin/change-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      currentPassword: currentAdminPass.value,
      newPassword: newAdminPass.value
    })
  });
  const data = await res.json();
  if (!res.ok) return showAdminMsg("error", data.error);
  adminChangePassForm.reset();
  showAdminMsg("success", data.message);
});

checkAuth();
