import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ListError, ListSkeleton } from "@/components/account/list-states";
import { AuditEventDetail } from "@/components/admin/audit/audit-event";
import { BackToAuditLog } from "@/components/admin/back-link";
import { isEventId } from "@/lib/admin-audit";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { requireAdmin } from "@/lib/services/admin";
import { getAuditEvent } from "@/lib/services/admin-audit";

export const metadata: Metadata = { title: ADMIN_TEXT.auditLog.detailTitle };

type Props = { params: Promise<{ id: string }> };

export default function AdminAuditEventPage({ params }: Props) {
  return (
    <>
      <BackToAuditLog />
      <Suspense fallback={<div role="status" aria-label={ADMIN_TEXT.loading}><ListSkeleton rows={3} /></div>}>
        {params.then(({ id }) => (
          <EventContent id={id} />
        ))}
      </Suspense>
    </>
  );
}

async function EventContent({ id }: { id: string }) {
  if (!isEventId(id)) notFound();
  const [{ access }, detail] = await Promise.all([requireAdmin(ROUTES.adminAuditEvent(Number(id)), null), getAuditEvent(id)]);
  if (detail === null) notFound();
  if (detail === "error") return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;
  return <AuditEventDetail detail={detail} access={access} />;
}
