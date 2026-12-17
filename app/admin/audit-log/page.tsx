import type { Metadata } from "next";
import { Suspense } from "react";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { AuditLog } from "@/components/admin/audit-log";
import { pageFromParam } from "@/lib/account";
import { readAuditFilters } from "@/lib/admin-activity";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { listAdminActivity, requireAdmin } from "@/lib/services/admin";

export const metadata: Metadata = { title: ADMIN_TEXT.auditLog.title };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Open to every admin role; the database returns only the areas each one may see. */
export default function AdminAuditLogPage({ searchParams }: Props) {
  const t = ADMIN_TEXT.auditLog;
  return (
    <>
      <div className="flex max-w-2xl flex-col gap-2">
        <h1 className="text-h2">{t.title}</h1>
        <p className="text-text">{t.text}</p>
      </div>
      <Suspense fallback={<div aria-busy="true" aria-label={ADMIN_TEXT.loading}><ListSkeleton rows={4} /></div>}>
        <AuditLogContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function AuditLogContent({ searchParams }: Props) {
  const [sp, { access }] = await Promise.all([searchParams, requireAdmin(ROUTES.adminAuditLog, null)]);
  const filters = readAuditFilters(sp);
  const result = await listAdminActivity(filters, pageFromParam(sp.page));
  if (!result) return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;
  return <AuditLog result={result} filters={filters} access={access} />;
}
