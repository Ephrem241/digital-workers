"use client";

import { useActionState } from "react";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { ADMIN_TEXT } from "@/lib/constants";
import { requestPaymentCheck } from "@/lib/services/admin-actions";
import { FormMessage, initialAdminState, SubmitButton } from "../form-bits";
import { withToast } from "../with-toast";

/** Ask the provider about a pending payment. Its answer decides the status, never this button. */
export function CheckPaymentForm({ paymentId, enabled }: { paymentId: string; enabled: boolean }) {
  const [state, action, pending] = useActionState(withToast(requestPaymentCheck, useToast()), initialAdminState);
  const t = ADMIN_TEXT.payments.checkNow;
  return (
    <Card className="flex flex-col gap-4" role="region" aria-labelledby="check-title">
      <div className="flex flex-col gap-1">
        <h2 id="check-title" className="text-h4">
          {t.title}
        </h2>
        <p className="text-small text-muted">{enabled ? t.text : t.off}</p>
      </div>
      {enabled && (
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="paymentId" value={paymentId} />
          {state.status === "error" && <FormMessage state={state} />}
          <SubmitButton pending={pending} pendingLabel={t.pending} variant="navy" className="self-start">
            {t.submit}
          </SubmitButton>
        </form>
      )}
    </Card>
  );
}
