import { request } from "../shared/api.js";
import { byId, element, escapeHtml } from "../shared/dom.js";
import { showError } from "./message.js";

export function initOrders() {
  byId("refreshOrdersBtn").addEventListener("click", () => loadOrders().catch(showError));
}

export async function loadOrders() {
  const orders = await request("/api/admin/orders");

  byId("dashOrderCount").textContent = orders.length;
  byId("adminOrderList").replaceChildren(
    ...(orders.length > 0
      ? orders.map(createRow)
      : [element("div", "empty-state", "Belum ada riwayat order.")])
  );
}

function createRow(order) {
  const time = new Date(order.createdAt).toLocaleString("id-ID");

  return element(
    "div",
    "admin-row",
    `<div class="admin-row-info">
      <div class="admin-row-title"><code>${escapeHtml(order.orderId)}</code> — ${escapeHtml(order.senderName)} (${escapeHtml(order.senderPhone)})</div>
      <div class="admin-row-sub">${order.gameCount} game • ${order.totalSizeGB} GB • ${escapeHtml(order.harddisk)} • ${time}</div>
    </div>`
  );
}
