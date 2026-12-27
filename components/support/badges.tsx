import type { ReactNode } from "react";
import { Ban, CircleCheck, CircleDot, Hourglass, Loader } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { SUPPORT_TEXT } from "@/lib/constants";
import type { TicketPriority, TicketStatus } from "@/lib/support";
import { cn } from "@/lib/utils";

/* A badge always has a word, never colour alone. */

const STATUS: Record<TicketStatus, { tone: BadgeTone; icon: ReactNode; className?: string }> = {
  open: { tone: "info", icon: <CircleDot />, className: "bg-info-50!" },
  in_progress: { tone: "success", icon: <Loader />, className: "bg-green-50!" },
  pending_customer: { tone: "warning", icon: <Hourglass /> },
  resolved: { tone: "success", icon: <CircleCheck />, className: "bg-green-50!" },
  // Muted text on this tint is under 4.5:1.
  closed: { tone: "neutral", icon: <Ban />, className: "text-text!" },
};

/** `view`: customers read "Waiting for You"; the admin list has the short word. `plain`: no icon, for the narrow table. */
export function TicketStatusBadge({ status, view, plain = false }: { status: TicketStatus; view: "customer" | "admin"; plain?: boolean }) {
  const { tone, icon, className } = STATUS[status];
  const words = view === "customer" ? SUPPORT_TEXT.customer.statuses : SUPPORT_TEXT.admin.statusShort;
  return (
    <Badge tone={tone} icon={!plain && icon} className={cn("whitespace-nowrap", plain && "px-2!", className)}>
      {words[status]}
    </Badge>
  );
}

const PRIORITY: Record<TicketPriority, { tone: BadgeTone; className?: string }> = {
  high: { tone: "error" },
  medium: { tone: "warning" },
  low: { tone: "info", className: "bg-info-50!" },
};

/** `long` says "High Priority", for where no heading says what it is. */
export function TicketPriorityBadge({ priority, long = false, plain = false }: { priority: TicketPriority; long?: boolean; plain?: boolean }) {
  const { tone, className } = PRIORITY[priority];
  return (
    <Badge tone={tone} className={cn("whitespace-nowrap", plain && "px-2!", className)}>
      {(long ? SUPPORT_TEXT.admin.detail.priorityBadge : SUPPORT_TEXT.priorities)[priority]}
    </Badge>
  );
}
