"use client";

import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { FULL_NAME_MAX_LENGTH } from "@/lib/auth";
import { ACCOUNT_TEXT, AUTH_TEXT } from "@/lib/constants";
import { updateFullName } from "@/lib/services/account-actions";
import { FormAlert } from "./form-alert";
import { initialAuthState, SubmitButton, useFocusFirstError } from "./auth-form-utils";

export function EditNameForm({ currentName }: { currentName: string }) {
  const [state, action, pending] = useActionState(updateFullName, initialAuthState);
  const formRef = useFocusFirstError(state);

  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-5">
      {state.status === "error" && state.message && <FormAlert tone="error" title={state.message} />}
      <Input
        id="full-name"
        name="fullName"
        label={AUTH_TEXT.fields.fullName}
        autoComplete="name"
        required
        maxLength={FULL_NAME_MAX_LENGTH}
        defaultValue={state.values?.fullName ?? currentName}
        error={state.fieldErrors?.fullName}
      />
      <SubmitButton pending={pending}>{ACCOUNT_TEXT.profile.submit}</SubmitButton>
    </form>
  );
}
