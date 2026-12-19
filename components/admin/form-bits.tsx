"use client";

import { useEffect, useRef, type ComponentProps } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { fieldClasses } from "@/components/ui/input";
import { RequiredMark } from "@/components/ui/required-mark";
import type { AdminFormState } from "@/lib/admin";
import { cn } from "@/lib/utils";

export const initialAdminState: AdminFormState = { status: "idle" };

/**
 * After a failed submit, move focus to the first invalid field (or the form
 * message), so keyboard and screen reader users land on the problem.
 */
export function useFocusFirstError(state: AdminFormState) {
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

/** The form-level message after a submit (error or success). */
export function FormMessage({ state, className }: { state: AdminFormState; className?: string }) {
  if (state.status === "idle" || !state.message) return null;
  return <FormAlert tone={state.status === "error" ? "error" : "success"} title={state.message} className={className} />;
}

export function SubmitButton({
  pending,
  pendingLabel,
  children,
  variant = "primary",
  size = "md",
  className,
}: {
  pending: boolean;
  pendingLabel: string;
  children: string;
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <Button type="submit" variant={variant} size={size} disabled={pending} aria-disabled={pending || undefined} className={className}>
      {pending ? pendingLabel : children}
    </Button>
  );
}

export type TextareaProps = Omit<ComponentProps<"textarea">, "id"> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  /** Show a red star after the label. Pair it with `required`. */
  requiredMark?: boolean;
};

export function Textarea({ id, label, hint, error, requiredMark, className, ...props }: TextareaProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-small font-medium text-text">
        {label}
        {requiredMark && <RequiredMark />}
      </label>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
        className={cn(fieldClasses, "h-auto min-h-32 py-3 leading-relaxed", className)}
        {...props}
      />
      {hint && (
        <p id={hintId} className="text-small text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-small font-medium text-error">
          {error}
        </p>
      )}
    </div>
  );
}

export type CheckboxProps = Omit<ComponentProps<"input">, "id" | "type"> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
};

/** Native checkbox with a 44px-tall label as the hit area. */
export function Checkbox({ id, label, hint, error, ...props }: CheckboxProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-small font-medium text-text">
        <input
          id={id}
          type="checkbox"
          aria-invalid={error ? true : undefined}
          aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
          className="size-5 shrink-0 cursor-pointer rounded accent-green focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
          {...props}
        />
        {label}
      </label>
      {hint && (
        <p id={hintId} className="pl-8 text-small text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="pl-8 text-small font-medium text-error">
          {error}
        </p>
      )}
    </div>
  );
}
