import type { AdminAccess } from "@/lib/admin-access";
import { describeActivity } from "@/lib/admin-activity";
import { relativeTime } from "@/lib/admin-dashboard";
import type { Alerts } from "@/lib/services/admin-settings";
import { ActivityIcon } from "./activity-icon";
import { AlertsMenu } from "./alerts-menu";

/** An admin's own alerts (spec 0016). null: they could not be read. */
export function AlertsBell({ alerts, access, now }: { alerts: Alerts | null; access: Pick<AdminAccess, "permissions">; now: Date }) {
  return (
    <AlertsMenu
      unread={alerts?.unread ?? 0}
      items={
        alerts &&
        alerts.items.map((e) => ({
          ...describeActivity(e, access),
          id: e.id,
          at: e.occurredAt,
          when: relativeTime(e.occurredAt, now),
          isNew: e.isNew,
          icon: <ActivityIcon event={e} />,
        }))
      }
    />
  );
}
