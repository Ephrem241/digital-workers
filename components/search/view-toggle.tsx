import Link from "next/link";
import { LayoutGrid, List } from "lucide-react";
import { BROWSE_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { browseHref, type BrowseView, type WorkerSearchParams } from "@/lib/worker-search";

/**
 * Grid / list switch. Plain links that keep the filters and the page, so the
 * choice lives in the URL and works without JavaScript. Hidden on phones,
 * which always get the mobile card.
 */
export function ViewToggle({ params }: { params: WorkerSearchParams }) {
  const t = BROWSE_TEXT.view;
  const items: { view: BrowseView; label: string; icon: typeof List }[] = [
    { view: "grid", label: t.grid, icon: LayoutGrid },
    { view: "list", label: t.list, icon: List },
  ];
  return (
    <div
      role="group"
      aria-label={t.label}
      className="hidden gap-1 rounded-control border border-border bg-surface p-1 shadow-sm sm:inline-flex"
    >
      {items.map(({ view, label, icon: Icon }) => {
        const current = params.view === view;
        return (
          <Link
            key={view}
            href={browseHref(params, { view })}
            aria-label={label}
            aria-current={current ? "true" : undefined}
            scroll={false}
            className={cn(
              "inline-flex size-9 items-center justify-center rounded-md transition-colors duration-150 pointer-coarse:size-11",
              current ? "bg-green text-white shadow-glow-green" : "text-navy hover:bg-green-50 hover:text-green-700",
            )}
          >
            <Icon aria-hidden="true" className="size-5" />
          </Link>
        );
      })}
    </div>
  );
}
