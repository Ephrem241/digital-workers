"use client";

import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, ArrowRight } from "lucide-react";
import { useSettingAction } from "@/components/admin/settings/use-setting-action";
import { FormAlert } from "@/components/forms/form-alert";
import { Button, ButtonLink } from "@/components/ui/button";
import { ADMIN_TEXT } from "@/lib/constants";
import { archiveNotification, markNotification } from "@/lib/services/admin-notification-actions";

const t = ADMIN_TEXT.notifications.detail;

export function DetailActions({
  id,
  archived,
  read,
  action,
  closeHref,
}: {
  id: number;
  archived: boolean;
  read: boolean;
  /** null: the record is gone, or this role may not open it. */
  action: { label: string; href: string } | null;
  closeHref: string;
}) {
  const router = useRouter();
  const { run, pending, error } = useSettingAction();
  return (
    <div className="flex flex-col gap-2">
      {error && <FormAlert tone="error" title={error} />}
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        {action && (
          <ButtonLink href={action.href} size="md" trailingIcon={<ArrowRight aria-hidden="true" />}>
            {action.label}
          </ButtonLink>
        )}
        <Button
          variant="outline"
          size="md"
          disabled={pending}
          leadingIcon={archived ? <ArchiveRestore aria-hidden="true" /> : <Archive aria-hidden="true" />}
          onClick={() => run(() => archiveNotification(id, !archived), () => router.replace(closeHref, { scroll: false }))}
        >
          {archived ? t.restore : t.archive}
        </Button>
      </div>
      {read && (
        <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => markNotification(id, false))} className="self-center">
          {t.markUnread}
        </Button>
      )}
    </div>
  );
}
