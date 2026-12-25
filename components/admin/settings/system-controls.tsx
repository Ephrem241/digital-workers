"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { RefreshCw, RotateCcw } from "lucide-react";
import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { ADMIN_TEXT } from "@/lib/constants";
import { retryJob } from "@/lib/services/admin-settings-actions";
import { useSettingAction } from "./use-setting-action";

const t = ADMIN_TEXT.settings.system;

export function CheckAgainButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      size="md"
      loading={pending}
      leadingIcon={<RefreshCw aria-hidden="true" />}
      onClick={() => startTransition(() => router.refresh())}
    >
      {t.checkAgain}
    </Button>
  );
}

export function RetryJobButton({ id, name }: { id: number; name: string }) {
  const { run, pending, error } = useSettingAction();
  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="outline"
        size="sm"
        className="self-start"
        loading={pending}
        leadingIcon={<RotateCcw aria-hidden="true" />}
        aria-label={t.retryLabel(name)}
        onClick={() => run(() => retryJob(id))}
      >
        {t.retry}
      </Button>
      {error && <FormAlert tone="error" title={error} />}
    </div>
  );
}
