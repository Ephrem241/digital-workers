import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { STATUS_FILTERS, type AdminCategory, type AdminStatusFilter } from "@/lib/admin";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";

const STATUS_LABELS: Record<AdminStatusFilter, string> = {
  ...ADMIN_TEXT.listing,
  ...ADMIN_TEXT.verification,
};

/** Search and filters as a plain GET form: works without JavaScript, and the URL keeps the state. */
export function WorkerFilters({
  search,
  status,
  categorySlug,
  categories,
}: {
  search: string;
  status: AdminStatusFilter | null;
  categorySlug: string | null;
  categories: readonly AdminCategory[];
}) {
  const t = ADMIN_TEXT.workers;
  const filtered = Boolean(search || status || categorySlug);
  return (
    <form
      method="get"
      action={ROUTES.adminWorkers}
      role="search"
      aria-label={t.filtersLabel}
      className="grid gap-4 rounded-card border border-border bg-surface p-4 shadow-sm sm:p-5 md:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto] lg:items-end"
    >
      <Input
        id="worker-search"
        name="q"
        type="search"
        label={t.search}
        placeholder={t.searchPlaceholder}
        defaultValue={search}
        maxLength={80}
        icon={<Search />}
      />
      <Select
        id="worker-status"
        name="status"
        label={t.status}
        placeholder={t.allStatuses}
        defaultValue={status ?? ""}
        options={STATUS_FILTERS.map((s) => ({ value: s, label: STATUS_LABELS[s] }))}
      />
      <Select
        id="worker-category"
        name="category"
        label={t.category}
        placeholder={t.allCategories}
        defaultValue={categorySlug ?? ""}
        options={categories.map((c) => ({ value: c.slug, label: c.name }))}
      />
      <div className="flex gap-3 md:col-span-2 lg:col-span-1">
        <Button type="submit" variant="navy" className="flex-1 lg:flex-none">
          {t.apply}
        </Button>
        {filtered && (
          <Link
            href={ROUTES.adminWorkers}
            className="inline-flex h-12 items-center justify-center rounded-control px-4 font-semibold text-navy hover:bg-surface-muted"
          >
            {t.clear}
          </Link>
        )}
      </div>
    </form>
  );
}
