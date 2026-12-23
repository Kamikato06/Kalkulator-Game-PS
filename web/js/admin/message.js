import { byId, showStatus } from "../shared/dom.js";

const box = byId("adminStatusMsg");

export const showSuccess = (text) => showStatus(box, "success", text);
export const showError = (error) => showStatus(box, "error", error.message);
