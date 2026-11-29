import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { UI_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

export type PaginationProps = {
  currentPage: number;
  totalPages: number;
  /** Builds the URL for a page so filters stay in the query string. */
  hrefForPage: (page: number) => string;
  className?: string;
};

const item =
  "inline-flex size-11 items-center justify-center rounded-full border text-small font-semibold transition-colors";

/** Server-rendered pagination: plain links, works without JavaScript. */
export function Pagination({
  currentPage,
  totalPages,
  hrefForPage,
  className,
}: PaginationProps) {
  if (totalPages <= 1) return null;
  const t = UI_TEXT.pagination;
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1);

  return (
    <nav aria-label={t.label} className={className}>
      <ul className="flex flex-wrap items-center gap-2">
        {currentPage > 1 && (
          <li>
            <Link
              href={hrefForPage(currentPage - 1)}
              aria-label={t.previous}
              className={cn(item, "border-border bg-surface text-navy hover:border-green")}
            >
              <ChevronLeft aria-hidden="true" className="size-5" />
            </Link>
          </li>
        )}
        {pages.map((page) => {
          const current = page === currentPage;
          return (
            <li key={page}>
              <Link
                href={hrefForPage(page)}
                aria-label={t.page(page)}
                aria-current={current ? "page" : undefined}
                className={cn(
                  item,
                  current
                    ? "border-green bg-green text-white"
                    : "border-border bg-surface text-navy hover:border-green",
                )}
              >
                {page}
              </Link>
            </li>
          );
        })}
        {currentPage < totalPages && (
          <li>
            <Link
              href={hrefForPage(currentPage + 1)}
              aria-label={t.next}
              className={cn(item, "border-border bg-surface text-navy hover:border-green")}
            >
              <ChevronRight aria-hidden="true" className="size-5" />
            </Link>
          </li>
        )}
      </ul>
    </nav>
  );
}
