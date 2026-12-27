"use client";

import { useState } from "react";
import { CircleCheck, LockKeyhole, RotateCcw, StickyNote, UserRoundPlus } from "lucide-react";
import { Textarea } from "@/components/admin/form-bits";
import { useSettingAction } from "@/components/admin/settings/use-setting-action";
import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Select, type SelectOption } from "@/components/ui/select";
import type { AdminFormState } from "@/lib/admin";
import { ADMIN_TEXT, SUPPORT_TEXT } from "@/lib/constants";
import {
  addTicketNote,
  assignTicket,
  linkTicketPayment,
  setTicketCategory,
  setTicketPriority,
  setTicketStatus,
} from "@/lib/services/admin-support-actions";
import {
  isFinished,
  NOTE_MAX,
  reopenStatus,
  statusChoices,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  type AdminTicket,
  type TicketHandler,
} from "@/lib/support";

const t = SUPPORT_TEXT.admin;

/** A select that saves as soon as another value is chosen. */
function SavingSelect({ id, label, value, options, save }: { id: string; label: string; value: string; options: SelectOption[]; save: (value: string) => Promise<AdminFormState> }) {
  const { run, pending, error } = useSettingAction();
  const [chosen, setChosen] = useState(value);
  return (
    <Select
      id={id}
      label={label}
      value={pending ? chosen : value}
      aria-busy={pending || undefined}
      options={options}
      error={error}
      onChange={(event) => {
        // Not disabled while saving: that would drop the focus.
        if (pending) return;
        const next = event.target.value;
        setChosen(next);
        run(() => save(next));
      }}
      className="h-11 text-small"
    />
  );
}

export function StatusSelect({ ticket: k }: { ticket: Pick<AdminTicket, "id" | "status"> }) {
  return (
    <SavingSelect
      id="ticket-status" label={t.detail.status} value={k.status} save={(v) => setTicketStatus(k.id, v)}
      options={statusChoices(k.status).map((s) => ({ value: s, label: SUPPORT_TEXT.statuses[s] }))}
    />
  );
}

export function PrioritySelect({ ticket: k }: { ticket: Pick<AdminTicket, "id" | "priority"> }) {
  return (
    <SavingSelect
      id="ticket-priority" label={t.priority} value={k.priority} save={(v) => setTicketPriority(k.id, v)}
      options={TICKET_PRIORITIES.map((p) => ({ value: p, label: SUPPORT_TEXT.priorities[p] }))}
    />
  );
}

export function CategorySelect({ ticket: k }: { ticket: Pick<AdminTicket, "id" | "category"> }) {
  return (
    <SavingSelect
      id="ticket-category" label={t.category} value={k.category} save={(v) => setTicketCategory(k.id, v)}
      options={TICKET_CATEGORIES.map((c) => ({ value: c, label: SUPPORT_TEXT.categories[c] }))}
    />
  );
}

