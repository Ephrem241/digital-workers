import Link from "next/link";
import { ArrowRight, History, Tag } from "lucide-react";
import { PanelEmpty } from "@/components/admin/dashboard/panel";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import type { Page } from "@/lib/account";
import { formatDateTime } from "@/lib/admin-dashboard";
import type { PriceChange, PriceRules } from "@/lib/admin-settings";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { PriceRulesForm } from "./price-rules-form";
import { SettingsError, SettingsSection } from "./settings-frame";

const t = ADMIN_TEXT.settings.pricing;

export function PricingTab({
  rules,
  history,
  path = ROUTES.adminSettingsTab("pricing"),
}: {
  /** null when it could not be read. */
  rules: PriceRules | null;
  history: Page<PriceChange> | null;
  path?: string;
}) {
  return (
    <>
      <SettingsSection
        id="pricing-title"
        title={t.title}
        text={t.text}
        icon={<Tag />}
        action={
          <ButtonLink href={ROUTES.adminWorkers} variant="outline" size="md" trailingIcon={<ArrowRight aria-hidden="true" />}>
            {t.workers}
          </ButtonLink>
        }
      >
        {rules ? (
          <>
            {rules.outsideCount > 0 && (
              <Alert tone="warning" size="sm" title={t.outside(rules.outsideCount)}>
                {t.outsideText}
              </Alert>
            )}
            <PriceRulesForm rules={rules} titleId="pricing-title" />
            <p className="text-small text-text">{t.note}</p>
          </>
        ) : (
          <SettingsError />
        )}
      </SettingsSection>
      <SettingsSection id="history-title" title={t.historyTitle} text={t.historyText} icon={<History />}>
        {!history ? (
          <SettingsError />
        ) : history.items.length === 0 ? (
          <PanelEmpty>{t.empty}</PanelEmpty>
        ) : (
          <>
            <HistoryTable items={history.items} />
            <Pagination
              currentPage={history.page}
              totalPages={history.totalPages}
              hrefForPage={(p) => (p > 1 ? `${path}?page=${p}` : path)}
              className="self-center"
            />
          </>
        )}
      </SettingsSection>
    </>
  );
}

function HistoryTable({ items }: { items: readonly PriceChange[] }) {
  const th = "px-4 py-3 text-left font-semibold text-navy";
  return (
    <>
      <ul className="flex flex-col divide-y divide-border md:hidden">
        {items.map((c) => (
          <li key={c.id} className="flex flex-col gap-1 py-3 text-small first:pt-0 last:pb-0">
            <What change={c} />
            <Parts change={c} />
            <p className="text-text">
              {who(c)} · {formatDateTime(c.occurredAt)}
            </p>
          </li>
        ))}
      </ul>
      <table className="w-full table-fixed text-small max-md:hidden">
        <caption className="sr-only">{t.historyTitle}</caption>
        <thead className="bg-surface-muted">
          <tr>
            <th scope="col" className={`${th} w-[22%] rounded-l-control`}>{t.columns.when}</th>
            <th scope="col" className={th}>{t.columns.what}</th>
            <th scope="col" className={`${th} w-[32%]`}>{t.columns.change}</th>
            <th scope="col" className={`${th} w-[20%] rounded-r-control`}>{t.columns.who}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((c) => (
            <tr key={c.id} className="border-b border-border align-top last:border-0 [&>td]:px-4 [&>td]:py-3">
              <td className="text-text">
                <time dateTime={c.occurredAt}>{formatDateTime(c.occurredAt)}</time>
              </td>
              <td><What change={c} /></td>
              <td><Parts change={c} /></td>
              <td className="break-words text-navy">{who(c)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

const who = (c: PriceChange): string =>
  c.actor === null ? ADMIN_TEXT.activity.system : c.actor || ADMIN_TEXT.settings.admins.unnamed;
const money = (santim: number | null): string => (santim === null ? t.none : formatEtb(santim));

function What({ change: c }: { change: PriceChange }) {
  if (c.isRules) return <span className="font-semibold text-navy">{t.rules}</span>;
  if (!c.worker?.name) return <span className="text-text">{t.deletedWorker}</span>;
  return (
    <Link href={ROUTES.adminWorker(c.worker.id)} className="font-semibold break-words text-navy underline underline-offset-4 hover:text-green-700">
      {c.worker.name}
    </Link>
  );
}

function Parts({ change: c }: { change: PriceChange }) {
  return (
    <ul className="flex flex-col gap-0.5 text-text">
      {c.parts.map((p) => (
        <li key={p.field}>
          {c.isRules && `${t.parts[p.field]}: `}
          {money(p.from)}
          <span aria-hidden="true"> → </span>
          <span className="sr-only"> to </span>
          <span className="font-semibold text-navy">{money(p.to)}</span>
        </li>
      ))}
    </ul>
  );
}
