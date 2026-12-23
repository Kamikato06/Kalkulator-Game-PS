import { pop, shake } from "../motion/effects.js";
import { announce } from "./announce.js";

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

/** An icon from `icons.css`, as HTML. */
export const icon = (name) => `<span class="icon icon-${name}" aria-hidden="true"></span>`;

/** Runs `action`, and until it ends shows that `trigger` is busy and can't be used again. */
export async function whileBusy(trigger, action) {
  const hadFocus = document.activeElement === trigger;
  trigger.disabled = true;
  trigger.setAttribute("aria-busy", "true");
  try {
    return await action();
  } finally {
    trigger.disabled = false;
    trigger.removeAttribute("aria-busy");
    if (hadFocus && document.activeElement === document.body) trigger.focus({ preventScroll: true });
  }
}

/** Shows a message in a `.status-message` box. */
export function showStatus(box, type, text) {
  box.className = `status-message ${type}`;
  box.textContent = text;
  announce(text);
  if (type === "error") shake(box);
  else pop(box);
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
  announce(`${text} tersalin.`);
  pop(trigger);
  setTimeout(() => {
    trigger.textContent = label;
    trigger.disabled = false;
  }, 1500);
}
