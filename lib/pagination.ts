/**
 * The page numbers a pager shows: every page up to 7, otherwise the first,
 * the last and the ones around the current page, with "gap" where numbers are
 * left out. A gap never stands for a single page.
 */
export function pageWindow(current: number, total: number): (number | "gap")[] {
  if (total <= 7) return Array.from({ length: Math.max(0, total) }, (_, i) => i + 1);
  const page = Math.min(Math.max(1, current), total);
  // Near an end, show enough numbers that the pager keeps its length.
  const from = page <= 3 ? 2 : page >= total - 2 ? total - 3 : page - 1;
  const to = page <= 3 ? 4 : page >= total - 2 ? total - 1 : page + 1;
  const pages: (number | "gap")[] = [1];
  if (from > 2) pages.push(from === 3 ? 2 : "gap");
  for (let p = from; p <= to; p++) pages.push(p);
  if (to < total - 1) pages.push(to === total - 2 ? total - 1 : "gap");
  pages.push(total);
  return pages;
}
