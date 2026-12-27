import type { ReactNode } from "react";
import { Bell, Settings } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";

const t = ADMIN_TEXT.notifications;

/** `markAll` streams in: it depends on what is unread. */
export function NotificationsHeading({ markAll }: { markAll?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 items-center gap-5">
        <Bell aria-hidden="true" className="size-14 shrink-0 text-green max-sm:hidden" />
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-h1">{t.title}</h1>
          <p className="text-text">{t.text}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {markAll}
        <ButtonLink
          href={ROUTES.adminSettingsTab("notifications")}
          aria-label={t.openPreferences}
          variant="ghost"
          size="md"
          className="size-11 border border-border bg-surface px-0 shadow-sm"
        >
          <Settings aria-hidden="true" />
        </ButtonLink>
      </div>
    </div>
  );
}
