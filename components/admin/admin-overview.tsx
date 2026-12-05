import Link from "next/link";
import { ArrowRight, BadgeCheck, Clock, Eye, FolderOpen, Plus, UserRound, UsersRound } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconCircle } from "@/components/ui/icon-circle";
import { formatAccountDate } from "@/lib/account";
import type { AdminStats } from "@/lib/admin";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { ListingBadge, PaymentBadge, VerificationBadge } from "./status-badges";

/** Counts and recent activity. Every number comes from the database (admin_stats). */
export function AdminOverview({ stats }: { stats: AdminStats }) {
  const t = ADMIN_TEXT.overview;
  const tiles = [
    { label: t.stats.totalWorkers, value: stats.totalWorkers, icon: <UsersRound />, href: ROUTES.adminWorkers },
    { label: t.stats.listedWorkers, value: stats.listedWorkers, icon: <Eye />, href: `${ROUTES.adminWorkers}?status=listed` },
    { label: t.stats.verifiedWorkers, value: stats.verifiedWorkers, icon: <BadgeCheck />, href: `${ROUTES.adminWorkers}?status=verified` },
    { label: t.stats.pendingWorkers, value: stats.pendingWorkers, icon: <Clock />, href: `${ROUTES.adminWorkers}?status=pending` },
    { label: t.stats.activeCategories, value: stats.activeCategories, icon: <FolderOpen />, href: ROUTES.adminCategories },
    { label: t.stats.totalCustomers, value: stats.totalCustomers, icon: <UserRound />, href: ROUTES.adminCustomers },
  ];

  return (
    <div className="flex flex-col gap-8">
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((tile) => {
          const body = (
            <>
              <IconCircle tone="navy">{tile.icon}</IconCircle>
              <div className="flex min-w-0 flex-col">
                <span className="text-h3 font-bold text-navy tabular-nums">{tile.value.toLocaleString("en-US")}</span>
                <span className="text-small text-muted">{tile.label}</span>
              </div>
            </>
          );
          return (
            <li key={tile.label}>
              {tile.href ? (
                <Link
                  href={tile.href}
                  className="flex h-full items-center gap-4 rounded-card border border-border bg-surface p-4 shadow-sm transition-colors hover:border-green sm:p-5"
                >
                  {body}
                </Link>
              ) : (
                <div className="flex h-full items-center gap-4 rounded-card border border-border bg-surface p-4 shadow-sm sm:p-5">
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-4" role="region" aria-labelledby="recent-workers-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="recent-workers-title" className="text-h4">
              {t.recentWorkers}
            </h2>
            <ButtonLink href={ROUTES.adminNewWorker} variant="outline" size="sm" leadingIcon={<Plus aria-hidden="true" className="size-4" />}>
              {t.addWorker}
            </ButtonLink>
          </div>
          {stats.recentWorkers.length === 0 ? (
            <p className="text-small text-muted">{t.noWorkers}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {stats.recentWorkers.map((w) => (
                <li key={w.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <Link
                      href={ROUTES.adminWorker(w.id)}
                      className="font-semibold break-words text-navy underline-offset-4 hover:underline"
                    >
                      {w.displayName}
                    </Link>
                    <p className="text-small text-muted">
                      {w.profession} · {formatAccountDate(w.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <VerificationBadge status={w.verificationStatus} />
                    <ListingBadge listed={w.isListed} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          {stats.recentWorkers.length > 0 && (
            <Link
              href={ROUTES.adminWorkers}
              className="inline-flex min-h-11 items-center gap-1.5 self-start text-small font-semibold text-green underline-offset-4 hover:underline"
            >
              {t.viewAll}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          )}
        </Card>

        <Card className="flex flex-col gap-4" role="region" aria-labelledby="recent-payments-title">
          <h2 id="recent-payments-title" className="text-h4">
            {t.recentPayments}
          </h2>
          {stats.recentPayments.length === 0 ? (
            <p className="text-small text-muted">{t.noPayments}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {stats.recentPayments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <Link
                      href={ROUTES.adminPayment(p.id)}
                      aria-label={t.viewPayment(p.workerName ?? t.deletedWorker)}
                      className="font-semibold break-words text-navy underline-offset-4 hover:underline"
                    >
                      {p.workerName ?? t.deletedWorker}
                    </Link>
                    <p className="text-small text-muted">{formatAccountDate(p.createdAt)}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className="font-bold text-navy tabular-nums">
                      {Number.isSafeInteger(p.amountSantim) && p.amountSantim >= 0 ? formatEtb(p.amountSantim) : "—"}
                    </span>
                    <PaymentBadge status={p.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          {stats.recentPayments.length > 0 && (
            <Link
              href={ROUTES.adminPayments}
              className="inline-flex min-h-11 items-center gap-1.5 self-start text-small font-semibold text-green underline-offset-4 hover:underline"
            >
              {t.viewAllPayments}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          )}
        </Card>
      </div>
    </div>
  );
}
