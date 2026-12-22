const STORAGE_KEY_SELECTED = "kazugames_selected_ids_v2";
const STORAGE_KEY_USER_ORDERS = "kazugames_user_orders_v1";
const STORAGE_KEY_STEAM_IMGS = "kazugames_ps4_imgs_v3";
const STORAGE_KEY_GAMES_CACHE = "kazugames_games_cache_v1";
const STORAGE_KEY_HDDS_CACHE = "kazugames_hdds_cache_v1";
const PAGE_SIZE = 18;

let allGames = [];
let allHarddisks = [];
let filteredCache = null;
let filteredCacheKey = "";
let selectedHarddiskId = null;
let selectedIds = new Set(loadFromStorage(STORAGE_KEY_SELECTED, []));
let steamImgCache = loadFromStorage(STORAGE_KEY_STEAM_IMGS, {});
let currentPage = 1;
let currentMobileSlide = 0; // 0 = catalog, 1 = calculator

// DOM Elements
const catalogTotalCount = document.getElementById("catalogTotalCount");
const gameGrid = document.getElementById("gameGrid");
const searchInput = document.getElementById("searchInput");
const sortSelect = document.getElementById("sortSelect");
const paginationBar = document.getElementById("paginationBar");
const clearSelectedBtn = document.getElementById("clearSelectedBtn");

const harddiskPresets = document.getElementById("harddiskPresets");
const storageProgress = document.getElementById("storageProgress");
const usagePercent = document.getElementById("usagePercent");
const remainingSpace = document.getElementById("remainingSpace");
const storageWarning = document.getElementById("storageWarning");

const totalCountEl = document.getElementById("totalCount");
const totalSizeGBEl = document.getElementById("totalSizeGB");
const totalSizeTBEl = document.getElementById("totalSizeTB");
const remainingMemoryStatEl = document.getElementById("remainingMemoryStat");
const selectedListEl = document.getElementById("selectedList");

const emailForm = document.getElementById("emailForm");
const senderNameInput = document.getElementById("senderName");
const senderPhoneInput = document.getElementById("senderPhone");
const senderEmailInput = document.getElementById("senderEmail");
const senderNotesInput = document.getElementById("senderNotes");
const sendDirectBtn = document.getElementById("sendDirectBtn");
const statusMessage = document.getElementById("statusMessage");
const orderReceiptBox = document.getElementById("orderReceiptBox");
const orderReceiptId = document.getElementById("orderReceiptId");
const copyOrderIdBtn = document.getElementById("copyOrderIdBtn");
const userOrderCacheBox = document.getElementById("userOrderCacheBox");
const userOrderCacheList = document.getElementById("userOrderCacheList");
const clearOrderCacheBtn = document.getElementById("clearOrderCacheBtn");

// Mobile 2-Slide Elements
const slidesTrack = document.getElementById("slidesTrack");
const mobileTabBtns = document.querySelectorAll(".mobile-tab-btn");
const mobileTabCount = document.getElementById("mobileTabCount");
const mobileSlideFab = document.getElementById("mobileSlideFab");
const mobileFabText = document.getElementById("mobileFabText");

let currentOrderId = createOrderId();

function loadFromStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveToStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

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

function createOrderId() {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let rand = "";
  for (let i = 0; i < 4; i++) {
    rand += chars[Math.floor(Math.random() * chars.length)];
  }
  return `KZ-${yy}${mm}${dd}-${rand}`;
}

async function fetchJsonWithFallback(apiUrl, staticUrl) {
  try {
    const res = await fetch(apiUrl);
    if (res.ok) {
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("application/json")) {
        return await res.json();
      }
    }
  } catch {}
  const fallbackRes = await fetch(staticUrl);
  if (!fallbackRes.ok) throw new Error(`Gagal memuat ${staticUrl}`);
  return await fallbackRes.json();
}

function indexGames(games) {
  const list = Array.isArray(games) ? games : [];
  for (let i = 0; i < list.length; i++) {
    const g = list[i];
    g._search = `${g.name || ""} ${g.no || ""}`.toLowerCase();
  }
  allGames = list;
  filteredCache = null;
  filteredCacheKey = "";
  catalogTotalCount.textContent = allGames.length;
}

