import { button, byId, copyText, element, escapeHtml } from "../shared/dom.js";
import { load, save } from "../shared/storage.js";

const KEY = "kazugames_user_orders_v1";
const MAX_ORDERS = 10;

export function initOrderHistory() {
  byId("clearOrderCacheBtn").addEventListener("click", () => {
    save(KEY, []);
    render();
  });
  render();
}

export function rememberOrder({ orderId, gameCount, totalSizeGB }) {
  const entry = { orderId, gameCount, totalGB: totalSizeGB, createdAt: new Date().toISOString() };
  save(KEY, [entry, ...load(KEY, [])].slice(0, MAX_ORDERS));
  render();
}

function render() {
  const orders = load(KEY, []);

  byId("userOrderCacheBox").classList.toggle("hidden", orders.length === 0);
  byId("userOrderCacheList").replaceChildren(
    ...orders.map(({ orderId, gameCount, totalGB, createdAt }) => {
      const time = new Date(createdAt).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" });
      const item = element(
        "li",
        "order-cache-item",
        `<div>
          <code>${escapeHtml(orderId)}</code>
          <span class="muted">• ${gameCount} game (${totalGB} GB) • ${time}</span>
        </div>`
      );
      const copy = button("btn btn-secondary btn-xs", "Salin", () => copyText(orderId, copy, "OK"));
      item.append(copy);
      return item;
    })
  );
}
