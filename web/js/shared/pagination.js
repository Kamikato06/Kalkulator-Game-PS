import { button, element } from "./dom.js";
import { keepFocus } from "./focus.js";

const GAP = "...";

/** The items on `page`, which is moved into range when the list has become shorter. */
export function paginate(items, page, pageSize) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(Math.max(1, page), totalPages);
  const start = (current - 1) * pageSize;

  return { page: current, totalPages, items: items.slice(start, start + pageSize) };
}

export function renderPagination(bar, { page, totalPages }, onSelect) {
  bar.classList.toggle("hidden", totalPages <= 1);

  const previous = pageButton("previous", "← Sebelumnya", () => onSelect(page - 1));
  previous.disabled = page <= 1;

  const next = pageButton("next", "Berikutnya →", () => onSelect(page + 1));
  next.disabled = page >= totalPages;

  const pages = element("div", "pagination-pages");
  pages.append(
    ...pageNumbers(page, totalPages).map((number) => {
      if (number === GAP) return element("span", "page-dots", GAP);
      const link = pageButton(number, number, () => onSelect(number));
      link.setAttribute("aria-label", `Halaman ${number}`);
      if (number === page) link.setAttribute("aria-current", "page");
      return link;
    })
  );

  keepFocus(bar, () => bar.replaceChildren(previous, pages, next));
}

function pageButton(key, text, onClick) {
  const node = button("key page-btn", text, onClick);
  node.dataset.key = key;
  return node;
}

/** The first, last, and nearby pages, such as `1 ... 4 5 6 ... 9`. */
function pageNumbers(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);

  const nearby = [current - 1, current, current + 1].filter((page) => page > 1 && page < total);
  return [
    1,
    ...(current > 3 ? [GAP] : []),
    ...nearby,
    ...(current < total - 2 ? [GAP] : []),
    total
  ];
}
