"use client";

import { useActionState } from "react";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { ISSUE_NOTE_MAX } from "@/lib/admin-payments";
import { ADMIN_TEXT } from "@/lib/constants";
import { settlePaymentIssue } from "@/lib/services/admin-actions";
import { FormMessage, initialAdminState, SubmitButton, Textarea, useFocusFirstError } from "../form-bits";
import { withToast } from "../with-toast";

/** Say how a payment problem was dealt with. The database never unlocks a contact for it. */
export function SettleIssueForm({ paymentId }: { paymentId: string }) {
  const [state, action, pending] = useActionState(withToast(settlePaymentIssue, useToast()), initialAdminState);
  const formRef = useFocusFirstError(state);
  const t = ADMIN_TEXT.payments.settle;
  const note = state.status === "error" && typeof state.values?.note === "string" ? state.values.note : "";
  return (
    <Card className="flex flex-col gap-4" role="region" aria-labelledby="settle-title">
      <div className="flex flex-col gap-1">
        <h2 id="settle-title" className="text-h4">
          {t.title}
        </h2>
        <p className="text-small text-muted">{t.text}</p>
      </div>
      {/* key: remount after an error so the default shows what was submitted. */}
      <form key={note} ref={formRef} action={action} noValidate className="flex flex-col gap-4">
        <input type="hidden" name="paymentId" value={paymentId} />
        <FormMessage state={state} />
        <Textarea
          id="settle-note"
          name="note"
          label={t.note}
          hint={t.noteHint}
          required
          maxLength={ISSUE_NOTE_MAX}
          defaultValue={note}
          error={state.fieldErrors?.note}
          className="min-h-24"
        />
        <SubmitButton pending={pending} pendingLabel={t.pending} variant="navy" className="self-start">
          {t.submit}
        </SubmitButton>
      </form>
    </Card>
  );
}