async function fetchData() {
  let renderedFromCache = false;
  const cachedGames = loadFromStorage(STORAGE_KEY_GAMES_CACHE, null);
  const cachedHdds = loadFromStorage(STORAGE_KEY_HDDS_CACHE, null);
  if (Array.isArray(cachedGames) && cachedGames.length > 0 && Array.isArray(cachedHdds) && cachedHdds.length > 0) {
    indexGames(cachedGames);
    allHarddisks = cachedHdds;
    renderHarddisks();
    renderCatalog();
    renderCalculator();
    renderedFromCache = true;
  }

  try {
    const [games, harddisks] = await Promise.all([
      fetchJsonWithFallback("/api/games?fresh=1", "/data/games.json"),
      fetchJsonWithFallback("/api/harddisks?fresh=1", "/data/harddisks.json")
    ]);
    const gamesRaw = JSON.stringify(games);
    const hddsRaw = JSON.stringify(harddisks);
    const prevGamesRaw = localStorage.getItem(STORAGE_KEY_GAMES_CACHE);
    const prevHddsRaw = localStorage.getItem(STORAGE_KEY_HDDS_CACHE);

    try {
      localStorage.setItem(STORAGE_KEY_GAMES_CACHE, gamesRaw);
      localStorage.setItem(STORAGE_KEY_HDDS_CACHE, hddsRaw);
    } catch {}

    if (!renderedFromCache || gamesRaw !== prevGamesRaw || hddsRaw !== prevHddsRaw) {
      indexGames(games);
      allHarddisks = harddisks;
      renderHarddisks();
      renderCatalog();
      renderCalculator();
    }
  } catch (err) {
    if (!renderedFromCache) {
      gameGrid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">Gagal memuat database game (${escapeHtml(err.message)}).</div>`;
    }
  }
}

function renderHarddisks() {
  harddiskPresets.innerHTML = "";
  if (allHarddisks.length > 0 && !allHarddisks.some((h) => h.id === selectedHarddiskId)) {
    selectedHarddiskId = allHarddisks[0].id;
  }

  allHarddisks.forEach((hdd) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `preset-btn${hdd.id === selectedHarddiskId ? " active" : ""}`;
    btn.textContent = `${hdd.name.replace(/^harddisk(\s+external)?\s+/i, "")} (${hdd.capacityGB} GB)`;
    btn.dataset.id = hdd.id;
    btn.addEventListener("click", () => {
      selectedHarddiskId = hdd.id;
      updatePresetActive(hdd.id);
      renderCalculator();
    });
    harddiskPresets.appendChild(btn);
  });
}

function getCurrentHarddisk() {
  return allHarddisks.find((h) => h.id === selectedHarddiskId) || allHarddisks[0] || { name: "Harddisk External 500 GB", capacityGB: 465 };
}

function updatePresetActive(hddId) {
  harddiskPresets.querySelectorAll(".preset-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.id === hddId);
  });
}

function getFilteredSortedGames() {
  const q = searchInput.value.trim().toLowerCase();
  const sort = sortSelect.value;
  const cacheKey = `${q}|${sort}`;
  if (sort !== "selected-first" && filteredCache && filteredCacheKey === cacheKey) {
    return filteredCache;
  }

  let list = q
    ? allGames.filter((g) => (g._search ? g._search.includes(q) : g.name.toLowerCase().includes(q) || String(g.no).includes(q)))
    : allGames;

  if (sort === "name-asc") {
    list = [...list].sort((a, b) => a.name.localeCompare(b.name));
  } else if (sort === "size-desc") {
    list = [...list].sort((a, b) => b.sizeGB - a.sizeGB);
  } else if (sort === "size-asc") {
    list = [...list].sort((a, b) => a.sizeGB - b.sizeGB);
  } else if (sort === "selected-first") {
    list = [...list].sort((a, b) => Number(selectedIds.has(b.id)) - Number(selectedIds.has(a.id)));
  } else {
    list = [...list].sort((a, b) => (a.no || 0) - (b.no || 0));
  }

  if (sort !== "selected-first") {
    filteredCache = list;
    filteredCacheKey = cacheKey;
  }
  return list;
}

