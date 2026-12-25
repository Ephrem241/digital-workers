import type { ReactNode } from "react";
import { BadgeCheck, CircleCheck, ExternalLink, Eye, EyeOff, Pencil } from "lucide-react";
import { CategoryIcon } from "@/components/categories/category-icon";
import { FormAlert } from "@/components/forms/form-alert";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatAccountDate } from "@/lib/account";
import type { AdminWorkerDetail } from "@/lib/admin";
import { publishState, workerCode, type WorkerHistoryEntry } from "@/lib/admin-workers";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { PublishBadge, VerificationBadge } from "../status-badges";
import { AdminPhoto, PrivatePhotos } from "./private-photos";
import { DeletePanel, ReviewPanel, StatusPanel } from "./worker-panels";

const t = ADMIN_TEXT.worker;

type Visibility = keyof typeof t.visibility;

/** Why customers can or cannot see this profile. The same rule as the public view in the database. */
function visibility(w: AdminWorkerDetail, categoryActive: boolean): Visibility {
  if (w.verificationStatus === "suspended" || w.verificationStatus === "rejected") return w.verificationStatus;
  if (!w.isListed) return "draft";
  if (w.verificationStatus === "pending") return "pending";
  return categoryActive ? "live" : "categoryInactive";
}

/** Everything an admin sees about one worker (spec 0011). Private data stays on this page. */
export function WorkerDetail({
  worker: w,
  history,
  categoryActive,
}: {
  worker: AdminWorkerDetail;
  /** null when it could not be loaded. */
  history: readonly WorkerHistoryEntry[] | null;
  categoryActive: boolean;
}) {
  const seen = visibility(w, categoryActive);
  const ref = { id: w.id, name: w.displayName, status: w.verificationStatus };
  return (
    <>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="flex items-center gap-2 text-h1">
            <span className="min-w-0 break-words">{w.displayName}</span>
            {w.verificationStatus === "verified" && (
              <BadgeCheck aria-hidden="true" className="size-8 shrink-0 fill-green text-white" />
            )}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-small text-text">
            <span>{ADMIN_TEXT.workers.code(workerCode(w.workerNumber))}</span>
            <VerificationBadge status={w.verificationStatus} />
            <PublishBadge state={publishState(w)} />
          </div>
          <p className="flex items-start gap-2 text-small text-text">
            {seen === "live" ? (
              <Eye aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-green" />
            ) : (
              <EyeOff aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted" />
            )}
            {t.visibility[seen]}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-3">
          {seen === "live" && (
            <ButtonLink href={ROUTES.worker(w.id)} variant="outline" size="md" leadingIcon={<ExternalLink aria-hidden="true" />}>
              {t.publicProfile}
            </ButtonLink>
          )}
          <ButtonLink
            href={ROUTES.adminWorkerPreview(w.id)}
            target="_blank"
            rel="noopener"
            variant="outline"
            size="md"
            leadingIcon={<Eye aria-hidden="true" />}
          >
            {t.preview}
            <span className="sr-only"> {t.newTab}</span>
          </ButtonLink>
          <ButtonLink href={ROUTES.adminEditWorker(w.id)} size="md" leadingIcon={<Pencil aria-hidden="true" />}>
            {t.edit}
          </ButtonLink>
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel id="photos" title={t.photos}>
            {w.photos.length === 0 ? (
              <p className="text-small text-muted">{ADMIN_TEXT.photo.none}</p>
            ) : (
              <PrivatePhotos photoIds={w.photos.map((p) => p.id)}>
                <ul className="flex flex-wrap gap-4">
                  {w.photos.map((p, i) => (
                    <li key={p.id} className="flex flex-col items-center gap-1.5">
                      <AdminPhoto
                        name={w.displayName}
                        alt={ADMIN_TEXT.photo.alt(w.displayName, i + 1)}
                        photoId={p.id}
                        sizes="160px"
                        className={cn("rounded-control text-h3", p.isMain ? "size-36 sm:size-40" : "size-28")}
                      />
                      {p.isMain && <span className="text-caption font-semibold text-navy">{ADMIN_TEXT.photo.main}</span>}
                    </li>
                  ))}
                </ul>
              </PrivatePhotos>
            )}
          </Panel>

          <Panel id="details" title={t.details}>
            <Facts
              rows={[
                [
                  t.category,
                  <span key="category" className="inline-flex items-center gap-2">
                    <CategoryIcon slug={w.categorySlug} className="size-4 shrink-0 text-green" />
                    {w.categoryName}
                    {w.subcategoryName && ` / ${w.subcategoryName}`}
                  </span>,
                ],
                [t.profession, w.profession],
                [t.specialization, w.specialization],
                [t.experience, ADMIN_TEXT.workers.experience(w.yearsExperience)],
                [t.city, w.location],
                [t.availability, ADMIN_TEXT.availability[w.availability]],
                [t.price, formatEtb(w.unlockPriceSantim)],
                [t.skills, <Items key="skills" items={w.skills} />],
                [t.languages, <Items key="languages" items={w.languages} />],
              ]}
            />
            <div className="flex flex-col gap-1">
              <h3 className="text-small font-medium text-muted">{t.description}</h3>
              <p className="max-w-prose break-words whitespace-pre-line text-text">{w.bio || t.none}</p>
            </div>
          </Panel>

          <Panel id="private" title={t.private} text={t.privateText}>
            <Facts
              rows={[
                [t.fullName, w.fullName],
                [t.phone, w.phoneE164],
                [t.email, w.email],
                [t.area, w.area],
                [t.neighborhood, w.neighborhood],
                [t.consent, w.consentRecordedAt ? t.consentOn(formatAccountDate(w.consentRecordedAt)) : t.consentOff],
                [t.added, formatAccountDate(w.createdAt)],
                [t.updated, formatAccountDate(w.updatedAt)],
              ]}
            />
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          {w.purchaseCount > 0 && <FormAlert tone="info" title={ADMIN_TEXT.workers.purchases(w.purchaseCount)} />}
          <ReviewPanel key={w.verificationStatus} worker={ref} suspendedFrom={w.suspendedFrom} />
          <StatusPanel worker={ref} isListed={w.isListed} unlockPriceSantim={w.unlockPriceSantim} />
          <Panel id="history" title={t.history}>
            <History entries={history} />
          </Panel>
          <DeletePanel worker={ref} purchaseCount={w.purchaseCount} />
        </div>
      </div>
    </>
  );
}

