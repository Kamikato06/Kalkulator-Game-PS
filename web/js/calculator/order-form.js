import { post } from "../shared/api.js";
import { byId, copyText, showStatus } from "../shared/dom.js";
import { rememberOrder } from "./order-history.js";
import { createOrder } from "./order.js";
import { onCatalogChange, onSelectionChange, usage } from "./state.js";
import { remindOfFullStorage } from "./summary.js";

const SEND_TIMEOUT_MS = 20_000;
const MIN_PHONE_LENGTH = 8;
const SENT_MESSAGE =
  "List sudah terkirim.Silahkan segera lakukan pemesanan, agar request segera dikerjakan";

const nameInput = byId("senderName");
const phoneInput = byId("senderPhone");
const submitButton = byId("sendDirectBtn");
const status = byId("statusMessage");
const receiptId = byId("orderReceiptId");

export function initOrderForm() {
  byId("emailForm").addEventListener("submit", submit);
  byId("copyOrderIdBtn").addEventListener("click", (event) =>
    copyText(receiptId.textContent, event.currentTarget, "Tersalin!")
  );
  onCatalogChange(updateSubmitButton);
  onSelectionChange(() => {
    updateSubmitButton();
    if (usage().count === 0) status.classList.add("hidden");
  });
}

async function submit(event) {
  event.preventDefault();
  const customer = {
    name: nameInput.value.trim(),
    phone: phoneInput.value.trim(),
    email: byId("senderEmail").value.trim(),
    notes: byId("senderNotes").value.trim()
  };
  if (!validate(customer)) return;

  // The customer can already copy the order number while the order is being sent.
  const order = createOrder(customer);
  rememberOrder(order);
  showReceipt(order.orderId);

  submitButton.disabled = true;
  submitButton.textContent = "⏳ Mengirim...";
  showStatus(status, "info", `ID Order #${order.orderId} siap! Sedang mengirim detail ke sistem...`);

  const [type, message] = await send(order);
  showStatus(status, type, message);
  submitButton.textContent = "✉️ Kirim Order List";
  updateSubmitButton();
}

function validate({ name, phone }) {
  const { remainingGB } = usage();

  if (remainingGB < 0) {
    showStatus(
      status,
      "error",
      `Ukuran total game melebihi kapasitas Harddisk External sebesar ${(-remainingGB).toFixed(2)} GB. Kurangi game atau pilih kapasitas lebih besar terlebih dahulu.`
    );
    remindOfFullStorage();
    return false;
  }
  if (!name) {
    showStatus(status, "error", "Nama Pemesan wajib diisi!");
    nameInput.focus();
    return false;
  }
  if (phone.length < MIN_PHONE_LENGTH) {
    showStatus(status, "error", "Nomor Telepon / WhatsApp wajib diisi dengan benar!");
    phoneInput.focus();
    return false;
  }
  return true;
}

/** Sends the order, and returns the type and text of the message for the customer. */
async function send(order) {
  const { orderId } = order;

  try {
    const result = await post("/api/send-order", order, {
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS)
    });
    if (result.sent) return ["success", SENT_MESSAGE];
    if (!result.saved) throw new Error(result.note);
    return [
      "error",
      `ID Order #${orderId} sudah tersimpan, namun pengiriman email sedang terkendala. Silakan tunjukkan ID Order Anda ke seller.`
    ];
  } catch (error) {
    // Records the order anyway, so the seller can find it by its number.
    post("/api/orders", { ...order, method: "saved-only" }).catch(() => {});
    if (error.name === "TimeoutError") return ["success", SENT_MESSAGE];
    return ["error", `ID Order #${orderId} sudah tersimpan, namun pengiriman email gagal (${error.message}).`];
  }
}

function showReceipt(orderId) {
  const receipt = byId("orderReceiptBox");
  receiptId.textContent = orderId;
  receipt.classList.remove("hidden");
  byId("orderShopLinks").classList.remove("hidden");
  receipt.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function updateSubmitButton() {
  submitButton.disabled = usage().count === 0;
}
