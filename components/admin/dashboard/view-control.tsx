import Link from "next/link";
import { viewAllowed, viewHref, VIEWS, type KeptParams, type Period } from "@/lib/admin-dashboard";
import { ADMIN_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

/** Daily, Weekly, Monthly, Yearly. A step with too many points is not a link. */
export function ViewControl({ period, path, keep }: { period: Period; path: string; keep?: KeptParams }) {
  const a = ADMIN_TEXT.dashboard.analytics;
  const look = "inline-flex h-9 items-center rounded-full px-2.5 text-small font-semibold sm:px-3 pointer-coarse:min-h-11";
  return (
    <ul aria-label={a.viewLabel} className="flex rounded-full bg-surface-muted p-1">
      {VIEWS.map((v) => {
        const current = v === period.view;
        return (
          <li key={v}>
            {viewAllowed(v, period) ? (
              <Link
                href={viewHref(path, period, v, keep)}
                scroll={false}
                aria-current={current ? "true" : undefined}
                className={cn(look, current ? "bg-surface text-navy shadow-sm" : "text-text hover:text-navy")}
              >
                {a.views[v]}
              </Link>
            ) : (
              <span title={a.tooManyPoints} className={cn(look, "cursor-not-allowed text-subtle")}>
                {a.views[v]}
                <span className="sr-only">, {a.tooManyPoints}</span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
