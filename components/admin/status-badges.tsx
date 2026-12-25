import type { ReactNode } from "react";
import { Ban, CircleCheck, CirclePause, CircleX, Clock, Eye, EyeOff, FileText, FlaskConical, TriangleAlert, Undo2 } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { PublishState } from "@/lib/admin-workers";
import { ADMIN_TEXT } from "@/lib/constants";
import type { AuditResult } from "@/lib/admin-audit";
import type { VerificationStatus } from "@/types";

/* Status is always a text label with an icon, never colour alone. */

const VERIFICATION: Record<VerificationStatus, { tone: BadgeTone; icon: ReactNode }> = {
  pending: { tone: "warning", icon: <Clock /> },
  verified: { tone: "success", icon: <CircleCheck /> },
  rejected: { tone: "error", icon: <CircleX /> },
  suspended: { tone: "error", icon: <CirclePause /> },
};

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const style = VERIFICATION[status];
  return (
    <Badge tone={style.tone} icon={style.icon}>
      {ADMIN_TEXT.verification[status]}
    </Badge>
  );
}

const AUDIT_RESULT: Record<AuditResult, { tone: BadgeTone; icon: ReactNode }> = {
  success: { tone: "success", icon: <CircleCheck /> },
  failed: { tone: "error", icon: <CircleX /> },
  denied: { tone: "warning", icon: <Ban /> },
};

/** How an audited action ended (spec 0017). */
export function AuditResultBadge({ result }: { result: AuditResult }) {
  const style = AUDIT_RESULT[result];
  return (
    <Badge tone={style.tone} icon={style.icon}>
      {ADMIN_TEXT.auditLog.results[result]}
    </Badge>
  );
}

const PUBLISH: Record<PublishState, { tone: BadgeTone; icon: ReactNode }> = {
  published: { tone: "info", icon: <Eye /> },
  unpublished: { tone: "neutral", icon: <EyeOff /> },
  draft: { tone: "neutral", icon: <FileText /> },
};

/** Draft (never published), Unpublished (published before) or Published (spec 0012). */
export function PublishBadge({ state }: { state: PublishState }) {
  const style = PUBLISH[state];
  return (
    <Badge tone={style.tone} icon={style.icon}>
      {ADMIN_TEXT.form.publishState[state]}
    </Badge>
  );
}

export function AccountStatusBadge({ disabled }: { disabled: boolean }) {
  return disabled ? (
    <Badge tone="error" icon={<Ban />}>
      {ADMIN_TEXT.customers.statuses.disabled}
    </Badge>
  ) : (
    <Badge tone="success" icon={<CircleCheck />}>
      {ADMIN_TEXT.customers.statuses.active}
    </Badge>
  );
}

const PAYMENT: Record<string, { tone: BadgeTone; icon: ReactNode }> = {
  pending: { tone: "warning", icon: <Clock /> },
  succeeded: { tone: "success", icon: <CircleCheck /> },
  failed: { tone: "error", icon: <CircleX /> },
  cancelled: { tone: "neutral", icon: <Ban /> },
  refunded: { tone: "info", icon: <Undo2 /> },
};

/** A verified payment an admin has to look at (payments.issue). */
export function NeedsReviewBadge() {
  return (
    <Badge tone="warning" icon={<TriangleAlert />}>
      {ADMIN_TEXT.payments.needsReview}
    </Badge>
  );
}

/** A test payment: no real money. */
export function TestModeBadge() {
  return (
    <Badge tone="neutral" icon={<FlaskConical />}>
      {ADMIN_TEXT.payments.test}
    </Badge>
  );
}

export function PaymentBadge({ status }: { status: string }) {
  const style = PAYMENT[status] ?? { tone: "neutral" as const, icon: <Clock /> };
  return (
    <Badge tone={style.tone} icon={style.icon}>
      {ADMIN_TEXT.paymentStatuses[status] ?? status}
    </Badge>
  );
}
