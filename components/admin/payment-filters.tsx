import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { PaymentStatus } from "@/lib/account";
import { PAYMENT_STATUS_FILTERS } from "@/lib/admin-payments";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";

/** Search and status filter as a plain GET form: works without JavaScript, and the URL keeps the state. */
export function PaymentFilters({ search, status }: { search: string; status: PaymentStatus | null }) {
  const t = ADMIN_TEXT.payments;
  const filtered = Boolean(search || status);
  return (
    <form
      method="get"
      action={ROUTES.adminPayments}
      role="search"
      aria-label={t.filtersLabel}
      className="grid gap-4 rounded-card border border-border bg-surface p-4 shadow-sm sm:p-5 md:grid-cols-2 lg:grid-cols-[2fr_1fr_auto] lg:items-end"
    >
      <Input
        id="payment-search"
        name="q"
        type="search"
        label={t.search}
        placeholder={t.searchPlaceholder}
        defaultValue={search}
        maxLength={80}
        icon={<Search />}
      />
      <Select
        id="payment-status"
        name="status"
        label={t.status}
        placeholder={t.allStatuses}
        defaultValue={status ?? ""}
        options={PAYMENT_STATUS_FILTERS.map((s) => ({ value: s, label: ADMIN_TEXT.paymentStatuses[s] ?? s }))}
      />
      <div className="flex gap-3 md:col-span-2 lg:col-span-1">
        <Button type="submit" variant="navy" className="flex-1 lg:flex-none">
          {t.apply}
        </Button>
        {filtered && (
          <Link
            href={ROUTES.adminPayments}
            className="inline-flex h-12 items-center justify-center rounded-control px-4 font-semibold text-navy hover:bg-surface-muted"
          >
            {t.clear}
          </Link>
        )}
      </div>
    </form>
  );
}