function getPageNumbers(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = [1];
  if (current > 3) pages.push("...");
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let i = start; i <= end; i++) pages.push(i);
  if (current < total - 2) pages.push("...");
  pages.push(total);
  return pages;
}

function goToPage(page) {
  if (page === currentPage) return;
  const dir = page > currentPage ? "next" : "prev";
  currentPage = page;
  renderCatalog(dir);
  gameGrid.scrollTo({ top: 0, behavior: "smooth" });
  if (window.innerWidth <= 980) {
    document.querySelector(".catalog-panel")?.scrollIntoView({ behavior: "smooth" });
  }
}

function renderPagination(totalItems, totalPages) {
  paginationBar.innerHTML = "";
  if (totalItems === 0 || totalPages <= 1) {
    paginationBar.classList.add("hidden");
    return;
  }
  paginationBar.classList.remove("hidden");

  const prevBtn = document.createElement("button");
  prevBtn.type = "button";
  prevBtn.className = "page-btn";
  prevBtn.textContent = "←";
  prevBtn.disabled = currentPage <= 1;
  prevBtn.addEventListener("click", () => goToPage(currentPage - 1));

  const pagesWrap = document.createElement("div");
  pagesWrap.className = "pagination-pages";

  getPageNumbers(currentPage, totalPages).forEach((p) => {
    if (p === "...") {
      const dots = document.createElement("span");
      dots.className = "page-dots";
      dots.textContent = "...";
      pagesWrap.appendChild(dots);
    } else {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `page-btn${p === currentPage ? " active" : ""}`;
      btn.textContent = p;
      btn.addEventListener("click", () => goToPage(p));
      pagesWrap.appendChild(btn);
    }
  });

  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "page-btn";
  nextBtn.textContent = "→";
  nextBtn.disabled = currentPage >= totalPages;
  nextBtn.addEventListener("click", () => goToPage(currentPage + 1));

  paginationBar.appendChild(prevBtn);
  paginationBar.appendChild(pagesWrap);
  paginationBar.appendChild(nextBtn);
}

function loadSteamImageForCard(game, thumbWrap) {
  const directOrCached = game.imageUrl || steamImgCache[game.name];
  if (directOrCached) {
    const img = document.createElement("img");
    img.className = "game-thumb";
    img.alt = game.name;
    img.loading = "lazy";
    img.decoding = "async";
    img.src = directOrCached;
    img.onerror = () => {
      thumbWrap.innerHTML = `<span class="game-thumb-placeholder">PS4 GAME</span>`;
    };
    thumbWrap.innerHTML = "";
    thumbWrap.appendChild(img);
    return;
  }
  if (steamImgCache[game.name] === null) return;

  fetch(`/api/steam-image?name=${encodeURIComponent(game.name)}`)
    .then((r) => (r.ok ? r.json() : { imageUrl: null }))
    .then((d) => {
      const url = d && d.imageUrl ? d.imageUrl : null;
      steamImgCache[game.name] = url;
      saveToStorage(STORAGE_KEY_STEAM_IMGS, steamImgCache);
      if (url && thumbWrap.isConnected) {
        const img = document.createElement("img");
        img.className = "game-thumb";
        img.alt = game.name;
        img.loading = "lazy";
        img.src = url;
        img.onerror = () => {
          thumbWrap.innerHTML = `<span class="game-thumb-placeholder">PS4 GAME</span>`;
        };
        thumbWrap.innerHTML = "";
        thumbWrap.appendChild(img);
      }
    })
    .catch(() => {});
}

