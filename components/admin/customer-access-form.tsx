"use client";

import { useActionState } from "react";
import { Card } from "@/components/ui/card";
import { DISABLE_REASON_MAX } from "@/lib/admin-customers";
import { ADMIN_TEXT } from "@/lib/constants";
import { setCustomerDisabled } from "@/lib/services/admin-actions";
import { FormMessage, initialAdminState, SubmitButton, Textarea, useFocusFirstError } from "./form-bits";

/**
 * Disable or re-enable a customer account. The server action checks the
 * admin and the database decides what disabling blocks (new unlocks only).
 * Dates are formatted on the server and passed in as text.
 */
export function CustomerAccessForm({
  customerId,
  disabledOn,
  disabledBy,
  disabledReason,
}: {
  customerId: string;
  /** Formatted date, or undefined when the account is active. */
  disabledOn?: string;
  disabledBy: string | null;
  disabledReason: string | null;
}) {
  const [state, action, pending] = useActionState(setCustomerDisabled, initialAdminState);
  const formRef = useFocusFirstError(state);
  const t = ADMIN_TEXT.customers.access;
  const disabled = disabledOn !== undefined;
  const reasonValue = typeof state.values?.reason === "string" ? state.values.reason : "";

  return (
    <Card className="flex flex-col gap-4" role="region" aria-labelledby="access-title">
      <div className="flex flex-col gap-1">
        <h2 id="access-title" className="text-h4">
          {t.title}
        </h2>
        <p className="text-small text-muted">{disabled ? t.disabledText(disabledOn) : t.activeText}</p>
        {disabled && disabledBy && <p className="text-small text-muted">{t.disabledBy(disabledBy)}</p>}
        {disabled && disabledReason && (
          <p className="text-small break-words text-text">
            <span className="font-semibold">{t.reasonLabel}:</span> {disabledReason}
          </p>
        )}
        {disabled && <p className="text-small text-muted">{t.signInNote}</p>}
      </div>
      <form ref={formRef} action={action} noValidate className="flex flex-col gap-3">
        <input type="hidden" name="customerId" value={customerId} />
        <input type="hidden" name="intent" value={disabled ? "enable" : "disable"} />
        <FormMessage state={state} />
        {!disabled && (
          <Textarea
            id="disable-reason"
            name="reason"
            label={t.reason}
            hint={t.reasonHint}
            maxLength={DISABLE_REASON_MAX}
            defaultValue={reasonValue}
            error={state.fieldErrors?.reason}
            className="min-h-24"
          />
        )}
        <SubmitButton
          pending={pending}
          pendingLabel={t.pending}
          variant={disabled ? "navy" : "danger"}
          className="self-start"
        >
          {disabled ? t.enable : t.disable}
        </SubmitButton>
      </form>
    </Card>
  );
}
