"use client";

import { Check } from "lucide-react";
import { useSettingAction } from "@/components/admin/settings/use-setting-action";
import { Button } from "@/components/ui/button";
import { ADMIN_TEXT } from "@/lib/constants";
import { markAllNotifications } from "@/lib/services/admin-notification-actions";

/** `newestId`: the newest one on the page, so one that arrives meanwhile stays unread. */
export function MarkAllButton({ newestId, unread }: { newestId: number | null; unread: number }) {
  const { run, pending, error } = useSettingAction();
  return (
    <div className="flex flex-col gap-1">
      <Button
        variant="ghost"
        size="md"
        loading={pending}
        disabled={unread === 0 || newestId === null}
        onClick={() => newestId !== null && run(() => markAllNotifications(newestId, null))}
        leadingIcon={<Check aria-hidden="true" className="text-green" />}
        className="border border-border bg-surface text-small shadow-sm"
      >
        {ADMIN_TEXT.notifications.markAll}
      </Button>
      {error && <p role="alert" className="text-small text-error">{error}</p>}
    </div>
  );
}