function renderCatalog(animDir = null) {
  const filtered = getFilteredSortedGames();
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (currentPage > totalPages) currentPage = totalPages;
  if (currentPage < 1) currentPage = 1;

  const startIdx = (currentPage - 1) * PAGE_SIZE;
  const slice = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  gameGrid.classList.remove("page-anim-next", "page-anim-prev");
  gameGrid.innerHTML = "";

  if (slice.length === 0) {
    gameGrid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">Tidak ada game yang cocok.</div>`;
    paginationBar.classList.add("hidden");
    return;
  }

  const frag = document.createDocumentFragment();
  slice.forEach((game, idx) => {
    const isSelected = selectedIds.has(game.id);
    const card = document.createElement("div");
    card.className = `game-card${isSelected ? " selected" : ""}${animDir ? " card-enter" : ""}`;
    if (animDir) {
      card.style.setProperty("--enter-delay", `${Math.min(idx, 8) * 35}ms`);
      card.addEventListener("animationend", function onPageAnimEnd(e) {
        if (e.target !== card) return;
        card.classList.remove("card-enter");
        card.classList.add("reveal-done");
        card.removeEventListener("animationend", onPageAnimEnd);
      });
    } else if (!hasInitialCatalogRevealed) {
      card.setAttribute("data-reveal", idx % 2 === 0 ? "left" : "right");
      card.style.setProperty("--reveal-delay", `${Math.min(idx, 8) * 45}ms`);
    } else {
      card.setAttribute("data-reveal", idx % 2 === 0 ? "left" : "right");
      card.classList.add("is-revealed", "reveal-done");
      card.setAttribute("data-reveal-bound", "1");
      card.style.setProperty("--reveal-delay", `${Math.min(idx, 8) * 45}ms`);
    }
    card.dataset.gameId = game.id;
    card.tabIndex = 0;
    card.setAttribute("role", "checkbox");
    card.setAttribute("aria-checked", String(isSelected));
    card.innerHTML = `
      <div class="game-thumb-wrap">
        <span class="game-thumb-placeholder">PS4 GAME</span>
      </div>
      <div class="game-card-top">
        <div class="game-title">${escapeHtml(game.name)}</div>
        <div class="game-check">${isSelected ? "✓" : ""}</div>
      </div>
      <div class="game-meta">
        <span class="badge">#${game.no || "-"}</span>
        <span class="size-pill">${escapeHtml(game.displaySize || formatSize(game.sizeGB))}</span>
      </div>
    `;
    loadSteamImageForCard(game, card.querySelector(".game-thumb-wrap"));
    card.addEventListener("click", () => toggleGame(game.id));
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggleGame(game.id);
      }
    });
    frag.appendChild(card);
  });

  gameGrid.appendChild(frag);
  if (animDir) {
    void gameGrid.offsetWidth;
    gameGrid.classList.add(animDir === "next" ? "page-anim-next" : "page-anim-prev");
  } else if (!hasInitialCatalogRevealed) {
    hasInitialCatalogRevealed = true;
    requestAnimationFrame(() => kazuRevealElements(gameGrid));
  }
  renderPagination(filtered.length, totalPages);
}

function toggleGame(id) {
  const nowSelected = !selectedIds.has(id);
  if (nowSelected) {
    selectedIds.add(id);
  } else {
    selectedIds.delete(id);
  }
  saveToStorage(STORAGE_KEY_SELECTED, [...selectedIds]);

  if (sortSelect.value === "selected-first") {
    renderCatalog();
  } else {
    const cards = gameGrid.querySelectorAll(".game-card");
    for (let i = 0; i < cards.length; i++) {
      if (cards[i].dataset.gameId === id) {
        const card = cards[i];
        card.classList.add("reveal-done");
        card.classList.add("is-pressing");
        clearTimeout(card._pressTimer);
        card._pressTimer = setTimeout(() => card.classList.remove("is-pressing"), 115);
        card.classList.toggle("selected", nowSelected);
        card.setAttribute("aria-checked", String(nowSelected));
        const checkEl = card.querySelector(".game-check");
        if (checkEl) checkEl.textContent = nowSelected ? "✓" : "";
        break;
      }
    }
  }
  renderCalculator();
}

function getSelectedGames() {
  return allGames.filter((g) => selectedIds.has(g.id));
}

