// The cover image field of the game form: an upload, or a URL.

import { post } from "../shared/api.js";
import { byId } from "../shared/dom.js";
import { mediaUrl } from "../shared/media-url.js";
import { showError } from "./message.js";

const MAX_BYTES = 3.5 * 1024 * 1024;

const fileInput = byId("adminGameImageFile");
const urlInput = byId("adminGameImageUrl");
const clearButton = byId("adminGameClearImgBtn");
const preview = byId("adminGameImagePreview");

export function initCoverField() {
  urlInput.addEventListener("input", () => showPreview(urlInput.value.trim(), "Preview dari URL/path"));
  clearButton.addEventListener("click", () => setCover(""));
  fileInput.addEventListener("change", upload);
}

export const cover = () => urlInput.value.trim();

export function setCover(url, status = "Gambar saat ini") {
  fileInput.value = "";
  urlInput.value = url;
  showPreview(url, status);
}

async function upload() {
  const [file] = fileInput.files;
  if (!file) return;

  const previousUrl = cover();
  try {
    if (file.size > MAX_BYTES) throw new Error("Ukuran file gambar maksimal 3.5 MB.");

    const dataUrl = await readAsDataUrl(file);
    showPreview(dataUrl, "Mengunggah gambar...");
    const { imageUrl } = await post("/api/upload-image", { filename: file.name, dataUrl });
    setCover(imageUrl, "Gambar terunggah siap disimpan");
  } catch (error) {
    setCover(previousUrl);
    showError(error);
  }
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function showPreview(url, status) {
  byId("adminGameImagePreviewWrap").classList.toggle("hidden", !url);
  clearButton.classList.toggle("hidden", !url);
  byId("adminGameImageStatus").textContent = status;
  if (url) {
    preview.src = mediaUrl(url);
  } else {
    preview.removeAttribute("src");
  }
}
