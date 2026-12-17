"use client";

import Form from "next/form";
import { Search, Star } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import type { FavoritesParams } from "@/lib/favorites";

/**
 * Search and "Sort by" for the saved workers. One GET form, so it works
 * without JavaScript; changing the sort submits it. The comparison is kept as
 * hidden fields and the list goes back to page 1.
 */
export function SavedWorkersSearch({ params }: { params: FavoritesParams }) {
  const t = ACCOUNT_TEXT.favorites;
  return (
    <Form
      action={ROUTES.accountFavorites}
      scroll={false}
      role="search"
      aria-label={t.searchLabel}
      className="order-1 flex w-full min-w-0 flex-col gap-3 md:flex-row md:items-center xl:w-auto xl:flex-1 xl:justify-end"
    >
      {params.compare.length > 0 && <input type="hidden" name="compare" value={params.compare.join(",")} />}
      {params.show && <input type="hidden" name="show" value="1" />}

      <div className="flex h-11 min-w-0 items-center gap-2 rounded-full border border-border bg-surface pr-1 pl-4 shadow-card transition-[border-color,box-shadow] duration-150 focus-within:border-green focus-within:shadow-focus md:flex-1 xl:max-w-80">
        <label htmlFor="saved-q" className="sr-only">
          {t.searchLabel}
        </label>
        <Search aria-hidden="true" className="size-icon-md shrink-0 text-navy" />
        <input
          key={params.q}
          id="saved-q"
          name="q"
          type="search"
          maxLength={100}
          defaultValue={params.q}
          placeholder={t.searchPlaceholder}
          className="h-full min-w-0 flex-1 bg-transparent text-small text-text placeholder:text-muted focus:outline-none"
        />
        <button type="submit" className={buttonClasses({ size: "sm" })}>
          {t.search}
        </button>
      </div>

      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="text-small font-medium whitespace-nowrap text-text">
          {t.sortLabel}
        </span>
        <div className="w-52 max-md:flex-1">
          <Select
            id="saved-sort"
            name="sort"
            label={t.sortLabel}
            hideLabel
            options={t.sortOptions}
            defaultValue={params.sort}
            icon={<Star className="fill-accent text-accent" />}
            onChange={(e) => e.currentTarget.form?.requestSubmit()}
            className="h-11! pl-11 text-small"
          />
        </div>
      </div>
    </Form>
  );
}
