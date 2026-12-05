"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { AUTH_TEXT } from "@/lib/constants";
import type { AuthFormState } from "@/types";

export const initialAuthState: AuthFormState = { status: "idle" };

/**
 * After a failed submit, move focus to the first invalid field (or the form
 * message), so keyboard and screen reader users land on the problem.
 */
export function useFocusFirstError(state: AuthFormState) {
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status !== "error") return;
    const form = formRef.current;
    const target =
      form?.querySelector<HTMLElement>("[aria-invalid='true']") ??
      form?.querySelector<HTMLElement>("[role='alert']");
    target?.focus();
  }, [state]);
  return formRef;
}

export function SubmitButton({ pending, children }: { pending: boolean; children: string }) {
  return (
    <Button type="submit" fullWidth aria-disabled={pending || undefined} disabled={pending}>
      {pending ? AUTH_TEXT.pending : children}
    </Button>
  );
}
