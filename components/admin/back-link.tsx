import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ADMIN_TEXT, ROUTES, SUPPORT_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

/** `boxed` puts the arrow in a white square, as on the Add New Worker design. */
function BackLink({ href, label, boxed = false }: { href: string; label: string; boxed?: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-h-11 items-center self-start text-small font-semibold text-navy underline-offset-4 hover:underline",
        boxed ? "gap-3" : "gap-1.5",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          boxed &&
            "inline-flex h-9 w-11 items-center justify-center rounded-control border border-border bg-surface shadow-sm",
        )}
      >
        <ArrowLeft className="size-4" />
      </span>
      {label}
    </Link>
  );
}

export function BackToWorkers() {
  return <BackLink href={ROUTES.adminWorkers} label={ADMIN_TEXT.workers.back} boxed />;
}

export function BackToWorker({ id }: { id: string }) {
  return <BackLink href={ROUTES.adminWorker(id)} label={ADMIN_TEXT.preview.back} boxed />;
}

export function BackToCustomers() {
  return <BackLink href={ROUTES.adminCustomers} label={ADMIN_TEXT.customers.back} />;
}

export function BackToPayments() {
  return <BackLink href={ROUTES.adminPayments} label={ADMIN_TEXT.payments.back} />;
}

export function BackToAuditLog() {
  return <BackLink href={ROUTES.adminAuditLog} label={ADMIN_TEXT.auditLog.back} />;
}

export function BackToSupport() {
  return <BackLink href={ROUTES.adminSupport} label={SUPPORT_TEXT.admin.detail.back} />;
}

export function BackToReports() {
  return <BackLink href={ROUTES.adminReports} label={ADMIN_TEXT.reports.history.back} />;
}