/** Assign, Mark Resolved, Close, and Reopen for a finished ticket. The database checks each again. */
export function TicketActions({
  ticket: k,
  handlers,
}: {
  ticket: Pick<AdminTicket, "id" | "status" | "assignee" | "canReopen">;
  /** null when the list could not be read. */
  handlers: readonly TicketHandler[] | null;
}) {
  const a = t.actions;
  const { run, pending, error, clear } = useSettingAction();
  const [dialog, setDialog] = useState<"assign" | "close" | null>(null);
  const [to, setTo] = useState("");
  const finished = isFinished(k.status);
  const open = (which: "assign" | "close") => {
    clear();
    setTo(k.assignee?.id ?? "");
    setDialog(which);
  };
  const shut = () => {
    clear();
    setDialog(null);
  };
  // The current assignee may no longer be able to handle it, for example after a new category.
  const people = (handlers ?? []).map((h) => ({ value: h.id, label: `${h.name || t.detail.unnamedAdmin} · ${ADMIN_TEXT.roles[h.role] ?? h.role}` }));

  return (
    <div role="group" aria-label={a.label} className="flex flex-col gap-3">
      {error && !dialog && <FormAlert tone="error" title={error} />}
      <div className="grid gap-3 @min-[23rem]:grid-cols-2">
        {k.status !== "closed" && (
          <Button variant="navy" size="md" disabled={pending} onClick={() => open("assign")} leadingIcon={<UserRoundPlus aria-hidden="true" />}>
            {a.assign}
          </Button>
        )}
        {!finished && (
          <Button size="md" loading={pending && !dialog} onClick={() => run(() => setTicketStatus(k.id, "resolved"))} leadingIcon={<CircleCheck aria-hidden="true" />}>
            {a.resolve}
          </Button>
        )}
        {k.canReopen && finished && (
          <Button size="md" loading={pending && !dialog} onClick={() => run(() => setTicketStatus(k.id, reopenStatus(k)))} leadingIcon={<RotateCcw aria-hidden="true" />}>
            {a.reopen}
          </Button>
        )}
        {k.status !== "closed" && (
          <Button variant="outline" size="md" disabled={pending} onClick={() => open("close")} leadingIcon={<LockKeyhole aria-hidden="true" />} className="@min-[23rem]:col-span-2">
            {a.close}
          </Button>
        )}
      </div>
      {dialog === "assign" && (
        <ConfirmDialog
          title={a.assignTitle} description={a.assignText} confirmLabel={a.assignSave} pendingLabel={a.saving} pending={pending} error={error}
          onClose={shut} onConfirm={() => handlers && run(() => assignTicket(k.id, to || null), shut)}
        >
          {handlers ? (
            <Select
              id="assign-to" label={a.assignTo} placeholder={t.unassigned} options={people} onChange={(event) => setTo(event.target.value)}
              value={people.some((p) => p.value === to) ? to : ""}
            />
          ) : (
            <p className="text-text">{a.handlersFailed}</p>
          )}
        </ConfirmDialog>
      )}
      {dialog === "close" && (
        <ConfirmDialog
          title={a.closeTitle} description={a.closeText} confirmLabel={a.close} pendingLabel={a.saving} pending={pending} error={error}
          onClose={shut} onConfirm={() => run(() => setTicketStatus(k.id, "closed"), shut)}
        />
      )}
    </div>
  );
}

/** In a dialog of its own, so a note is never typed into the reply box. */
export function AddNote({ ticketId }: { ticketId: number }) {
  const n = t.notes;
  const { run, pending, error, clear } = useSettingAction();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const shut = () => {
    clear();
    setOpen(false);
  };
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} leadingIcon={<StickyNote aria-hidden="true" />} className="border border-border bg-surface">
        {n.add}
      </Button>
      {open && (
        <ConfirmDialog
          title={n.dialogTitle} description={n.dialogText} confirmLabel={n.save} pendingLabel={n.saving} pending={pending} error={error} onClose={shut}
          onConfirm={() =>
            run(
              () => addTicketNote(ticketId, body),
              () => {
                setBody("");
                shut();
              },
            )
          }
        >
          <Textarea id="note" label={n.label} value={body} maxLength={NOTE_MAX} onChange={(event) => setBody(event.target.value)} autoFocus />
        </ConfirmDialog>
      )}
    </>
  );
}

/** Links one of the customer's payments to look into. It changes nothing about the payment. */
export function LinkPayment({ ticketId, options }: { ticketId: number; options: SelectOption[] }) {
  const p = t.payment;
  const { run, pending, error } = useSettingAction();
  const [chosen, setChosen] = useState("");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (chosen && !pending) run(() => linkTicketPayment(ticketId, chosen));
      }}
      className="flex flex-col gap-3"
    >
      <Select id="link-payment" label={p.choose} placeholder={p.choosePlaceholder} options={options} value={chosen} onChange={(event) => setChosen(event.target.value)} error={error} className="h-11 text-small" />
      <Button type="submit" variant="outline" size="sm" loading={pending} disabled={!chosen} className="self-start">
        {p.link}
      </Button>
    </form>
  );
}

export function UnlinkPayment({ ticketId }: { ticketId: number }) {
  const { run, pending, error } = useSettingAction();
  return (
    <>
      <Button variant="ghost" size="sm" loading={pending} onClick={() => run(() => linkTicketPayment(ticketId, null))}>
        {t.payment.unlink}
      </Button>
      {error && <FormAlert tone="error" title={error} />}
    </>
  );
}
