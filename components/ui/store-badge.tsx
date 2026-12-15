import { Apple, Play } from "lucide-react";
import { UI_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

export type Store = "googlePlay" | "appStore";

/**
 * App store badge in its "coming soon" form: text and a generic icon only, no
 * official store artwork, and not a link (AGENTS.md section 5). Replace with
 * the official badges and real links once the apps are published.
 */
export function StoreBadge({ store, className }: { store: Store; className?: string }) {
  const s = UI_TEXT.stores[store];
  return (
    <span
      aria-label={UI_TEXT.stores.label(s.name)}
      role="img"
      className={cn(
        "inline-flex min-h-12 min-w-0 items-center gap-2 rounded-md bg-text px-3 py-1.5 text-white ring-1 ring-white/25 sm:min-h-13 sm:gap-2.5 sm:px-3.5",
        className,
      )}
    >
      <span aria-hidden="true" className="[&_svg]:size-6 sm:[&_svg]:size-7">
        {store === "googlePlay" ? <Play className="fill-current" /> : <Apple />}
      </span>
      <span aria-hidden="true" className="flex min-w-0 flex-col leading-tight">
        <span className="text-caption text-white/85">{UI_TEXT.stores.comingSoon}</span>
        <span className="text-body font-bold whitespace-nowrap">{s.name}</span>
      </span>
    </span>
  );
}
