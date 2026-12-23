export const byId = (id) => document.getElementById(id);

export function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Creates an element. `html` must already be escaped. */
export function element(tag, className, html = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.innerHTML = html;
  return node;
}

export function button(className, text, onClick) {
  const node = element("button", className);
  node.type = "button";
  node.textContent = text;
  node.addEventListener("click", onClick);
  return node;
}

/** Shows a message in a `.status-message` box. */
export function showStatus(box, type, text) {
  box.className = `status-message ${type}`;
  box.textContent = text;
}

export async function copyText(text, trigger, copiedLabel) {
  const label = trigger.textContent;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return;
  }
  trigger.textContent = copiedLabel;
  trigger.disabled = true;
  setTimeout(() => {
    trigger.textContent = label;
    trigger.disabled = false;
  }, 1500);
}
