import { burst } from "../motion/particles.js";
import { post } from "../shared/api.js";
import { byId, copyText, showStatus, whileBusy } from "../shared/dom.js";
import { checkFields } from "../shared/field-errors.js";
import { onSelectionChange, usage } from "../shared/selection.js";
import { rememberOrder } from "./order-history.js";
import { createOrder } from "./order.js";
import { remindOfFullStorage } from "./summary.js";

const SEND_TIMEOUT_MS = 20_000;
const MIN_PHONE_DIGITS = 8;
const SENT_MESSAGE =
  "List sudah terkirim. Silakan segera lakukan pemesanan, agar request segera dikerjakan";

const nameInput = byId("senderName");
const phoneInput = byId("senderPhone");
const emailInput = byId("senderEmail");
const submitButton = byId("sendDirectBtn");
const submitLabel = byId("sendDirectLabel");
const status = byId("statusMessage");
const receiptId = byId("orderReceiptId");

const checkCustomer = checkFields([
  [nameInput, ({ value }) => (value.trim() ? "" : "Isi nama Anda dulu.")],
  [
    phoneInput,
    ({ value }) =>
      value.replace(/\D/g, "").length >= MIN_PHONE_DIGITS
        ? ""
        : `Isi nomor yang aktif, minimal ${MIN_PHONE_DIGITS} angka. Contoh: 081234567890`
  ],
  [
    emailInput,
    ({ validity }) => (validity.valid ? "" : "Format email belum benar. Contoh: nama@gmail.com")
  ]
]);

export function initOrderForm() {
  byId("emailForm").addEventListener("submit", submit);
  byId("copyOrderIdBtn").addEventListener("click", (event) =>
    copyText(receiptId.textContent, event.currentTarget, "Tersalin!")
  );
  onSelectionChange(() => {
    if (usage().count === 0 || status.classList.contains("error")) status.classList.add("hidden");
  });
}

async function submit(event) {
  event.preventDefault();
  if (!checkGames() || !checkCustomer()) return;

  // The customer can already copy the order number while the order is being sent.
  const order = createOrder({
    name: nameInput.value.trim(),
    phone: phoneInput.value.trim(),
    email: emailInput.value.trim(),
    notes: byId("senderNotes").value.trim()
  });
  rememberOrder(order);
  showReceipt(order.orderId);

  submitLabel.textContent = "Mengirim...";
  showStatus(status, "info", `ID Order #${order.orderId} siap! Sedang mengirim detail ke sistem...`);

  const [type, message] = await whileBusy(submitButton, () => send(order));
  showStatus(status, type, message);
  submitLabel.textContent = "Kirim Order List";
  if (type === "success") burst(status, { count: 60, power: 260 });
}

function checkGames() {
  const { count, remainingGB } = usage();

  if (count === 0) {
    showStatus(status, "error", "Belum ada game dipilih. Pilih minimal satu game, lalu kirim lagi.");
    return false;
  }
  if (remainingGB < 0) {
    showStatus(
      status,
      "error",
      `Ukuran total game melebihi kapasitas Harddisk External sebesar ${(-remainingGB).toFixed(2)} GB. Kurangi game atau pilih kapasitas lebih besar terlebih dahulu.`
    );
    remindOfFullStorage();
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
  receipt.scrollIntoView({ block: "nearest" });
}
