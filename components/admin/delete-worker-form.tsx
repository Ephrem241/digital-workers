"use client";

import { useActionState } from "react";
import { Card } from "@/components/ui/card";
import { ADMIN_TEXT } from "@/lib/constants";
import { deleteWorker } from "@/lib/services/admin-actions";
import { Checkbox, FormMessage, initialAdminState, SubmitButton, useFocusFirstError } from "./form-bits";

/**
 * Delete a worker, after ticking a confirmation box (works without
 * JavaScript, unlike a confirm() dialog). The database refuses when customers
 * have bought the contact; the form says so up front in that case.
 */
export function DeleteWorkerForm({ workerId, purchaseCount }: { workerId: string; purchaseCount: number }) {
  const [state, action, pending] = useActionState(deleteWorker, initialAdminState);
  const formRef = useFocusFirstError(state);
  const t = ADMIN_TEXT.danger;
  const blocked = purchaseCount > 0;

  return (
    <Card className="flex flex-col gap-4 border-error/40" role="region" aria-labelledby="delete-title">
      <div className="flex flex-col gap-1">
        <h2 id="delete-title" className="text-h4">
          {t.title}
        </h2>
        <p className="text-small text-muted">{blocked ? t.blocked : t.text}</p>
        {blocked && <p className="text-small font-semibold text-navy">{ADMIN_TEXT.workers.purchases(purchaseCount)}</p>}
      </div>
      {!blocked && (
        <form ref={formRef} action={action} noValidate className="flex flex-col gap-3">
          <input type="hidden" name="workerId" value={workerId} />
          <FormMessage state={state} />
          <Checkbox id="confirm-delete" name="confirm" label={t.confirm} error={state.fieldErrors?.confirm} />
          <SubmitButton
            pending={pending}
            pendingLabel={t.pending}
            variant="danger"
            className="self-start"
          >
            {t.delete}
          </SubmitButton>
        </form>
      )}
    </Card>
  );
}
