import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { UI_TEXT } from "@/lib/constants";
import { pageWindow } from "@/lib/pagination";
import { cn } from "@/lib/utils";

export type PaginationProps = {
  currentPage: number;
  totalPages: number;
  /** Builds the URL for a page so filters stay in the query string. */
  hrefForPage: (page: number) => string;
  className?: string;
};

// 36px circles; on touch screens they grow to 44px.
const item =
  "inline-flex size-9 items-center justify-center rounded-full text-small font-semibold transition-[background-color,border-color,color,box-shadow] duration-150 pointer-coarse:size-11 [&_svg]:size-icon-md";
const arrow = cn(item, "border border-border bg-surface text-navy shadow-sm hover:border-green hover:text-green");
const arrowDisabled = cn(item, "border border-border bg-surface text-subtle");
const page = cn(item, "text-navy hover:bg-green-50 hover:text-green-700");
const current = cn(item, "bg-green text-white shadow-glow-green");

/**
 * Server-rendered pagination: plain links, works without JavaScript.
 * At the first or last page the arrow stays visible but disabled, so the
 * control does not shift. Above 7 pages, numbers in the middle become "…".
 */
export function Pagination({
  currentPage,
  totalPages,
  hrefForPage,
  className,
}: PaginationProps) {
  if (totalPages <= 1) return null;
  const t = UI_TEXT.pagination;
  const pages = pageWindow(currentPage, totalPages);
  const hasPrev = currentPage > 1;
  const hasNext = currentPage < totalPages;

  return (
    <nav aria-label={t.label} className={className}>
      <ul className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        <li>
          {hasPrev ? (
            <Link href={hrefForPage(currentPage - 1)} aria-label={t.previous} className={arrow}>
              <ChevronLeft aria-hidden="true" />
            </Link>
          ) : (
            <span aria-disabled="true" aria-label={t.previous} role="link" className={arrowDisabled}>
              <ChevronLeft aria-hidden="true" />
            </span>
          )}
        </li>
        {pages.map((p, i) => {
          if (p === "gap") {
            return (
              <li key={`gap-${i}`} aria-hidden="true" className="inline-flex w-5 justify-center text-small text-muted">
                …
              </li>
            );
          }
          const isCurrent = p === currentPage;
          return (
            <li key={p}>
              <Link
                href={hrefForPage(p)}
                aria-label={t.page(p)}
                aria-current={isCurrent ? "page" : undefined}
                className={isCurrent ? current : page}
              >
                {p}
              </Link>
            </li>
          );
        })}
        <li>
          {hasNext ? (
            <Link href={hrefForPage(currentPage + 1)} aria-label={t.next} className={arrow}>
              <ChevronRight aria-hidden="true" />
            </Link>
          ) : (
            <span aria-disabled="true" aria-label={t.next} role="link" className={arrowDisabled}>
              <ChevronRight aria-hidden="true" />
            </span>
          )}
        </li>
      </ul>
    </nav>
  );
}