function Panel({ id, title, text, children }: { id: string; title: string; text?: string; children: ReactNode }) {
  return (
    <Card padding="md" role="region" aria-labelledby={`${id}-title`} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-title`} className="text-h4">
          {title}
        </h2>
        {text && <p className="text-small text-muted">{text}</p>}
      </div>
      {children}
    </Card>
  );
}

function Facts({ rows }: { rows: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="flex min-w-0 flex-col gap-1">
          <dt className="text-small font-medium text-muted">{label}</dt>
          <dd className="font-semibold break-words text-navy">
            {value || <span className="font-normal text-muted">{t.none}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Items({ items }: { items: readonly string[] }) {
  if (items.length === 0) return <span className="font-normal text-muted">{t.none}</span>;
  return (
    <span className="flex flex-wrap gap-2">
      {items.map((item) => (
        <span key={item} className="rounded-full bg-navy-50 px-3 py-1 text-small font-semibold break-words">
          {item}
        </span>
      ))}
    </span>
  );
}

function History({ entries }: { entries: readonly WorkerHistoryEntry[] | null }) {
  if (!entries) return <p className="text-small text-error">{t.historyError}</p>;
  if (entries.length === 0) return <p className="text-small text-muted">{t.historyEmpty}</p>;
  const label = ADMIN_TEXT.verification;
  return (
    <ol className="flex flex-col gap-4">
      {entries.map((e) => (
        <li key={e.id} className="flex flex-col gap-1 border-l-2 border-border pl-4 text-small">
          <p className="font-semibold text-navy">
            {e.oldStatus ? t.historyMove(label[e.oldStatus], label[e.newStatus]) : label[e.newStatus]}
          </p>
          {e.checks.length > 0 && (
            <p className="flex flex-wrap gap-x-3 gap-y-1">
              {e.checks.map((c) => (
                <span key={c} className="inline-flex items-center gap-1">
                  <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-green" />
                  {ADMIN_TEXT.checksDone[c]}
                </span>
              ))}
            </p>
          )}
          {e.note && <p className="break-words whitespace-pre-line">{e.note}</p>}
          <p className="text-caption text-muted">
            {t.historyBy(e.actorName ?? t.unknownAdmin, formatAccountDate(e.createdAt))}
          </p>
        </li>
      ))}
    </ol>
  );
}
