"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type FormEvent } from "react";
import { RotateCw, Search } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { Period } from "@/lib/admin-dashboard";
import {
  PAYMENT_CHECKS,
  PAYMENT_SORTS,
  PAYMENT_STATUS_FILTERS,
  paymentsHref,
  periodParams,
  readPaymentFilters,
  type PaymentFilters,
  type PaymentProvider,
} from "@/lib/admin-payments";
import { ADMIN_TEXT } from "@/lib/constants";

const t = ADMIN_TEXT.payments;

/**
 * Search, filters and sort of the transactions table. One GET form, so it also
 * works before JavaScript loads; with it, a select applies at once and empty
 * values stay out of the address. Search and dates apply with Enter or Apply.
 */
export function PaymentToolbar({
  path,
  period,
  filters,
  providers,
}: {
  path: string;
  period: Period;
  filters: PaymentFilters;
  providers: readonly PaymentProvider[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const { search, status, provider, check, since, until, sort } = filters;

  // The fields keep their own values, so a link such as Clear Filters has to set them.
  useEffect(() => {
    const fields = formRef.current?.elements;
    const values = { q: search, status, provider, check, since, until, sort };
    for (const [name, value] of Object.entries(values)) {
      const field = fields?.namedItem(name);
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) field.value = value ?? "";
    }
  }, [search, status, provider, check, since, until, sort]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    startTransition(() => router.push(paymentsHref(path, period, readPaymentFilters(data)), { scroll: false }));
  }
  const apply = () => formRef.current?.requestSubmit();

  // A provider in the address that is no longer listed still shows what is filtered.
  const options = providers.map((p) => ({ value: p.code, label: p.name }));
  if (provider && !options.some((o) => o.value === provider)) options.push({ value: provider, label: provider });

  return (
    <form
      ref={formRef}
      method="get"
      action={path}
      role="search"
      aria-label={t.filtersLabel}
      aria-busy={pending || undefined}
      onSubmit={submit}
      className="@container"
    >
      {Object.entries(periodParams(period)).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="grid grid-cols-1 gap-3 @md:grid-cols-2 @2xl:grid-cols-4 @2xl:items-end">
        <div className="@md:col-span-2">
          <Input
            id="payment-search"
            name="q"
            type="search"
            label={t.search}
            hideLabel
            placeholder={t.searchPlaceholder}
            defaultValue={search}
            maxLength={80}
            icon={<Search />}
            className="text-small"
          />
        </div>
        <Select
          id="payment-status"
          name="status"
          label={t.status}
          hideLabel
          placeholder={t.allStatuses}
          defaultValue={status ?? ""}
          options={PAYMENT_STATUS_FILTERS.map((s) => ({ value: s, label: ADMIN_TEXT.paymentStatuses[s] ?? s }))}
          onChange={apply}
          className="text-small"
        />
        <Select
          id="payment-provider"
          name="provider"
          label={t.provider}
          hideLabel
          placeholder={t.allProviders}
          defaultValue={provider ?? ""}
          options={options}
          onChange={apply}
          className="text-small"
        />
        <Select
          id="payment-check"
          name="check"
          label={t.check}
          placeholder={t.anyCheck}
          defaultValue={check ?? ""}
          options={PAYMENT_CHECKS.map((c) => ({ value: c, label: t.checks[c] }))}
          onChange={apply}
          className="text-small"
        />
        <Input id="payment-since" name="since" type="date" label={t.since} defaultValue={since ?? ""} className="h-13 text-small" />
        <Input id="payment-until" name="until" type="date" label={t.until} defaultValue={until ?? ""} className="h-13 text-small" />
        <Select
          id="payment-sort"
          name="sort"
          label={t.sort}
          defaultValue={sort}
          options={PAYMENT_SORTS.map((s) => ({ value: s, label: t.sorts[s] }))}
          onChange={apply}
          className="text-small"
        />
        <div className="flex flex-wrap justify-end gap-3 @md:col-span-2 @2xl:col-span-4">
          <Link
            href={paymentsHref(path, period, readPaymentFilters({}))}
            scroll={false}
            className={buttonClasses({ variant: "ghost", size: "md" })}
          >
            <RotateCw aria-hidden="true" />
            {t.clear}
          </Link>
          <Button type="submit" variant="navy" size="md">
            {t.apply}
          </Button>
        </div>
      </div>
    </form>
  );
}
