import { updateList } from "../motion/list.js";
import { button, byId, copyText, element, escapeHtml } from "../shared/dom.js";
import { load, save } from "../shared/storage.js";
import { offerUndo } from "../shared/undo-toast.js";

const KEY = "kazugames_user_orders_v1";
const MAX_ORDERS = 10;

export function initOrderHistory() {
  byId("clearOrderCacheBtn").addEventListener("click", () => {
    const deleted = load(KEY, []);
    keep([]);
    offerUndo("Riwayat ID pesanan dihapus.", () => keep([...load(KEY, []), ...deleted]));
  });
  render();
}

export function rememberOrder({ orderId, gameCount, totalSizeGB }) {
  const entry = { orderId, gameCount, totalGB: totalSizeGB, createdAt: new Date().toISOString() };
  keep([entry, ...load(KEY, [])]);
}

function keep(orders) {
  save(KEY, orders.slice(0, MAX_ORDERS));
  render();
}

function render() {
  const orders = load(KEY, []);

  byId("userOrderCacheBox").classList.toggle("hidden", orders.length === 0);
  updateList(
    byId("userOrderCacheList"),
    orders.map(({ orderId, gameCount, totalGB, createdAt }) => {
      const time = new Date(createdAt).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" });
      const item = element(
        "li",
        "order-cache-item",
        `<div>
          <code>${escapeHtml(orderId)}</code>
          <span class="muted">• ${gameCount} game (${totalGB} GB) • ${time}</span>
        </div>`
      );
      const copy = button("btn btn-xs", "Salin", () => copyText(orderId, copy, "OK"));
      copy.setAttribute("aria-label", `Salin ID ${orderId}`);
      item.dataset.key = orderId;
      item.append(copy);
      return item;
    })
  );
}
