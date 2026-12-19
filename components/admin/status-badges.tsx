import type { ReactNode } from "react";
import { Ban, CircleCheck, CirclePause, CircleX, Clock, Eye, FileText, TriangleAlert, Undo2 } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { ADMIN_TEXT } from "@/lib/constants";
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

export function ListingBadge({ listed }: { listed: boolean }) {
  return listed ? (
    <Badge tone="info" icon={<Eye />}>
      {ADMIN_TEXT.listing.listed}
    </Badge>
  ) : (
    <Badge tone="neutral" icon={<FileText />}>
      {ADMIN_TEXT.listing.hidden}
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

export function PaymentBadge({ status }: { status: string }) {
  const style = PAYMENT[status] ?? { tone: "neutral" as const, icon: <Clock /> };
  return (
    <Badge tone={style.tone} icon={style.icon}>
      {ADMIN_TEXT.paymentStatuses[status] ?? status}
    </Badge>
  );
}
