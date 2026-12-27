import type { ReactNode } from "react";
import {
  Ban, Bell, CircleAlert, CircleX, CreditCard, Flame, Headset, Info, KeyRound, Settings, ShieldCheck, ShieldUser, TriangleAlert, Undo2,
  UserRound, UsersRound, Wrench,
} from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { NotificationCategory, NotificationPriority } from "@/lib/admin-notifications";
import { ADMIN_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

const t = ADMIN_TEXT.notifications;

type Look = { icon: ReactNode; tint: string; dot: string };

const CATEGORY: Record<NotificationCategory, Look> = {
  workers: { icon: <UsersRound />, tint: "bg-green-50 text-green", dot: "bg-green" },
  payments: { icon: <CreditCard />, tint: "bg-navy-50 text-navy", dot: "bg-info" },
  customers: { icon: <UserRound />, tint: "bg-info-50 text-info", dot: "bg-info" },
  support: { icon: <Headset />, tint: "bg-green-50 text-green", dot: "bg-green" },
  system: { icon: <Settings />, tint: "bg-surface-muted text-navy", dot: "bg-navy" },
  security: { icon: <CircleAlert />, tint: "bg-error-50 text-error", dot: "bg-error" },
};

const WARNING = { tint: "bg-warning-50 text-warning", dot: "bg-warning" };
const ERROR = { tint: "bg-error-50 text-error", dot: "bg-error" };

/** What differs from the look of the category. */
const KIND: Record<string, Partial<Look>> = {
  worker_verified: { icon: <ShieldCheck /> },
  worker_restored: { icon: <ShieldCheck /> },
  worker_rejected: { icon: <CircleX />, ...ERROR },
  worker_suspended: { icon: <Ban />, ...ERROR },
  payment_failed: { icon: <TriangleAlert />, ...WARNING },
  payment_needs_review: { icon: <TriangleAlert />, ...WARNING },
  refund_recorded: { icon: <Undo2 /> },
  contact_purchased: { icon: <KeyRound /> },
  job_failed: { icon: <CircleX />, ...ERROR },
  maintenance_on: { icon: <Wrench />, ...WARNING },
  maintenance_off: { icon: <Wrench /> },
  admin_turned_off: { icon: <ShieldUser /> },
};

type Subject = { kind: string; category: NotificationCategory };
const lookOf = ({ kind, category }: Subject): Look => ({ ...CATEGORY[category], ...(Object.hasOwn(KIND, kind) ? KIND[kind] : {}) });

/** Decorative: the title beside it says what happened. */
export function NotificationIcon({ size = "md", className, ...subject }: Subject & { size?: "sm" | "md" | "lg"; className?: string }) {
  const { icon, tint } = lookOf(subject);
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full",
        size === "sm" ? "size-9 [&_svg]:size-5" : size === "md" ? "size-11 sm:size-15 [&_svg]:size-6 sm:[&_svg]:size-7.5" : "size-16 sm:size-20 [&_svg]:size-9 sm:[&_svg]:size-10",
        tint,
        className,
      )}
    >
      {icon}
    </span>
  );
}

/** Coloured while unread. The hidden word "Unread" says the same. */
export function UnreadDot({ read, ...subject }: Subject & { read: boolean }) {
  return <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", read ? "bg-transparent" : lookOf(subject).dot)} />;
}

const PRIORITY: Record<NotificationPriority, { tone: BadgeTone; icon: ReactNode }> = {
  critical: { tone: "error", icon: <CircleAlert /> },
  high: { tone: "warning", icon: <Flame /> },
  normal: { tone: "info", icon: <Bell /> },
  info: { tone: "neutral", icon: <Info /> },
};

export function PriorityBadge({ priority, long = false }: { priority: NotificationPriority; long?: boolean }) {
  const { tone, icon } = PRIORITY[priority];
  return (
    // Muted text on this tint is under 4.5:1.
    <Badge tone={tone} icon={icon} className={tone === "neutral" ? "text-text" : undefined}>
      {(long ? t.priorityLabel : t.priorities)[priority]}
    </Badge>
  );
}
