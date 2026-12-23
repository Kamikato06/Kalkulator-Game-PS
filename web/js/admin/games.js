import { countTo } from "../motion/count.js";
import { updateList } from "../motion/list.js";
import { gameSize, searchGames } from "../shared/catalog.js";
import { button, byId, element, escapeHtml, whileBusy } from "../shared/dom.js";
import { createThumbnail } from "../shared/game-thumbnail.js";
import { genreTags } from "../shared/genre-tags.js";
import { paginate, renderPagination } from "../shared/pagination.js";
import { deleteItem, games, onCatalogChange, saveItem } from "./catalog.js";
import { cover, initCoverField, setCover } from "./cover-field.js";
import { genres, initGenreField, setGenres } from "./genre-field.js";
import { showError, showSuccess } from "./message.js";

const PAGE_SIZE = 50;
const MB_PER_GB = 1024;

const form = byId("adminGameForm");
const idInput = byId("adminGameId");
const nameInput = byId("adminGameName");
const sizeInput = byId("adminGameSize");
const unitSelect = byId("adminGameUnit");
const submitButton = byId("adminGameSubmitBtn");
const cancelButton = byId("adminGameCancelBtn");
const searchInput = byId("adminGameSearch");

let currentPage = 1;

export function initGames() {
  initCoverField();
  initGenreField();
  form.addEventListener("submit", submit);
  cancelButton.addEventListener("click", resetForm);
  searchInput.addEventListener("input", () => {
    currentPage = 1;
    render();
  });
  onCatalogChange(render);
}

function render() {
  const view = paginate(searchGames(games(), searchInput.value), currentPage, PAGE_SIZE);
  currentPage = view.page;

  countTo(byId("dashGameCount"), games().length);
  updateList(byId("adminGameList"), view.items.length > 0 ? view.items.map(createCard) : [element("div", "empty-state", "Tidak ada game ditemukan.")]);
  renderPagination(byId("adminPaginationBar"), view, (page) => {
    currentPage = page;
    render();
    searchInput.scrollIntoView({ block: "start" });
  });
}

function createCard(game) {
  const card = element(
    "div",
    "game-card admin-game-card",
    `<div class="game-card-top">
      <div class="game-title">${escapeHtml(game.name)}</div>
    </div>
    ${genreTags(game)}
    <div class="game-meta">
      <span class="badge">#${game.no || "-"}</span>
      <span class="size-pill">${escapeHtml(gameSize(game))}</span>
    </div>`
  );
  const actions = element("div", "admin-card-actions");
  actions.append(
    button("btn btn-xs", "Edit", () => edit(game)),
    button("btn btn-xs btn-danger", "Hapus", () => remove(game))
  );
  card.dataset.key = game.id;
  card.dataset.tilt = "";
  card.prepend(createThumbnail(game));
  card.append(actions);
  return card;
}

function edit(game) {
  const isUnderOneGB = game.sizeGB > 0 && game.sizeGB < 1;

  idInput.value = game.id;
  nameInput.value = game.name;
  sizeInput.value = isUnderOneGB ? Math.round(game.sizeGB * MB_PER_GB) : game.sizeGB;
  unitSelect.value = isUnderOneGB ? "MB" : "GB";
  setCover(game.imageUrl ?? "");
  setGenres(game.genres ?? []);
  submitButton.textContent = "Simpan Perubahan";
  cancelButton.classList.remove("hidden");
  form.scrollIntoView({ block: "nearest" });
  nameInput.focus();
}

function resetForm() {
  form.reset();
  idInput.value = "";
  setCover("");
  setGenres([]);
  submitButton.textContent = "+ Tambah Game";
  cancelButton.classList.add("hidden");
}

async function submit(event) {
  event.preventDefault();
  const id = idInput.value;
  const payload = {
    name: nameInput.value.trim(),
    size: sizeInput.valueAsNumber,
    unit: unitSelect.value,
    imageUrl: cover(),
    genres: genres()
  };
  const draft = {
    no: games().find((game) => game.id === id)?.no ?? nextNumber(),
    name: payload.name,
    sizeGB: payload.unit === "MB" ? payload.size / MB_PER_GB : payload.size,
    displaySize: `${payload.size} ${payload.unit}`,
    imageUrl: payload.imageUrl,
    genres: payload.genres
  };

  try {
    await whileBusy(submitButton, () => saveItem("games", id, { draft, payload, position: "start" }));
    if (idInput.value === id) resetForm(); // Otherwise the admin is already editing another game.
    showSuccess(id ? "Data game berhasil diperbarui." : "Game baru ditambahkan.");
  } catch (error) {
    showError(error);
  }
}

async function remove(game) {
  if (!confirm(`Hapus game "${game.name}"?`)) return;

  try {
    await deleteItem("games", game.id);
    showSuccess(`Game "${game.name}" berhasil dihapus.`);
  } catch (error) {
    showError(error);
  }
}

const nextNumber = () => games().reduce((highest, { no }) => Math.max(highest, no), 0) + 1;
