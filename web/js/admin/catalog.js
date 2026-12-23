// The games and harddisks being managed. Changes show at once, and are undone if saving fails.

import { post, request } from "../shared/api.js";
import { cacheCatalog, fetchCatalog } from "../shared/catalog.js";

const listeners = [];
let catalog = { games: [], harddisks: [] };
let lastWrite = Promise.resolve();

export const onCatalogChange = (listener) => listeners.push(listener);
export const games = () => catalog.games;
export const harddisks = () => catalog.harddisks;

export async function loadCatalog() {
  setCatalog(await fetchCatalog());
  cacheCatalog(catalog);
}

/** Updates the item with `id`, or adds a new one to `position` ("start" or "end") of its list. */
export async function saveItem(kind, id, { draft, payload, position }) {
  const temporaryId = id || `tmp_${Date.now()}`;
  const item = { ...draft, id: temporaryId };
  const items = catalog[kind];
  const replace = (list, replacement) =>
    list.map((current) => (current.id === temporaryId ? replacement : current));

  if (id) {
    setItems(kind, replace(items, item));
  } else {
    setItems(kind, position === "start" ? [item, ...items] : [...items, item]);
  }

  const saved = await write(() =>
    id ? request(itemUrl(kind, id), { method: "PUT", body: payload }) : post(`/api/${kind}`, payload)
  );
  setItems(kind, replace(catalog[kind], saved));
  cacheCatalog(catalog);
}

export async function deleteItem(kind, id) {
  setItems(
    kind,
    catalog[kind].filter((item) => item.id !== id)
  );
  await write(() => request(itemUrl(kind, id), { method: "DELETE" }));
  cacheCatalog(catalog);
}

/** Sends one change at a time, so they reach the server in order. */
async function write(send) {
  const result = lastWrite.then(send);
  lastWrite = result.catch(() => {});

  try {
    return await result;
  } catch (error) {
    await loadCatalog().catch(() => {}); // The first error matters more to the admin.
    throw error;
  }
}

const itemUrl = (kind, id) => `/api/${kind}/${encodeURIComponent(id)}`;

const setItems = (kind, items) => setCatalog({ ...catalog, [kind]: items });

function setCatalog(next) {
  catalog = next;
  listeners.forEach((listener) => listener());
}
