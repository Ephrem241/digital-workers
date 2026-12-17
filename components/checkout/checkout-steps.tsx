import { Check } from "lucide-react";
import { stepStates, type CheckoutStep } from "@/lib/checkout";
import { CHECKOUT_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

/** Checkout progress. Each state has text for screen readers, never colour alone. */
export function CheckoutSteps({ current }: { current: CheckoutStep }) {
  const t = CHECKOUT_TEXT;
  const steps = stepStates(current);
  return (
    <ol aria-label={t.stepsLabel} className="grid grid-cols-3">
      {steps.map(({ step, state }, i) => (
        <li
          key={step}
          aria-current={state === "current" ? "step" : undefined}
          className="relative flex flex-col items-center gap-2 text-center"
        >
          {/* The line from the previous step to this one. */}
          {i > 0 && (
            <span
              aria-hidden="true"
              className={cn(
                "absolute top-4 right-1/2 h-0.5 w-[calc(100%-3.5rem)] -translate-x-7 -translate-y-1/2 rounded-full",
                state === "next" ? "bg-border" : "bg-green",
              )}
            />
          )}
          <span
            aria-hidden="true"
            className={cn(
              "flex size-8 items-center justify-center rounded-full text-small font-bold text-white",
              state === "next" ? "bg-muted" : "bg-green",
            )}
          >
            {state === "done" ? <Check className="size-4" strokeWidth={3} /> : i + 1}
          </span>
          <span
            className={cn(
              "border-b-2 px-0.5 pb-1.5 text-caption sm:px-1 sm:text-small",
              state === "current" ? "border-green font-bold text-navy" : "border-transparent",
              state === "done" && "font-semibold text-navy",
              state === "next" && "font-medium text-text",
            )}
          >
            {state === "done" && <span className="sr-only">{t.stepDone} </span>}
            {t.steps[step]}
          </span>
        </li>
      ))}
    </ol>
  );
}
