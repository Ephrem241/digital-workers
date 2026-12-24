import { BadgeCheck, Ban, CircleX, CreditCard, Download, FolderOpen, KeyRound, ShieldUser, TriangleAlert, Undo2, UserRound, UsersRound } from "lucide-react";
import type { ActivityEvent } from "@/lib/admin-activity";

/** Decorative: the title beside it says what happened. */
export function ActivityIcon({ event }: { event: Pick<ActivityEvent, "area" | "kind"> }) {
  const look = "size-5 shrink-0";
  switch (event.kind) {
    case "worker_verified":
      return <BadgeCheck aria-hidden="true" className={`${look} text-green`} />;
    case "worker_suspended":
    case "customer_disabled":
      return <Ban aria-hidden="true" className={`${look} text-error`} />;
    case "payment_needs_review":
      return <TriangleAlert aria-hidden="true" className={`${look} text-warning`} />;
    case "payment_failed":
      return <CircleX aria-hidden="true" className={`${look} text-error`} />;
    case "payments_exported":
      return <Download aria-hidden="true" className={`${look} text-navy`} />;
    case "refund_recorded":
      return <Undo2 aria-hidden="true" className={`${look} text-navy`} />;
  }
  switch (event.area) {
    case "worker":
      return <UsersRound aria-hidden="true" className={`${look} text-green`} />;
    case "category":
      return <FolderOpen aria-hidden="true" className={`${look} text-green`} />;
    case "customer":
      return <UserRound aria-hidden="true" className={`${look} text-info`} />;
    case "purchase":
      return <KeyRound aria-hidden="true" className={`${look} text-green`} />;
    case "finance":
      return <CreditCard aria-hidden="true" className={`${look} text-navy`} />;
    case "role":
      return <ShieldUser aria-hidden="true" className={`${look} text-navy`} />;
  }
}