function updateMobileFabLabel(count, totalGB) {
  mobileTabCount.textContent = count;
  if (currentMobileSlide === 0) {
    mobileFabText.textContent = `Kalkulator (${count} Game • ${totalGB.toFixed(1)} GB) →`;
  } else {
    mobileFabText.textContent = `← Kembali ke Daftar Game`;
  }
}

function setMobileSlide(slideIndex) {
  currentMobileSlide = slideIndex === 1 ? 1 : 0;
  slidesTrack.classList.toggle("slide-calc", currentMobileSlide === 1);
  mobileTabBtns.forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.slide) === currentMobileSlide);
  });
  const selected = getSelectedGames();
  const totalGB = selected.reduce((sum, g) => sum + (g.sizeGB || 0), 0);
  updateMobileFabLabel(selected.length, totalGB);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderCalculator() {
  const selected = getSelectedGames();
  const totalGB = selected.reduce((sum, g) => sum + (g.sizeGB || 0), 0);
  const totalTB = totalGB / 1024;
  const capacityGB = Math.max(1, Number(getCurrentHarddisk().capacityGB) || 465);

  totalCountEl.textContent = selected.length;
  totalSizeGBEl.textContent = `${totalGB.toFixed(2)} GB`;
  if (totalSizeTBEl) totalSizeTBEl.textContent = `${totalTB.toFixed(2)} TB`;
  updateMobileFabLabel(selected.length, totalGB);

  const rawPercent = (totalGB / capacityGB) * 100;
  storageProgress.style.width = `${Math.min(100, rawPercent).toFixed(1)}%`;
  storageProgress.classList.remove("warning", "danger");
  if (rawPercent > 100) storageProgress.classList.add("danger");
  else if (rawPercent >= 85) storageProgress.classList.add("warning");

  usagePercent.textContent = `${rawPercent.toFixed(1)}% terpakai`;
  const diff = capacityGB - totalGB;
  if (diff >= 0) {
    remainingSpace.textContent = `Sisa: ${diff.toFixed(2)} GB`;
    if (remainingMemoryStatEl) {
      remainingMemoryStatEl.textContent = `${diff.toFixed(2)} GB`;
      remainingMemoryStatEl.style.color = "";
    }
    storageWarning.classList.add("hidden");
  } else {
    remainingSpace.textContent = `Kurang: ${Math.abs(diff).toFixed(2)} GB`;
    if (remainingMemoryStatEl) {
      remainingMemoryStatEl.textContent = `-${Math.abs(diff).toFixed(2)} GB`;
      remainingMemoryStatEl.style.color = "#dc2626";
    }
    storageWarning.classList.remove("hidden");
  }

  selectedListEl.innerHTML = "";
  if (selected.length === 0) {
    selectedListEl.innerHTML = `<li class="empty-state">Belum ada game dipilih. Klik game untuk menambahkan.</li>`;
  } else {
    selected.forEach((game, idx) => {
      const li = document.createElement("li");
      li.className = "selected-item";
      li.innerHTML = `
        <div class="selected-item-info">
          <span class="muted">${idx + 1}.</span>
          <span class="selected-item-name" title="${escapeHtml(game.name)}">${escapeHtml(game.name)}</span>
        </div>
        <div class="selected-item-right">
          <span class="selected-item-size">${escapeHtml(game.displaySize || formatSize(game.sizeGB))}</span>
          <button type="button" class="remove-btn" title="Hapus">&times;</button>
        </div>
      `;
      li.querySelector(".remove-btn").addEventListener("click", () => toggleGame(game.id));
      selectedListEl.appendChild(li);
    });
  }

  const hasSelection = selected.length > 0;
  sendDirectBtn.disabled = !hasSelection;
}

function validateOrderFields() {
  const name = senderNameInput.value.trim();
  const phone = senderPhoneInput.value.trim();
  if (!name) {
    showStatus("error", "Nama Pemesan wajib diisi!");
    senderNameInput.focus();
    return false;
  }
  if (!phone || phone.length < 8) {
    showStatus("error", "Nomor Telepon / WhatsApp wajib diisi dengan benar!");
    senderPhoneInput.focus();
    return false;
  }
  return true;
}

