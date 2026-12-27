"use client";

import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SUPPORT_TEXT } from "@/lib/constants";
import { readTicketFilters, TICKET_PRIORITIES, TICKET_SEARCH_MAX, ticketsHref, type TicketCategory, type TicketFilters } from "@/lib/support";

const t = SUPPORT_TEXT.admin;

/** The URL keeps the filters; without JavaScript it is a plain GET form. */
export function TicketFilterBar({
  filters: f,
  path,
  categories,
  admins,
}: {
  filters: TicketFilters;
  path: string;
  /** The ones this role can have in the list. */
  categories: readonly TicketCategory[];
  admins: readonly { id: string; name: string }[];
}) {
  const router = useRouter();
  const id = useId();
  const [pending, startTransition] = useTransition();

  function apply(form: HTMLFormElement) {
    const raw = Object.fromEntries([...new FormData(form)].filter((e): e is [string, string] => typeof e[1] === "string"));
    startTransition(() => router.replace(ticketsHref(path, readTicketFilters(raw)), { scroll: false }));
  }

  const people = [
    { value: "me", label: t.me },
    { value: "none", label: t.unassigned },
    ...admins.map((a) => ({ value: a.id, label: a.name || t.detail.unnamedAdmin })),
  ];
  // An admin who left can still be in the address.
  if (f.assignee && !people.some((p) => p.value === f.assignee)) people.push({ value: f.assignee, label: t.detail.unnamedAdmin });

  return (
    <form
      method="get"
      action={path}
      role="search"
      aria-label={t.searchLabel}
      aria-busy={pending || undefined}
      onSubmit={(event) => {
        event.preventDefault();
        apply(event.currentTarget);
      }}
      onChange={(event) => {
        if (event.target instanceof HTMLSelectElement) apply(event.currentTarget);
      }}
      className="grid grid-cols-2 gap-3 px-3 pb-3 @min-[40rem]:grid-cols-4"
    >
      {f.state && <input type="hidden" name="state" value={f.state} />}
      <div className="col-span-2 @min-[40rem]:col-span-4">
        <Input
          id={`${id}-q`} name="q" type="search" label={t.searchLabel} hideLabel placeholder={t.searchPlaceholder}
          defaultValue={f.q} maxLength={TICKET_SEARCH_MAX} autoComplete="off" enterKeyHint="search" icon={<Search />}
        />
      </div>
      <Select
        id={`${id}-category`} name="category" label={t.category} hideLabel placeholder={t.allCategories} defaultValue={f.category ?? ""}
        options={categories.map((c) => ({ value: c, label: SUPPORT_TEXT.categories[c] }))} className="h-12 pr-10 pl-3 text-small"
      />
      <Select
        id={`${id}-priority`} name="priority" label={t.priority} hideLabel placeholder={t.allPriorities} defaultValue={f.priority ?? ""}
        options={TICKET_PRIORITIES.map((p) => ({ value: p, label: SUPPORT_TEXT.priorities[p] }))} className="h-12 pr-10 pl-3 text-small"
      />
      <Select
        id={`${id}-assignee`} name="assignee" label={t.assignee} hideLabel placeholder={t.anyone} defaultValue={f.assignee ?? ""}
        options={people} className="h-12 pr-10 pl-3 text-small"
      />
      <Select
        id={`${id}-sort`} name="sort" label={t.sort} hideLabel placeholder={t.sorts.newest} defaultValue={f.sort ?? ""}
        options={[{ value: "oldest", label: t.sorts.oldest }]} className="h-12 pr-10 pl-3 text-small"
      />
    </form>
  );
}
