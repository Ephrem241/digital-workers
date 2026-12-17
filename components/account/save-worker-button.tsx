"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { Heart } from "lucide-react";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { toggleSavedWorker } from "@/lib/services/saved-worker-actions";
import { cn } from "@/lib/utils";
import { settleSavedAction } from "./saved-action";

const look =
  "relative inline-flex size-11 shrink-0 items-center justify-center rounded-full transition-colors disabled:cursor-wait";

/**
 * The favourite heart. It fills at once (useOptimistic) and goes back, with
 * a message, if the database refuses. Signed out it is a link to log in
 * that comes back to the worker.
 */
export function SaveWorkerButton({
  workerId,
  name,
  saved,
  signedOut = false,
  tone = "surface",
  className,
}: {
  workerId: string;
  name: string;
  saved: boolean;
  signedOut?: boolean;
  /** "surface": white circle (on photos); "outline": bordered (beside a name). */
  tone?: "surface" | "outline";
  className?: string;
}) {
  const t = ACCOUNT_TEXT.favorites;
  const [shown, setShown] = useOptimistic(saved);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const toneClass =
    tone === "surface"
      ? "bg-surface text-green shadow-md hover:bg-green-50"
      : "border border-border bg-surface text-navy hover:border-green hover:text-green";

  if (signedOut) {
    return (
      <Link
        href={ROUTES.loginThen(ROUTES.worker(workerId))}
        aria-label={t.save(name)}
        className={cn(look, toneClass, className)}
      >
        <Heart aria-hidden="true" className="size-5" />
      </Link>
    );
  }

  return (
    <span className={cn("relative inline-flex", className)}>
      <button
        type="button"
        aria-pressed={shown}
        aria-label={shown ? t.remove(name) : t.save(name)}
        disabled={pending}
        onClick={() => {
          const next = !shown;
          setError(null);
          startTransition(async () => {
            setShown(next);
            const result = await settleSavedAction(toggleSavedWorker(workerId, next));
            if (!result.ok) setError(t.errors[result.outcome]);
          });
        }}
        className={cn(look, toneClass, shown && "text-green")}
      >
        <Heart aria-hidden="true" className={cn("size-5", shown && "fill-current")} />
      </button>
      <span
        role="status"
        className={
          error
            ? "absolute top-full right-0 z-20 mt-2 w-60 rounded-control bg-surface p-3 text-small text-error shadow-card ring-1 ring-border"
            : "sr-only"
        }
      >
        {error ?? ""}
      </span>
    </span>
  );
}
