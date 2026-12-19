import { Pencil, Plus, ShieldCheck } from "lucide-react";
import { ADMIN_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

const t = ADMIN_TEXT.form;

/** Heading of the Add and Edit pages. `text` is the worker's name and code when editing. */
export function WorkerFormHeading({ editing = false, text }: { editing?: boolean; text?: string }) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 items-center gap-4">
        <span
          aria-hidden="true"
          className="inline-flex size-16 shrink-0 items-center justify-center rounded-full bg-green text-white max-sm:hidden [&_svg]:size-8"
        >
          {editing ? <Pencil /> : <Plus strokeWidth={2.5} />}
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-h1">{editing ? t.editTitle : t.newTitle}</h1>
          <p className="break-words text-text">{text ?? t.newText}</p>
        </div>
      </div>
      {!editing && (
        <p className="flex items-center gap-3 rounded-control border border-green-100 bg-green-50 px-4 py-3 text-small text-text lg:max-w-66">
          <ShieldCheck aria-hidden="true" className="size-8 shrink-0 fill-green text-white" />
          {t.newNote}
        </p>
      )}
    </div>
  );
}

const block = "rounded-card bg-surface-muted";
const pulse = "animate-pulse motion-reduce:animate-none";

/** Placeholder shaped like the two columns of the form. */
export function WorkerFormSkeleton() {
  return (
    <div role="status" aria-label={ADMIN_TEXT.loading} className={cn("grid items-start gap-5 xl:grid-cols-2", pulse)}>
      {[
        ["h-72", "h-64", "h-56", "h-40"],
        ["h-140", "h-60", "h-32"],
      ].map((cards, column) => (
        <div key={column} className="flex flex-col gap-5">
          {cards.map((height) => (
            <div key={height} className={cn(block, height)} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Placeholder shaped like a worker's page. */
export function WorkerDetailSkeleton() {
  return (
    <div role="status" aria-label={ADMIN_TEXT.loading} className={cn("flex flex-col gap-6", pulse)}>
      <div className={cn("h-24 max-w-lg", block)} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-5">
          <div className={cn("h-56", block)} />
          <div className={cn("h-96", block)} />
        </div>
        <div className="flex flex-col gap-5">
          <div className={cn("h-72", block)} />
          <div className={cn("h-48", block)} />
        </div>
      </div>
    </div>
  );
}