function showOrderReceipt(orderId) {
  orderReceiptId.textContent = orderId;
  orderReceiptBox.classList.remove("hidden");
  const shopLinks = document.getElementById("orderShopLinks");
  if (shopLinks) shopLinks.classList.remove("hidden");
  orderReceiptBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function saveUserOrderCache(summary) {
  const list = loadFromStorage(STORAGE_KEY_USER_ORDERS, []);
  const entry = {
    orderId: summary.orderId,
    senderName: summary.senderName,
    gameCount: summary.selected.length,
    totalGB: Number(summary.totalGB.toFixed(2)),
    hddLabel: summary.hddLabel,
    createdAt: new Date().toISOString()
  };
  const next = [entry, ...list.filter((o) => o.orderId !== entry.orderId)].slice(0, 10);
  saveToStorage(STORAGE_KEY_USER_ORDERS, next);
  renderUserOrderCache();
}

function renderUserOrderCache() {
  const list = loadFromStorage(STORAGE_KEY_USER_ORDERS, []);
  if (!userOrderCacheBox || !userOrderCacheList) return;
  if (list.length === 0) {
    userOrderCacheBox.classList.add("hidden");
    userOrderCacheList.innerHTML = "";
    return;
  }
  userOrderCacheBox.classList.remove("hidden");
  userOrderCacheList.innerHTML = "";
  list.forEach((o) => {
    const li = document.createElement("li");
    li.className = "order-cache-item";
    const t = o.createdAt ? new Date(o.createdAt).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" }) : "";
    li.innerHTML = `
      <div>
        <code>${escapeHtml(o.orderId)}</code>
        <span class="muted">• ${o.gameCount} game (${o.totalGB} GB) • ${t}</span>
      </div>
      <button type="button" class="btn btn-secondary btn-xs">Salin</button>
    `;
    const copyBtn = li.querySelector("button");
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(o.orderId);
        copyBtn.textContent = "OK";
        setTimeout(() => (copyBtn.textContent = "Salin"), 1200);
      } catch {}
    });
    userOrderCacheList.appendChild(li);
  });
}

function buildEmailSummary(orderId = currentOrderId) {
  const selected = getSelectedGames();
  const totalGB = selected.reduce((sum, g) => sum + (g.sizeGB || 0), 0);
  const totalTB = totalGB / 1024;
  const selectedHdd = getCurrentHarddisk();
  const capacityGB = Math.max(1, Number(selectedHdd.capacityGB) || 465);
  const hddLabel = `${selectedHdd.name} (${capacityGB} GB)`;

  const senderName = senderNameInput.value.trim();
  const senderPhone = senderPhoneInput.value.trim();
  const senderEmail = senderEmailInput.value.trim() || "-";
  const notes = senderNotesInput.value.trim() || "-";

  const lines = selected.map(
    (g, i) => `${i + 1}. ${g.name} — ${g.displaySize || formatSize(g.sizeGB)}`
  );

  const body = [
    "=== ORDER LIST GAME & KALKULASI UKURAN (KazuGames) ===",
    `ID Order       : ${orderId}`,
    `Nama Pemesan   : ${senderName}`,
    `No. Telepon/WA : ${senderPhone}`,
    `Email Pengirim : ${senderEmail}`,
    `Harddisk External : ${hddLabel}`,
    `Jumlah Game    : ${selected.length} game`,
    `Total Ukuran   : ${totalGB.toFixed(2)} GB (${totalTB.toFixed(2)} TB)`,
    "",
    "Daftar Game:",
    ...lines,
    "",
    `Catatan: ${notes}`
  ].join("\n");

  const subject = `[KazuGames] Order #${orderId} - ${senderName} (${selected.length} Game / ${totalGB.toFixed(2)} GB)`;
  return { orderId, subject, body, selected, totalGB, totalTB, hddLabel, senderName, senderPhone, senderEmail, notes };
}

