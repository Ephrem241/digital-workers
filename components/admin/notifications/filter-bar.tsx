"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  NOTIFICATION_PERIODS,
  NOTIFICATION_PRIORITIES,
  NOTIFICATION_SEARCH_MAX,
  NOTIFICATION_SORTS,
  NOTIFICATION_STATES,
  notificationsHref,
  readNotificationFilters,
  type NotificationFilters,
} from "@/lib/admin-notifications";
import { ADMIN_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

const t = ADMIN_TEXT.notifications;
const options = <T extends string>(values: readonly T[], labels: Record<T, string>) => values.map((value) => ({ value, label: labels[value] }));

/** Search, time and more filters. The URL keeps them; without JavaScript it is a plain GET form. */
export function FilterBar({ filters: f, path }: { filters: NotificationFilters; path: string }) {
  const router = useRouter();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const extra = [f.priority, f.state, f.sort].filter(Boolean).length;
  const [open, setOpen] = useState(extra > 0);

  function apply(form: HTMLFormElement) {
    const raw = Object.fromEntries([...new FormData(form)].filter((e): e is [string, string] => typeof e[1] === "string"));
    startTransition(() => router.replace(notificationsHref(path, readNotificationFilters(raw)), { scroll: false }));
  }

  return (
    <form
      method="get"
      action={path}
      role="search"
      aria-label={t.searchLabel}
      aria-busy={pending || undefined}
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        apply(event.currentTarget);
      }}
      onChange={(event) => {
        if (event.target instanceof HTMLSelectElement) apply(event.currentTarget);
      }}
      className="flex flex-col gap-3 px-3 pb-3"
    >
      {f.category && <input type="hidden" name="category" value={f.category} />}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_auto]">
        <div className="max-sm:col-span-2">
          <Input
            id={`${id}-q`} name="q" type="search" label={t.searchLabel} hideLabel placeholder={t.searchPlaceholder}
            defaultValue={f.q} maxLength={NOTIFICATION_SEARCH_MAX} autoComplete="off" enterKeyHint="search" icon={<Search />} className="h-13"
          />
        </div>
        <Select
          id={`${id}-period`} name="period" label={t.period} hideLabel placeholder={t.allTime} defaultValue={f.period ?? ""}
          options={options(NOTIFICATION_PERIODS, t.periods)} className="h-13 text-small"
        />
        <Button
          variant="ghost"
          size="lg"
          aria-expanded={open}
          aria-controls={`${id}-more`}
          onClick={() => setOpen(!open)}
          leadingIcon={<SlidersHorizontal aria-hidden="true" />}
          className="h-13 border border-border px-4 text-small"
        >
          {t.filters}
          {extra > 0 && ` (${extra})`}
        </Button>
      </div>
      <div id={`${id}-more`} className={cn("grid gap-3 sm:grid-cols-3", !open && "hidden")}>
        <Select
          id={`${id}-priority`} name="priority" label={t.priority} placeholder={t.anyPriority} defaultValue={f.priority ?? ""}
          options={options(NOTIFICATION_PRIORITIES, t.priorities)} className="h-13 text-small"
        />
        <Select
          id={`${id}-state`} name="state" label={t.state} placeholder={t.anyState} defaultValue={f.state ?? ""}
          options={options(NOTIFICATION_STATES, t.states)} className="h-13 text-small"
        />
        <Select
          id={`${id}-sort`} name="sort" label={t.sort} placeholder={t.newest} defaultValue={f.sort ?? ""}
          options={options(NOTIFICATION_SORTS, t.sorts)} className="h-13 text-small"
        />
      </div>
    </form>
  );
}
