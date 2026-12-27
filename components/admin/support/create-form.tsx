"use client";

import { Plus } from "lucide-react";
import { Textarea } from "@/components/admin/form-bits";
import { FormAlert } from "@/components/forms/form-alert";
import { FilePicker } from "@/components/support/file-picker";
import { useTicketForm } from "@/components/support/use-ticket-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SUPPORT_TEXT } from "@/lib/constants";
import { createTicketFor } from "@/lib/services/admin-support-actions";
import { MESSAGE_MAX, SUBJECT_MAX, TICKET_CATEGORIES, TICKET_PRIORITIES } from "@/lib/support";

const t = SUPPORT_TEXT.admin.create;

/** What the ticket is about, once the customer is chosen. */
export function CreateTicketForm({ customerId }: { customerId: string }) {
  const { formRef, files, pending, onSubmit, onChange, formError, errorOf } = useTicketForm((value, extra) =>
    createTicketFor({ customerId, category: value("category"), priority: value("priority"), subject: value("subject"), body: value("body"), ...extra }),
  );
  return (
    <form ref={formRef} onSubmit={onSubmit} onChange={onChange} noValidate className="flex flex-col gap-5">
      {formError && <FormAlert tone="error" title={formError} />}
      <div className="grid gap-5 sm:grid-cols-2">
        <Select
          id="ticket-category" name="category" label={t.category} requiredMark required placeholder={t.chooseCategory} defaultValue=""
          options={TICKET_CATEGORIES.map((c) => ({ value: c, label: SUPPORT_TEXT.categories[c] }))} error={errorOf("category")}
        />
        <Select
          id="ticket-priority" name="priority" label={t.priority} placeholder={t.autoPriority} defaultValue=""
          options={TICKET_PRIORITIES.map((p) => ({ value: p, label: SUPPORT_TEXT.priorities[p] }))}
        />
      </div>
      <Input id="ticket-subject" name="subject" label={t.subject} requiredMark required maxLength={SUBJECT_MAX} autoComplete="off" error={errorOf("subject")} />
      <Textarea id="ticket-body" name="body" label={t.message} hint={t.messageHint} requiredMark required maxLength={MESSAGE_MAX} error={errorOf("body")} />
      <FilePicker id="ticket-files" state={files} look="area" disabled={pending} />
      <Button type="submit" loading={pending} leadingIcon={<Plus aria-hidden="true" />} className="sm:self-start">
        {pending ? t.pending : t.submit}
      </Button>
    </form>
  );
}