function showStatus(type, message) {
  statusMessage.className = `status-message ${type}`;
  statusMessage.textContent = message;
  statusMessage.classList.remove("hidden");
}

async function logOrderToServer(summary, method) {
  try {
    await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: summary.orderId,
        senderName: summary.senderName,
        senderPhone: summary.senderPhone,
        harddisk: summary.hddLabel,
        gameCount: summary.selected.length,
        totalSizeGB: Number(summary.totalGB.toFixed(2)),
        method
      })
    });
  } catch {}
}

// Event Listeners
let searchDebounceTimer = null;
searchInput.addEventListener("input", () => {
  clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(() => {
    currentPage = 1;
    renderCatalog();
  }, 60);
});

sortSelect.addEventListener("change", () => {
  currentPage = 1;
  renderCatalog();
});

// Mobile slide controls
mobileTabBtns.forEach((btn) => {
  btn.addEventListener("click", () => setMobileSlide(Number(btn.dataset.slide)));
});

mobileSlideFab.addEventListener("click", () => {
  setMobileSlide(currentMobileSlide === 0 ? 1 : 0);
});

const jumpCalcBtn = document.getElementById("jumpCalcBtn");
if (jumpCalcBtn) {
  jumpCalcBtn.addEventListener("click", () => {
    if (window.innerWidth <= 980) {
      setMobileSlide(1);
    } else {
      document.querySelector(".calculator-panel")?.scrollIntoView({ behavior: "smooth" });
    }
  });
}

clearSelectedBtn.addEventListener("click", () => {
  selectedIds.clear();
  saveToStorage(STORAGE_KEY_SELECTED, []);
  renderCatalog();
  renderCalculator();
  statusMessage.classList.add("hidden");
});

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function triggerStorageWarningReminder() {
  if (!storageWarning) return;
  storageWarning.classList.remove("hidden");

  const runShake = () => {
    storageWarning.classList.remove("is-shaking");
    void storageWarning.offsetWidth;
    storageWarning.classList.add("is-shaking");
    clearTimeout(storageWarning._shakeTimer);
    storageWarning._shakeTimer = setTimeout(() => {
      storageWarning.classList.remove("is-shaking");
    }, 700);
  };

  const targetEl = storageWarning.closest(".storage-card") || storageWarning;
  const rect = targetEl.getBoundingClientRect();
  const isMobile = window.innerWidth <= 980;
  const isOutOfView = rect.top < 72 || rect.bottom > window.innerHeight - 20;

  if (isMobile) {
    if (currentMobileSlide !== 1) setMobileSlide(1);
    targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(runShake, 340);
  } else if (isOutOfView) {
    targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(runShake, 260);
  } else {
    runShake();
  }
}

emailForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const selectedNow = getSelectedGames();
  if (selectedNow.length === 0) {
    showStatus("error", "Pilih minimal 1 game terlebih dahulu.");
    return;
  }
  const totalNowGB = selectedNow.reduce((sum, g) => sum + (g.sizeGB || 0), 0);
  const capNowGB = Math.max(1, Number(getCurrentHarddisk().capacityGB) || 465);
  if (totalNowGB > capNowGB) {
    const overGB = (totalNowGB - capNowGB).toFixed(2);
    showStatus(
      "error",
      `Ukuran total game melebihi kapasitas Harddisk External sebesar ${overGB} GB. Kurangi game atau pilih kapasitas lebih besar terlebih dahulu.`
    );
    triggerStorageWarningReminder();
    return;
  }
  if (!validateOrderFields()) return;
  const summary = buildEmailSummary(currentOrderId);
  if (summary.selected.length === 0) return;

  // Langsung tampilkan & simpan ID Order ke cache agar user bisa langsung menyalin
  const orderId = summary.orderId;
  saveUserOrderCache(summary);
  showOrderReceipt(orderId);
  currentOrderId = createOrderId();

  sendDirectBtn.disabled = true;
  sendDirectBtn.textContent = "⏳ Mengirim...";
  showStatus("info", `ID Order #${orderId} siap! Sedang mengirim detail ke sistem...`);

  try {
    const gameList = summary.selected
      .map((g, i) => `${i + 1}. ${g.name} [${g.displaySize || formatSize(g.sizeGB)}]`)
      .join("\n");
    const serverRes = await fetchWithTimeout(
      "/api/send-order",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          senderName: summary.senderName,
          senderPhone: summary.senderPhone,
          senderEmail: summary.senderEmail === "-" ? "" : summary.senderEmail,
          harddisk: summary.hddLabel,
          gameCount: summary.selected.length,
          totalSizeGB: Number(summary.totalGB.toFixed(2)),
          subject: summary.subject,
          body: summary.body,
          gameList,
          notes: summary.notes
        })
      },
      20000
    );
    const serverData = await serverRes.json().catch(() => ({}));

    if (!serverRes.ok && serverData.error) {
      throw new Error(serverData.error);
    }
    if (serverRes.ok && serverData.sent) {
      showStatus("success", "List sudah terkirim.Silahkan segera lakukan pemesanan, agar request segera dikerjakan");
      return;
    }
    if (serverRes.ok && serverData.saved) {
      showStatus(
        "error",
        `ID Order #${orderId} sudah tersimpan, namun pengiriman email sedang terkendala. Silakan tunjukkan ID Order Anda ke seller.`
      );
      return;
    }
    throw new Error(serverData.note || "Gagal mengirim order ke server.");
  } catch (err) {
    const msg = String(err.message || "");
    if (err.name === "AbortError") {
      logOrderToServer(summary, "saved-only");
      showStatus("success", "List sudah terkirim.Silahkan segera lakukan pemesanan, agar request segera dikerjakan");
    } else {
      logOrderToServer(summary, "saved-only");
      showStatus(
        "error",
        `ID Order #${orderId} sudah tersimpan, namun pengiriman email gagal (${msg}).`
      );
    }
  } finally {
    sendDirectBtn.disabled = getSelectedGames().length === 0;
    sendDirectBtn.textContent = "✉️ Kirim Order List";
  }
});

if (clearOrderCacheBtn) {
  clearOrderCacheBtn.addEventListener("click", () => {
    saveToStorage(STORAGE_KEY_USER_ORDERS, []);
    renderUserOrderCache();
  });
}

copyOrderIdBtn.addEventListener("click", async () => {
  const idText = orderReceiptId.textContent.trim();
  if (!idText) return;
  try {
    await navigator.clipboard.writeText(idText);
    copyOrderIdBtn.textContent = "Tersalin!";
    setTimeout(() => (copyOrderIdBtn.textContent = "Salin ID"), 1500);
  } catch {}
});

let hasInitialCatalogRevealed = false;

function kazuRevealElements(root) {
  if (typeof window.__kazuInitReveal === "function") {
    window.__kazuInitReveal(root || document);
    return;
  }
  const scope = root || document;
  const targets = scope.querySelectorAll("[data-reveal]:not(.is-revealed):not([data-reveal-bound])");
  if (!targets.length) return;

  const markRevealed = (el) => {
    if (el.classList.contains("is-revealed")) return;
    el.classList.add("is-revealed");
    const onEnd = (e) => {
      if (e.target !== el) return;
      el.classList.add("reveal-done");
      el.removeEventListener("animationend", onEnd);
    };
    el.addEventListener("animationend", onEnd);
  };

  if (!("IntersectionObserver" in window)) {
    targets.forEach((el) => {
      el.setAttribute("data-reveal-bound", "1");
      markRevealed(el);
    });
    return;
  }

  if (!window.__kazuRevealObs) {
    window.__kazuRevealObs = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          markRevealed(entry.target);
          obs.unobserve(entry.target);
        });
      },
      { threshold: 0.01, rootMargin: "0px 0px -10px 0px" }
    );
  }

  targets.forEach((el) => {
    el.setAttribute("data-reveal-bound", "1");
    window.__kazuRevealObs.observe(el);
  });
}

kazuRevealElements(document);
renderUserOrderCache();
fetchData();
