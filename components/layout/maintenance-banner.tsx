import { Alert } from "@/components/ui/alert";
import { Container } from "@/components/ui/container";
import { UI_TEXT } from "@/lib/constants";
import type { PublicSettings } from "@/lib/public-settings";
import { getPublicSettings } from "@/lib/services/public-settings";

/** Tells customers that new purchases are paused. Only a notice: the database refuses the payment. */
export async function MaintenanceBanner() {
  return <MaintenanceNotice settings={await getPublicSettings()} />;
}

export function MaintenanceNotice({ settings }: { settings: Pick<PublicSettings, "maintenanceOn" | "maintenanceMessage"> }) {
  if (!settings.maintenanceOn) return null;
  const t = UI_TEXT.maintenance;
  return (
    <Container className="pt-4">
      <Alert tone="warning" size="sm" title={t.title}>
        {settings.maintenanceMessage && <p className="break-words">{settings.maintenanceMessage}</p>}
        <p>{t.text}</p>
      </Alert>
    </Container>
  );
}
