import { BadgeCheck, Ban, CircleX, CreditCard, Download, FolderOpen, Headset, KeyRound, LogIn, LogOut, ServerCog, Settings, ShieldUser, Wrench, TriangleAlert, Undo2, UserRound, UsersRound } from "lucide-react";
import type { ActivityEvent } from "@/lib/admin-activity";

/** Decorative: the title beside it says what happened. */
export function ActivityIcon({ event }: { event: Pick<ActivityEvent, "area" | "kind" | "result"> }) {
  const look = "size-5 shrink-0";
  if (event.result === "failed") return <CircleX aria-hidden="true" className={`${look} text-error`} />;
  if (event.result === "denied") return <Ban aria-hidden="true" className={`${look} text-error`} />;
  switch (event.kind) {
    case "worker_verified":
      return <BadgeCheck aria-hidden="true" className={`${look} text-green`} />;
    case "worker_suspended":
    case "customer_disabled":
    case "admin_turned_off":
      return <Ban aria-hidden="true" className={`${look} text-error`} />;
    case "job_failed":
      return <CircleX aria-hidden="true" className={`${look} text-error`} />;
    case "maintenance_on":
    case "maintenance_off":
      return <Wrench aria-hidden="true" className={`${look} text-navy`} />;
    case "payment_needs_review":
      return <TriangleAlert aria-hidden="true" className={`${look} text-warning`} />;
    case "payment_failed":
      return <CircleX aria-hidden="true" className={`${look} text-error`} />;
    case "payments_exported":
    case "customers_exported":
    case "audit_exported":
      return <Download aria-hidden="true" className={`${look} text-navy`} />;
    case "admin_session_started":
      return <LogIn aria-hidden="true" className={`${look} text-green`} />;
    case "admin_session_left":
    case "admin_session_ended":
    case "admin_session_revoked":
      return <LogOut aria-hidden="true" className={`${look} text-navy`} />;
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
    case "support":
      return <Headset aria-hidden="true" className={`${look} text-green`} />;
    case "settings":
      return <Settings aria-hidden="true" className={`${look} text-navy`} />;
    case "system":
      return <ServerCog aria-hidden="true" className={`${look} text-navy`} />;
    case "role":
    case "security":
      return <ShieldUser aria-hidden="true" className={`${look} text-navy`} />;
  }
}
