"use client";

import { useRef, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ACCOUNT_TEXT } from "@/lib/constants";
import { clearAllSavedWorkers } from "@/lib/services/saved-worker-actions";
import { focusById } from "./focus-link";
import { settleSavedAction } from "./saved-action";

/** "Clear All": asks first, then removes every saved worker. Purchases stay. */
export function ClearFavoritesButton({ total }: { total: number }) {
  const t = ACCOUNT_TEXT.favorites;
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const opener = useRef<HTMLButtonElement>(null);

  function close() {
    setAsking(false);
    opener.current?.focus();
  }

  return (
    <div className="relative order-2 max-sm:w-full sm:order-0 sm:ml-auto xl:order-2 xl:ml-0">
      <Button
        ref={opener}
        variant="outline"
        size="md"
        aria-expanded={asking}
        leadingIcon={<Trash2 aria-hidden="true" />}
        onClick={() => {
          setError(null);
          setAsking((open) => !open);
        }}
        className="max-sm:w-full"
      >
        {t.clearAll}
      </Button>
      {asking && (
        <div
          role="group"
          aria-labelledby="clear-favorites-question"
          onKeyDown={(e) => {
            if (e.key === "Escape" && !pending) close();
          }}
          className="absolute top-full right-0 z-20 mt-2 flex w-full flex-col gap-3 sm:w-72 rounded-card bg-surface p-4 shadow-lg ring-1 ring-border"
        >
          <p id="clear-favorites-question" className="font-bold text-navy">
            {t.clearAllQuestion(total)}
          </p>
          <p className="text-small text-muted">{t.clearAllNote}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              size="md"
              loading={pending}
              onClick={() => {
                setError(null);
                startTransition(async () => {
                  const result = await settleSavedAction(clearAllSavedWorkers());
                  if (result.ok) focusById("favorites-title");
                  else setError(t.errors[result.outcome]);
                });
              }}
            >
              {t.clearAllConfirm}
            </Button>
            <Button autoFocus variant="ghost" size="md" disabled={pending} onClick={close}>
              {t.cancel}
            </Button>
          </div>
          <p role="status" className={error ? "text-small text-error" : "sr-only"}>
            {error ?? ""}
          </p>
        </div>
      )}
    </div>
  );
}
