"use client";

import { RefreshCw } from "lucide-react";
import { FormAlert } from "@/components/forms/form-alert";
import { ADMIN_TEXT } from "@/lib/constants";
import { refreshPublicPages } from "@/lib/services/admin-settings-actions";
import { quickActionLook } from "./quick-action-look";
import { useSettingAction } from "./use-setting-action";

const t = ADMIN_TEXT.settings.quick;

export function RefreshPagesButton() {
  const { run, pending, error } = useSettingAction();
  return (
    <>
      <button type="button" disabled={pending} onClick={() => run(refreshPublicPages)} className={quickActionLook}>
        <RefreshCw aria-hidden="true" />
        {pending ? t.refreshing : t.refresh}
      </button>
      {error && <FormAlert tone="error" title={error} />}
    </>
  );
}
