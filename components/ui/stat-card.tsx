import type { ReactNode } from "react";
import { UI_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

export type StatCardProps = {
  /** Decorative icon above the number. */
  icon: ReactNode;
  /**
   * The figure, already formatted ("120", "10K+"). On public pages it must be
   * a real count from the database (AGENTS.md section 5), never invented.
   */
  value: string;
  label: string;
  /** Shows a skeleton while the figure loads. */
  loading?: boolean;
  className?: string;
};

/** One headline figure with a decorative rising line. */
export function StatCard({ icon, value, label, loading = false, className }: StatCardProps) {
  return (
    <div
      aria-busy={loading || undefined}
      className={cn(
        "relative flex flex-col gap-1 overflow-hidden rounded-card bg-linear-to-br from-surface via-surface to-info-50 p-6 shadow-card",
        className,
      )}
    >
      <TrendLine />
      <span aria-hidden="true" className="mb-2 text-green [&_svg]:size-10 [&_svg]:fill-current">
        {icon}
      </span>
      {loading ? (
        <>
          <span className="h-9 w-24 animate-pulse rounded-md bg-surface-muted motion-reduce:animate-none" />
          <span className="mt-1 h-4 w-32 animate-pulse rounded-md bg-surface-muted motion-reduce:animate-none" />
          <span className="sr-only">{UI_TEXT.loading}</span>
        </>
      ) : (
        <p className="flex flex-col">
          <span className="text-h1 font-extrabold text-navy tabular-nums">{value}</span>
          <span className="text-small font-medium text-text">{label}</span>
        </p>
      )}
    </div>
  );
}

function TrendLine() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 70"
      className="pointer-events-none absolute top-5 right-4 h-20 w-32 text-info opacity-40"
      fill="none"
    >
      <path
        d="M4 62 L34 40 L52 50 L80 22 L96 30 L114 8"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M100 8 H114 V22" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
