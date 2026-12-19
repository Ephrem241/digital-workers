"use client";

import { NOTE_MAX, REQUIRED_CHECKS, WORKER_CHECKS, type ReviewDecision } from "@/lib/admin-workers";
import { ADMIN_TEXT } from "@/lib/constants";
import { RequiredMark } from "@/components/ui/required-mark";
import { cn } from "@/lib/utils";
import { Checkbox, Textarea } from "../form-bits";

const t = ADMIN_TEXT.review;

/**
 * The decision, what was checked, and a note: the fields `validateReview`
 * reads. Used when adding a worker and in the review panel.
 */
export function ReviewFields({
  legend,
  options,
  decision,
  onDecision,
  errors,
}: {
  legend: string;
  options: readonly ReviewDecision[];
  decision: ReviewDecision | null;
  onDecision: (decision: ReviewDecision) => void;
  errors: Record<string, string>;
}) {
  return (
    <div className="flex flex-col gap-4">
      <fieldset className="min-w-0">
        <legend className="mb-1 text-small font-semibold text-navy">{legend}</legend>
        <div className="flex flex-wrap gap-x-6">
          {options.map((option) => (
            <label key={option} className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-small text-text">
              <input
                type="radio"
                name="decision"
                value={option}
                checked={decision === option}
                onChange={() => onDecision(option)}
                aria-describedby={errors.decision ? "decision-error" : undefined}
                className="size-5 shrink-0 accent-green"
              />
              {ADMIN_TEXT.verification[option]}
            </label>
          ))}
        </div>
        <FieldError id="decision-error" text={errors.decision} />
      </fieldset>

      {decision === "verified" && (
        <fieldset className="min-w-0 rounded-control bg-green-50 px-4 py-2">
          <legend className="sr-only">{t.checks}</legend>
          <p aria-hidden="true" className="pt-1 text-small font-semibold text-navy">
            {t.checks}
            <RequiredMark />
          </p>
          {WORKER_CHECKS.map((check) => {
            const required = REQUIRED_CHECKS.includes(check);
            return (
              <Checkbox
                key={check}
                id={`check-${check}`}
                name="checks"
                value={check}
                label={ADMIN_TEXT.checks[check]}
                required={required}
                aria-invalid={errors.checks && required ? true : undefined}
                aria-describedby={errors.checks && required ? "checks-error" : undefined}
              />
            );
          })}
          <FieldError id="checks-error" text={errors.checks} className="pb-2" />
        </fieldset>
      )}

      {decision !== null && decision !== "pending" && (
        <Textarea
          key={decision}
          id="note"
          name="note"
          label={decision === "rejected" ? t.noteRequired : t.noteOptional}
          requiredMark={decision === "rejected"}
          required={decision === "rejected"}
          hint={t.noteHint}
          maxLength={NOTE_MAX}
          error={errors.note}
          className="min-h-20"
        />
      )}
    </div>
  );
}

function FieldError({ id, text, className }: { id: string; text?: string; className?: string }) {
  return text ? (
    <p id={id} className={cn("text-small font-medium text-error", className)}>
      {text}
    </p>
  ) : null;
}
