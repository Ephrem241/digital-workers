import Link from "next/link";
import { KeyRound, Receipt } from "lucide-react";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

export type AccountSection = "contacts" | "purchases";

const SECTIONS = [
  { key: "contacts", href: ROUTES.account, icon: KeyRound },
  { key: "purchases", href: ROUTES.accountPurchases, icon: Receipt },
] as const;

/** Links between the dashboard pages. Plain links, so it works without JavaScript. */
export function AccountNav({ current }: { current: AccountSection }) {
  const t = ACCOUNT_TEXT.nav;
  return (
    <nav aria-label={t.label} className="border-b border-border">
      <ul className="-mb-px flex gap-1 overflow-x-auto">
        {SECTIONS.map(({ key, href, icon: Icon }) => {
          const active = key === current;
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 border-b-2 px-3 py-2 text-small font-semibold whitespace-nowrap transition-colors sm:px-4",
                  active
                    ? "border-green text-navy"
                    : "border-transparent text-muted hover:border-border hover:text-navy",
                )}
              >
                <Icon aria-hidden="true" className={cn("size-4", active && "text-green")} />
                {t[key]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
