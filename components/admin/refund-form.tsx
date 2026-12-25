"use client";

import { useActionState } from "react";
import { useToast } from "@/components/ui/toast";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { REFUND_REASON_MAX, REFUND_REFERENCE_MAX } from "@/lib/admin-payments";
import { ADMIN_TEXT } from "@/lib/constants";
import { recordRefund } from "@/lib/services/admin-actions";
import { withToast } from "./with-toast";
import { Checkbox, FormMessage, initialAdminState, SubmitButton, Textarea, useFocusFirstError } from "./form-bits";

/**
 * Record a refund of a paid payment. The server action checks the admin; the
 * database takes the amount from the payment and enforces "remove access".
 * No money is sent from here: no payment provider is connected yet.
 * The amount is formatted on the server and passed in as text, for display.
 */
export function RefundForm({ paymentId, amount }: { paymentId: string; amount: string }) {
  const [state, action, pending] = useActionState(withToast(recordRefund, useToast()), initialAdminState);
  const formRef = useFocusFirstError(state);
  const t = ADMIN_TEXT.payments.refund;
  const v = state.status === "error" ? state.values : undefined;
  const text = (key: string) => (typeof v?.[key] === "string" ? (v[key] as string) : "");

  return (
    <Card className="flex flex-col gap-4" role="region" aria-labelledby="refund-title">
      <div className="flex flex-col gap-1">
        <h2 id="refund-title" className="text-h4">
          {t.title}
        </h2>
        <p className="text-small text-muted">{t.noProviderNote}</p>
        <p className="text-small text-muted">{t.amountNote(amount)}</p>
      </div>
      {/* key: remount after an error so the defaults show what was submitted. */}
      <form key={state.status === "error" ? JSON.stringify(v) : "fresh"} ref={formRef} action={action} noValidate className="flex flex-col gap-4">
        <input type="hidden" name="paymentId" value={paymentId} />
        <FormMessage state={state} />
        <Textarea
          id="refund-reason"
          name="reason"
          label={t.reason}
          hint={t.reasonHint}
          required
          maxLength={REFUND_REASON_MAX}
          defaultValue={text("reason")}
          error={state.fieldErrors?.reason}
          className="min-h-24"
        />
        <Input
          id="refund-reference"
          name="reference"
          label={t.reference}
          hint={t.referenceHint}
          maxLength={REFUND_REFERENCE_MAX}
          defaultValue={text("reference")}
          error={state.fieldErrors?.reference}
        />
        <Checkbox
          id="refund-revoke"
          name="revokeAccess"
          label={t.revokeAccess}
          hint={t.revokeAccessHint}
          defaultChecked={v?.revokeAccess === true}
        />
        <Checkbox
          id="refund-confirm"
          name="confirmReturned"
          label={t.confirmReturned(amount)}
          required
          error={state.fieldErrors?.confirmReturned}
        />
        <SubmitButton pending={pending} pendingLabel={t.pending} variant="navy" className="self-start">
          {t.submit}
        </SubmitButton>
      </form>
    </Card>
  );
}
