import Link from "next/link";
import { ChevronRight, Mail } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatAccountDate } from "@/lib/account";
import { customerDisplayName, type AdminCustomerListItem } from "@/lib/admin-customers";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { AccountStatusBadge } from "./status-badges";

/** Customers as cards rather than a table, so the list fits a 375px screen. */
export function CustomerList({ customers }: { customers: readonly AdminCustomerListItem[] }) {
  const t = ADMIN_TEXT.customers;
  return (
    <ul className="flex flex-col gap-3">
      {customers.map((c) => {
        const name = customerDisplayName(c, t.unnamed);
        return (
          <li key={c.id}>
            <Card padding="md" className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex min-w-0 flex-col gap-1.5">
                <Link
                  href={ROUTES.adminCustomer(c.id)}
                  aria-label={t.view(name)}
                  className="inline-flex items-center gap-1 self-start font-semibold break-all text-navy underline-offset-4 hover:underline"
                >
                  {name}
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
                </Link>
                {c.email && c.email !== name && (
                  <p className="inline-flex min-w-0 items-center gap-1 text-small break-all text-muted">
                    <Mail aria-hidden="true" className="size-4 shrink-0" />
                    {c.email}
                  </p>
                )}
                <p className="text-small text-muted">
                  {t.joined(formatAccountDate(c.createdAt))} ·{" "}
                  {c.lastSignInAt ? t.lastSignIn(formatAccountDate(c.lastSignInAt)) : t.neverSignedIn}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2 md:flex-col md:items-end">
                <span className="text-small font-semibold text-navy">{t.unlocks(c.purchaseCount)}</span>
                <AccountStatusBadge disabled={c.disabledAt !== null} />
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
