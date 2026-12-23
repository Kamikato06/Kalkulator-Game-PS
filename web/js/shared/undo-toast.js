import { announce } from "./announce.js";
import { button, byId, element, icon } from "./dom.js";

const VISIBLE_MS = 7000;

let close = () => {};

/** Says what was just deleted, and offers to undo it for a few seconds. */
export function offerUndo(text, undo) {
  close();

  const toast = element("div", "toast");
  const undoButton = button("btn btn-sm", "", () => {
    close();
    undo();
  });
  undoButton.innerHTML = `${icon("undo")}<span>Urungkan</span>`;
  toast.append(text, undoButton);

  let timer;
  const wait = () => (timer = setTimeout(close, VISIBLE_MS));
  const stay = () => clearTimeout(timer);
  close = () => {
    stay();
    toast.remove();
  };
  toast.addEventListener("pointerenter", stay);
  toast.addEventListener("pointerleave", wait);
  toast.addEventListener("focusin", stay);
  toast.addEventListener("focusout", wait);

  byId("floatingDock").append(toast);
  announce(`${text} Tombol Urungkan tersedia di akhir halaman.`);
  wait();
}
