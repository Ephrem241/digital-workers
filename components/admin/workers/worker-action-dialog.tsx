"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { santimToEtbInput } from "@/lib/admin";
import { NOTE_MAX, type WorkerAction } from "@/lib/admin-workers";
import { ADMIN_TEXT } from "@/lib/constants";
import { updateWorkers, type WorkerActionState } from "@/lib/services/admin-actions";
import { Textarea } from "../form-bits";

const t = ADMIN_TEXT.workerActions;

export type ActionTarget = { id: string; name: string; unlockPriceSantim: number };

/**
 * Confirm and run one action on one or many workers. When only some succeed,
 * the dialog stays open and names each worker that did not change, and why.
 */
export function WorkerActionDialog({
  action,
  targets,
  onClose,
}: {
  action: WorkerAction;
  targets: readonly ActionTarget[];
  /** `changed` is true when at least one worker was changed. */
  onClose: (changed: boolean) => void;
}) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<WorkerActionState>({ status: "idle" });
  const [note, setNote] = useState("");
  const [price, setPrice] = useState(targets.length === 1 ? santimToEtbInput(targets[0].unlockPriceSantim) : "");
  const many = targets.length > 1;
  const who = many ? t.workers(targets.length) : targets[0].name;

  function run() {
    startTransition(async () => {
      let result: WorkerActionState;
      try {
        result = await updateWorkers(
          targets.map((w) => w.id),
          action,
          { note, price },
        );
      } catch {
        result = { status: "error", message: ADMIN_TEXT.errors.generic };
      }
      if (result.status === "success") {
        toast(t.done[action](who));
        onClose(true);
      } else {
        setState(result);
      }
    });
  }

  if (many && state.failures?.length) {
    const changed = (state.done ?? 0) > 0;
    return (
      <Dialog
        key="failures"
        title={t.failedTitle(state.failures.length, targets.length)}
        description={changed ? t.failedText : t.failedAllText}
        onClose={() => onClose(changed)}
        onSubmit={() => onClose(changed)}
        actions={
          <Button type="submit" size="md">
            {t.close}
          </Button>
        }
      >
        <ul className="flex max-h-72 flex-col gap-3 overflow-y-auto text-small">
          {state.failures.map((f) => (
            <li key={f.id} className="flex flex-col">
              <span className="font-semibold break-words text-navy">{targets.find((w) => w.id === f.id)?.name}</span>
              <span>{f.reason}</span>
            </li>
          ))}
        </ul>
      </Dialog>
    );
  }

  const errors = state.fieldErrors ?? {};
  const message = state.fieldErrors ? undefined : (state.failures?.[0]?.reason ?? state.message);
  return (
    <ConfirmDialog
      title={t.titles[action](who)}
      description={t.texts[action]}
      confirmLabel={t.names[action]}
      danger={action === "suspend" || action === "unpublish"}
      pending={pending}
      error={message}
      onConfirm={run}
      onClose={() => onClose(false)}
    >
      {action === "suspend" && (
        <Textarea
          id="action-note"
          label={t.note}
          requiredMark
          required
          hint={t.noteHint}
          maxLength={NOTE_MAX}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          error={errors.note}
          className="min-h-24"
        />
      )}
      {action === "set_price" && (
        <Input
          id="action-price"
          label={t.price}
          requiredMark
          required
          hint={ADMIN_TEXT.form.unlockPriceHint}
          inputMode="decimal"
          autoComplete="off"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          error={errors.price}
        />
      )}
    </ConfirmDialog>
  );
}
