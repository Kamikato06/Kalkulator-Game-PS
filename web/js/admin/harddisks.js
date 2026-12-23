import { countTo } from "../motion/count.js";
import { updateList } from "../motion/list.js";
import { button, byId, element, escapeHtml, whileBusy } from "../shared/dom.js";
import { deleteItem, harddisks, onCatalogChange, saveItem } from "./catalog.js";
import { showError, showSuccess } from "./message.js";

const form = byId("adminHddForm");
const idInput = byId("adminHddId");
const nameInput = byId("adminHddName");
const capacityInput = byId("adminHddCap");
const noteInput = byId("adminHddNote");
const submitButton = byId("adminHddSubmitBtn");
const cancelButton = byId("adminHddCancelBtn");

export function initHarddisks() {
  form.addEventListener("submit", submit);
  cancelButton.addEventListener("click", resetForm);
  onCatalogChange(render);
}

function render() {
  const rows = harddisks().map(createRow);

  countTo(byId("dashHddCount"), rows.length);
  updateList(
    byId("adminHddList"),
    rows.length > 0 ? rows : [element("div", "empty-state", "Belum ada data Harddisk External.")]
  );
}

function createRow(harddisk) {
  const note = harddisk.note ? ` • ${escapeHtml(harddisk.note)}` : "";
  const row = element(
    "div",
    "admin-row",
    `<div class="admin-row-info">
      <div class="admin-row-title">${escapeHtml(harddisk.name)}</div>
      <div class="admin-row-sub">${harddisk.capacityGB} GB${note}</div>
    </div>`
  );
  const actions = element("div", "admin-row-actions");
  actions.append(
    button("btn btn-xs", "Edit", () => edit(harddisk)),
    button("btn btn-xs btn-danger", "Hapus", () => remove(harddisk))
  );
  row.dataset.key = harddisk.id;
  row.append(actions);
  return row;
}

function edit(harddisk) {
  idInput.value = harddisk.id;
  nameInput.value = harddisk.name;
  capacityInput.value = harddisk.capacityGB;
  noteInput.value = harddisk.note;
  submitButton.textContent = "Simpan Perubahan";
  cancelButton.classList.remove("hidden");
  nameInput.focus();
}

function resetForm() {
  form.reset();
  idInput.value = "";
  submitButton.textContent = "+ Tambah Harddisk External";
  cancelButton.classList.add("hidden");
}

async function submit(event) {
  event.preventDefault();
  const id = idInput.value;
  const payload = {
    name: nameInput.value.trim(),
    capacityGB: capacityInput.valueAsNumber,
    note: noteInput.value.trim()
  };

  try {
    await whileBusy(submitButton, () =>
      saveItem("harddisks", id, { draft: payload, payload, position: "end" })
    );
    if (idInput.value === id) resetForm(); // Otherwise the admin is already editing another harddisk.
    showSuccess(id ? "Harddisk External berhasil diperbarui." : "Ukuran Harddisk External baru ditambahkan.");
  } catch (error) {
    showError(error);
  }
}

async function remove(harddisk) {
  if (!confirm(`Hapus Harddisk External "${harddisk.name}"?`)) return;

  try {
    await deleteItem("harddisks", harddisk.id);
    showSuccess(`Harddisk External "${harddisk.name}" dihapus.`);
  } catch (error) {
    showError(error);
  }
}
