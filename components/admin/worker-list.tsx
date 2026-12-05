import Link from "next/link";
import { MapPin, Phone, PhoneOff, Pencil } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { AdminWorkerListItem } from "@/lib/admin";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { ListingBadge, VerificationBadge } from "./status-badges";

/**
 * Workers as cards rather than a table, so the list fits a 375px screen
 * without sideways scrolling. The whole name is the edit link.
 */
export function WorkerList({ workers }: { workers: readonly AdminWorkerListItem[] }) {
  const t = ADMIN_TEXT.workers;
  return (
    <ul className="flex flex-col gap-3">
      {workers.map((w) => (
        <li key={w.id}>
          <Card padding="md" className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Link
                href={ROUTES.adminWorker(w.id)}
                aria-label={t.edit(w.displayName)}
                className="inline-flex items-center gap-2 self-start font-semibold break-words text-navy underline-offset-4 hover:underline"
              >
                {w.displayName}
                <Pencil aria-hidden="true" className="size-4 shrink-0 text-muted" />
              </Link>
              <p className="text-small text-muted">
                {w.profession} · {w.categoryName} · {t.experience(w.yearsExperience)}
              </p>
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-muted">
                <span className="inline-flex items-center gap-1">
                  <MapPin aria-hidden="true" className="size-4" />
                  {w.location}
                </span>
                <span className="inline-flex items-center gap-1">
                  {w.hasPhone ? <Phone aria-hidden="true" className="size-4" /> : <PhoneOff aria-hidden="true" className="size-4" />}
                  {w.hasPhone ? t.phoneOnFile : t.noPhone}
                </span>
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2 md:flex-col md:items-end">
              <span className="font-bold text-navy tabular-nums">{formatEtb(w.unlockPriceSantim)}</span>
              <div className="flex flex-wrap gap-2">
                <VerificationBadge status={w.verificationStatus} />
                <ListingBadge listed={w.isListed} />
              </div>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
