import { Search } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { ROUTES, UI_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

export type SearchBarProps = {
  id: string;
  defaultValue?: string;
  disabled?: boolean;
  /** Design system page only: show the focus look. */
  forceState?: "focus";
  className?: string;
};

/**
 * A single pill search: field plus button, sent as GET /browse?q=… so it works
 * without JavaScript. For profession plus location use WorkerSearchForm.
 */
export function SearchBar({ id, defaultValue, disabled = false, forceState, className }: SearchBarProps) {
  const t = UI_TEXT.search;
  return (
    <form
      role="search"
      action={ROUTES.browse}
      method="get"
      data-state={forceState}
      className={cn(
        "flex h-12 items-center gap-2 rounded-full border border-border pr-1.5 pl-4 transition-[border-color,box-shadow] duration-150",
        "focus-within:border-green focus-within:shadow-focus data-[state=focus]:border-green data-[state=focus]:shadow-focus",
        disabled ? "bg-surface-muted" : "bg-surface shadow-card",
        className,
      )}
    >
      <label htmlFor={id} className="sr-only">
        {t.label}
      </label>
      <Search aria-hidden="true" className="size-icon-md shrink-0 text-navy" />
      <input
        id={id}
        name="q"
        type="search"
        defaultValue={defaultValue}
        disabled={disabled}
        placeholder={t.placeholder}
        className="h-full min-w-0 flex-1 bg-transparent text-small text-text placeholder:text-muted focus:outline-none disabled:cursor-not-allowed"
      />
      <button type="submit" disabled={disabled} className={buttonClasses({ size: "sm" })}>
        {t.submit}
      </button>
    </form>
  );
}
