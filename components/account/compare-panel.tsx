import { ChartColumn, Check, Scale, Trash2, X } from "lucide-react";
import { Button, ButtonLink, buttonClasses } from "@/components/ui/button";
import { iconButtonClasses } from "@/components/ui/icon-button";
import type { SavedWorker } from "@/lib/account";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { favoritesHref, MIN_COMPARE, toggleCompare, type FavoritesParams } from "@/lib/favorites";
import { CompareTable } from "./compare-table";
import { FocusLink } from "./focus-link";
import { ListError } from "./list-states";
import { WorkerAvatar } from "./worker-avatar";

/**
 * "Compare Workers": who is picked (kept in the URL) and, after Compare Now,
 * the table. `workers` is null when the picked workers could not be read.
 */
export function ComparePanel({
  workers,
  params,
}: {
  workers: readonly SavedWorker[] | null;
  /** `params.compare` holds only ids the database returned. */
  params: FavoritesParams;
}) {
  const t = ACCOUNT_TEXT.compare;
  const href = (change: Partial<FavoritesParams>) =>
    favoritesHref(ROUTES.accountFavorites, { ...params, ...change });
  const removeHref = (id: string) => href({ compare: toggleCompare(params.compare, id) });
  const count = workers?.length ?? 0;
  const enough = count >= MIN_COMPARE;

  return (
    <section
      aria-labelledby="compare-title"
      className="flex flex-col gap-5 rounded-card bg-surface p-4 shadow-card ring-1 ring-border/60 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Scale aria-hidden="true" className="size-10 shrink-0 text-green" />
          <div>
            <h2 id="compare-title" tabIndex={-1} className="text-h3 font-bold outline-none">
              {t.title}
            </h2>
            <p className="text-small text-text">{t.text}</p>
          </div>
        </div>
        {params.compare.length > 0 && (
          <FocusLink
            href={href({ compare: [], show: false })}
            focusId="compare-title"
            className={buttonClasses({ variant: "outline", size: "md" })}
          >
            <Trash2 aria-hidden="true" />
            {t.clear}
          </FocusLink>
        )}
      </div>

      {workers === null ? (
        <ListError />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[17.5rem_minmax(0,1fr)] xl:items-start">
          <div className="flex flex-col gap-4 rounded-card bg-green-50 p-4">
            <h3 aria-live="polite" className="font-bold text-navy">
              {t.selected(count)}
            </h3>
            {count === 0 ? (
              <p className="text-small text-text">{t.none}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {workers.map((w) => (
                  <li key={w.workerId} className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="flex size-5 shrink-0 items-center justify-center rounded-sm bg-green text-white"
                    >
                      <Check className="size-3.5" />
                    </span>
                    <WorkerAvatar name={w.displayName} photo={w.photo} size="sm" className="ring-1 ring-green-100" />
                    <span className="min-w-0 flex-1 text-small break-words text-text">
                      {w.displayName} – {w.profession}
                    </span>
                    <FocusLink
                      href={removeHref(w.workerId)}
                      focusId="compare-title"
                      aria-label={t.removeOf(w.displayName)}
                      className={iconButtonClasses({ tone: "plain", size: "sm" })}
                    >
                      <X aria-hidden="true" />
                    </FocusLink>
                  </li>
                ))}
              </ul>
            )}
            {enough ? (
              <ButtonLink
                href={`${href({ show: true })}#comparison`}
                fullWidth
                leadingIcon={<ChartColumn aria-hidden="true" />}
              >
                {t.now}
              </ButtonLink>
            ) : (
              <>
                <Button
                  fullWidth
                  disabled
                  aria-describedby="compare-need-two"
                  leadingIcon={<ChartColumn aria-hidden="true" />}
                >
                  {t.now}
                </Button>
                <p id="compare-need-two" className="text-center text-small text-text">
                  {t.needTwo}
                </p>
              </>
            )}
          </div>

          {enough && params.show ? (
            <CompareTable workers={workers} removeHref={removeHref} />
          ) : (
            <div className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-card border border-dashed border-border p-6 text-center">
              <Scale aria-hidden="true" className="size-8 text-green" />
              <p className="text-text">{enough ? t.ready : t.prompt}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
