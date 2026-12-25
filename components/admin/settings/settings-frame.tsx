import Link from "next/link";
import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, CircleHelp, Settings } from "lucide-react";
import { ListError } from "@/components/account/list-states";
import { PanelTitle } from "@/components/admin/dashboard/panel";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { healthSummary, type Health, type SystemHealth } from "@/lib/admin-settings";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

/* Shared pieces of the Settings pages (spec 0016). */

const t = ADMIN_TEXT.settings;

export function SettingsHeading({ status }: { status?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
      <div className="flex min-w-0 items-center gap-4">
        <Settings aria-hidden="true" className="size-14 shrink-0 text-green max-sm:hidden" />
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-h1">{t.title}</h1>
          <p className="text-text">{t.text}</p>
        </div>
      </div>
      {status}
    </div>
  );
}

const HEALTH = {
  ok: { look: "border-green-100 bg-green-50", icon: <CircleCheck className="text-green" />, tone: "success" },
  problem: { look: "border-error-bright bg-error-50", icon: <CircleAlert className="text-error" />, tone: "error" },
  unknown: { look: "border-border bg-surface", icon: <CircleHelp className="text-muted" />, tone: "neutral" },
} as const;

/** Green only when every check passed. Opens the System tab. */
export function StatusPill({ health }: { health: SystemHealth }) {
  const { state, count } = healthSummary(health);
  const { look, icon } = HEALTH[state];
  return (
    <Link
      href={ROUTES.adminSettingsTab("system")}
      className={cn(
        "inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-control border px-4 text-small text-navy transition-shadow hover:shadow-md xl:self-auto [&_svg]:size-5 [&_svg]:shrink-0",
        look,
      )}
    >
      <span aria-hidden="true" className="contents">{icon}</span>
      <span>
        {t.status.label}{" "}
        <span className="font-semibold">
          {state === "ok" ? t.status.ok : state === "problem" ? t.status.problem(count) : t.status.unknown}
        </span>
      </span>
    </Link>
  );
}

export function HealthBadge({ state }: { state: Health }) {
  const { icon, tone } = HEALTH[state];
  return (
    <Badge tone={tone} icon={icon}>
      {t.system.states[state]}
    </Badge>
  );
}

/** A white card with a titled heading, a line of help and an optional action. */
export function SettingsSection({
  id,
  title,
  text,
  icon,
  action,
  compact = false,
  className,
  children,
}: {
  id: string;
  title: string;
  text?: string;
  /** Smaller heading and padding from xl up, for the narrow columns. */
  compact?: boolean;
  /** Decorative. */
  icon: ReactNode;
  action?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <Card
      role="region"
      aria-labelledby={id}
      className={cn(
        "flex min-w-0 flex-col gap-5",
        compact && "xl:gap-4 xl:p-4 xl:[&_h2]:gap-2 xl:[&_h2]:text-body xl:[&_h2]:font-bold xl:[&_h2_svg]:size-5",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <PanelTitle id={id} title={title} icon={icon} />
          {text && <p className="text-small text-text">{text}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

/** Label and value, or label and control, on one line. Put them in a <dl>. */
export function SettingRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
      <dt className="text-small text-text">{label}</dt>
      <dd className="min-w-0 text-small font-semibold break-words text-navy">{children}</dd>
    </div>
  );
}

export function SettingsError() {
  return <ListError title={ADMIN_TEXT.errors.loadTitle} text={ADMIN_TEXT.errors.loadText} />;
}

/** Placeholder shaped like a tab: one wide card and one below. */
export function SettingsSkeleton() {
  return (
    <div role="status" aria-label={ADMIN_TEXT.loading} className="flex animate-pulse flex-col gap-5 motion-reduce:animate-none">
      <div className="h-80 rounded-card bg-surface-muted" />
      <div className="h-56 rounded-card bg-surface-muted" />
    </div>
  );
}
