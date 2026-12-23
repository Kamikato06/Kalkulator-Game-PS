import { button, element } from "./dom.js";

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

  const previous = button("page-btn", "←", () => onSelect(page - 1));
  previous.setAttribute("aria-label", "Halaman sebelumnya");
  previous.disabled = page <= 1;

  const next = button("page-btn", "→", () => onSelect(page + 1));
  next.setAttribute("aria-label", "Halaman berikutnya");
  next.disabled = page >= totalPages;

  const pages = element("div", "pagination-pages");
  pages.append(
    ...pageNumbers(page, totalPages).map((number) =>
      number === GAP
        ? element("span", "page-dots", GAP)
        : button(`page-btn${number === page ? " active" : ""}`, number, () => onSelect(number))
    )
  );

  bar.replaceChildren(previous, pages, next);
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
