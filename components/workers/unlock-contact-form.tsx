"use client";

import { useActionState } from "react";
import { Lock } from "lucide-react";
import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { initialUnlockState } from "@/lib/contact-unlock";
import { PROFILE_TEXT } from "@/lib/constants";
import { unlockContact } from "@/lib/services/contact-actions";

/**
 * "Unlock Contact" for a signed-in customer. Sends only the worker id; the
 * server answers with what happened. There is no success state here: a phone
 * number appears only when the server re-renders the panel after the database
 * confirms a purchase.
 */
export function UnlockContactForm({ workerId }: { workerId: string }) {
  const [state, action, pending] = useActionState(unlockContact, initialUnlockState);
  const t = PROFILE_TEXT.contact;
  const message = state.result === "idle" ? null : t.results[state.result];
  const tone =
    state.result === "error" ||
    state.result === "rate-limited" ||
    state.result === "not-available" ||
    state.result === "account-disabled"
      ? "error"
      : "info";

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="workerId" value={workerId} />
      <Button
        type="submit"
        fullWidth
        disabled={pending}
        aria-disabled={pending || undefined}
        leadingIcon={<Lock aria-hidden="true" className="size-4" />}
      >
        {pending ? t.pending : t.unlock}
      </Button>
      {/* Always mounted so screen readers announce the result when it appears. */}
      <div aria-live="polite">
        {message && (
          <FormAlert tone={tone} title={message.title}>
            {message.text}
          </FormAlert>
        )}
      </div>
    </form>
  );
}
