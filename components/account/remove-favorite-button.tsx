"use client";

import { useState, useTransition } from "react";
import { X } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { ACCOUNT_TEXT } from "@/lib/constants";
import { toggleSavedWorker } from "@/lib/services/saved-worker-actions";
import { focusById } from "./focus-link";
import { settleSavedAction } from "./saved-action";

/**
 * The X on a saved worker card. Removes the favourite only, never a purchase.
 * The card stays until the database confirms; if it refuses, a message shows.
 */
export function RemoveFavoriteButton({ workerId, name }: { workerId: string; name: string }) {
  const t = ACCOUNT_TEXT.favorites;
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="relative -mt-2 -mr-2 inline-flex shrink-0">
      <IconButton
        label={t.remove(name)}
        tone="ghost"
        size="sm"
        aria-busy={pending || undefined}
        onClick={() => {
          if (pending) return;
          setError(null);
          startTransition(async () => {
            const result = await settleSavedAction(toggleSavedWorker(workerId, false));
            if (result.ok) focusById("saved-title", "favorites-title");
            else setError(t.errors[result.outcome]);
          });
        }}
        className={pending ? "animate-pulse motion-reduce:animate-none" : undefined}
      >
        <X />
      </IconButton>
      <span
        role="status"
        className={
          error
            ? "absolute top-full right-0 z-20 mt-1 w-60 rounded-control bg-surface p-3 text-small text-error shadow-card ring-1 ring-border"
            : "sr-only"
        }
      >
        {error ?? ""}
      </span>
    </span>
  );
}
