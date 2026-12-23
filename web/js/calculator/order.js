import { gameSize } from "../shared/catalog.js";
import { chosenHarddisk, selectedGames, usage } from "../shared/selection.js";

const ID_CHARACTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Turns the chosen games and the customer's details into the order that the API receives. */
export function createOrder({ name, phone, email, notes }) {
  const { count, totalGB, capacityGB } = usage();
  const games = selectedGames();
  const orderId = createOrderId();
  const harddisk = `${chosenHarddisk().name} (${capacityGB} GB)`;
  const size = `${totalGB.toFixed(2)} GB`;

  const body = [
    "=== ORDER LIST GAME & KALKULASI UKURAN (KazuGames) ===",
    `ID Order       : ${orderId}`,
    `Nama Pemesan   : ${name}`,
    `No. Telepon/WA : ${phone}`,
    `Email Pengirim : ${email || "-"}`,
    `Harddisk External : ${harddisk}`,
    `Jumlah Game    : ${count} game`,
    `Total Ukuran   : ${size} (${(totalGB / 1024).toFixed(2)} TB)`,
    "",
    "Daftar Game:",
    ...games.map((game, index) => `${index + 1}. ${game.name} — ${gameSize(game)}`),
    "",
    `Catatan: ${notes || "-"}`
  ].join("\n");

  return {
    orderId,
    senderName: name,
    senderPhone: phone,
    senderEmail: email,
    harddisk,
    gameCount: count,
    totalSizeGB: Number(totalGB.toFixed(2)),
    subject: `[KazuGames] Order #${orderId} - ${name} (${count} Game / ${size})`,
    body,
    gameList: games.map((game, index) => `${index + 1}. ${game.name} [${gameSize(game)}]`).join("\n"),
    notes: notes || "-"
  };
}

/** An order number such as `KZ-261223-7H2K`. */
function createOrderId() {
  const now = new Date();
  const date = [now.getFullYear() % 100, now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("");
  const suffix = Array.from(
    crypto.getRandomValues(new Uint8Array(4)),
    (byte) => ID_CHARACTERS[byte % ID_CHARACTERS.length]
  ).join("");

  return `KZ-${date}-${suffix}`;
}
