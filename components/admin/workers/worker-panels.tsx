"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import type { AdminFormState } from "@/lib/admin";
import {
  allowedDecisions,
  availableActions,
  validateReview,
  type ReviewDecision,
  type ReviewInput,
  type WorkerAction,
} from "@/lib/admin-workers";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { deleteWorker, reviewWorker } from "@/lib/services/admin-actions";
import type { VerificationStatus } from "@/types";
import { FormMessage, initialAdminState, useFocusFirstError } from "../form-bits";
import { ActionIcon } from "./action-icon";
import { ReviewFields } from "./review-fields";
import { WorkerActionDialog } from "./worker-action-dialog";

/*
 * The right column of a worker's page. Every button calls a Server Action and
 * the database checks the permission and the rules again.
 */

type WorkerRef = {
  id: string;
  name: string;
  status: VerificationStatus;
};

/** Verify, reject or send back to pending. Rejecting asks once more. Key it on the status. */
export function ReviewPanel({ worker, suspendedFrom }: { worker: WorkerRef; suspendedFrom: VerificationStatus | null }) {
  const t = ADMIN_TEXT.review;
  const toast = useToast();
  const options = allowedDecisions(worker.status);
  const [decision, setDecision] = useState<ReviewDecision | null>(options.includes("verified") ? "verified" : null);
  const [state, setState] = useState<AdminFormState>(initialAdminState);
  const [confirming, setConfirming] = useState<ReviewInput | null>(null);
  const [pending, startTransition] = useTransition();
  const formRef = useFocusFirstError(state);

  function send(input: ReviewInput) {
    startTransition(async () => {
      let result: AdminFormState;
      try {
        result = await reviewWorker(worker.id, input.decision, input.checks, input.note);
      } catch {
        result = { status: "error", message: ADMIN_TEXT.errors.generic };
      }
      setConfirming(null);
      setState(result);
      if (result.status === "success") toast(t.saved[input.decision](worker.name));
    });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const { input, errors } = validateReview({
      decision: data.get("decision"),
      checks: data.getAll("checks"),
      note: data.get("note"),
    });
    if (!input) {
      setState({
        status: "error",
        message: ADMIN_TEXT.errors.fixFields,
        fieldErrors: Object.fromEntries(
          Object.entries(errors).map(([field, code]) => [field, ADMIN_TEXT.fieldErrors[code]]),
        ),
      });
      return;
    }
    setState(initialAdminState);
    if (input.decision === "rejected") setConfirming(input);
    else send(input);
  }

  return (
    <Card id="review" padding="md" role="region" aria-labelledby="review-title" className="flex scroll-mt-6 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="review-title" className="text-h4">
          {t.title}
        </h2>
        <p className="text-small text-muted">{t.text}</p>
      </div>
      {options.length === 0 ? (
        <p className="text-small text-text">{t.suspended(ADMIN_TEXT.verification[suspendedFrom ?? "pending"])}</p>
      ) : (
        <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <FormMessage state={state} />
          <ReviewFields
            legend={t.decision}
            options={options}
            decision={decision}
            onDecision={setDecision}
            errors={state.fieldErrors ?? {}}
          />
          <Button type="submit" size="md" loading={pending} className="self-start">
            {pending ? t.pending : t.submit}
          </Button>
        </form>
      )}
      {confirming && (
        <ConfirmDialog
          title={t.rejectTitle(worker.name)}
          description={t.rejectText}
          confirmLabel={t.reject}
          pendingLabel={t.pending}
          danger
          pending={pending}
          onConfirm={() => send(confirming)}
          onClose={() => setConfirming(null)}
        />
      )}
    </Card>
  );
}

/** Price, and publish, suspend or restore. */
export function StatusPanel({
  worker,
  isListed,
  unlockPriceSantim,
}: {
  worker: WorkerRef;
  isListed: boolean;
  unlockPriceSantim: number;
}) {
  const t = ADMIN_TEXT.worker;
  const [open, setOpen] = useState<WorkerAction | null>(null);
  return (
    <Card padding="md" role="region" aria-labelledby="status-title" className="flex flex-col gap-4">
      <h2 id="status-title" className="text-h4">
        {t.status}
      </h2>
      <p className="flex flex-wrap items-baseline justify-between gap-2 text-small text-text">
        {t.price}
        <span className="text-h4 font-bold text-navy tabular-nums">{formatEtb(unlockPriceSantim)}</span>
      </p>
      <div className="flex flex-wrap gap-3">
        {availableActions({ verificationStatus: worker.status, isListed }).map((action) => (
          <Button
            key={action}
            size="md"
            variant={action === "suspend" ? "danger" : action === "unpublish" ? "ghost" : "outline"}
            leadingIcon={<ActionIcon action={action} />}
            onClick={() => setOpen(action)}
            className={action === "unpublish" ? "border-[1.5px] border-border" : undefined}
          >
            {ADMIN_TEXT.workerActions.names[action]}
          </Button>
        ))}
      </div>
      <p className="text-small text-muted">{t.keepContact}</p>
      {open && (
        <WorkerActionDialog
          action={open}
          targets={[{ id: worker.id, name: worker.name, unlockPriceSantim }]}
          onClose={() => setOpen(null)}
        />
      )}
    </Card>
  );
}

/** Delete for good. Not offered once a customer bought the contact; the database refuses too. */
export function DeletePanel({ worker, purchaseCount }: { worker: WorkerRef; purchaseCount: number }) {
  const t = ADMIN_TEXT.danger;
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function run() {
    startTransition(async () => {
      let result: AdminFormState;
      try {
        result = await deleteWorker(worker.id);
      } catch {
        result = { status: "error", message: ADMIN_TEXT.errors.generic };
      }
      if (result.status === "success") {
        toast(t.deleted(worker.name));
        router.replace(ROUTES.adminWorkers);
      } else {
        setError(result.message);
      }
    });
  }

  return (
    <Card padding="md" role="region" aria-labelledby="delete-title" className="flex flex-col gap-4">
      <h2 id="delete-title" className="text-h4">
        {t.title}
      </h2>
      {purchaseCount > 0 ? (
        <FormAlert tone="info" title={ADMIN_TEXT.workers.purchases(purchaseCount)}>
          {t.blocked}
        </FormAlert>
      ) : (
        <>
          <p className="text-small text-text">{t.text}</p>
          <Button
            variant="danger"
            size="md"
            leadingIcon={<Trash2 aria-hidden="true" />}
            onClick={() => setOpen(true)}
            className="self-start"
          >
            {t.delete}
          </Button>
        </>
      )}
      {open && (
        <ConfirmDialog
          title={t.confirmTitle(worker.name)}
          description={t.confirmText}
          confirmLabel={t.delete}
          pendingLabel={t.pending}
          danger
          pending={pending}
          error={error}
          onConfirm={run}
          onClose={() => {
            setOpen(false);
            setError(undefined);
          }}
        />
      )}
    </Card>
  );
}
