"use client";

import { useActionState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CATEGORY_LIMITS, type AdminCategory, type AdminFormState } from "@/lib/admin";
import { ADMIN_TEXT } from "@/lib/constants";
import { createCategory, deleteCategory, updateCategory } from "@/lib/services/admin-actions";
import { Checkbox, FormMessage, initialAdminState, SubmitButton, useFocusFirstError } from "./form-bits";

const t = ADMIN_TEXT.categories;

/** Values to show: what was submitted after an error, otherwise the saved ones. */
function shownValues<T extends Record<string, string | boolean>>(state: AdminFormState, saved: T): T {
  return state.status === "error" && state.values ? ({ ...saved, ...state.values } as T) : saved;
}

export function NewCategoryForm() {
  const [state, action, pending] = useActionState(createCategory, initialAdminState);
  const formRef = useFocusFirstError(state);
  const v = shownValues(state, { name: "", slug: "", sortOrder: "", isActive: true });
  const err = state.fieldErrors ?? {};

  return (
    <Card role="region" aria-labelledby="new-category-title">
      <form
        key={state.status === "error" ? JSON.stringify(state.values) : `ok-${state.message ?? ""}`}
        ref={formRef}
        action={action}
        noValidate
        className="flex flex-col gap-5"
      >
        <h2 id="new-category-title" className="text-h4">
          {t.addTitle}
        </h2>
        <FormMessage state={state} />
        <div className="grid gap-5 md:grid-cols-2">
          <Input id="new-name" name="name" label={t.name} required maxLength={CATEGORY_LIMITS.nameMax} defaultValue={v.name} error={err.name} />
          <Input
            id="new-slug"
            name="slug"
            label={t.slug}
            hint={t.slugHint}
            maxLength={CATEGORY_LIMITS.slugMax}
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={v.slug}
            error={err.slug}
          />
          <Input
            id="new-sort"
            name="sortOrder"
            label={t.sortOrder}
            hint={t.sortOrderHint}
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            defaultValue={v.sortOrder}
            error={err.sortOrder}
          />
          <div className="md:pt-7">
            <Checkbox id="new-active" name="isActive" label={t.isActive} defaultChecked={v.isActive} />
          </div>
        </div>
        <SubmitButton pending={pending} pendingLabel={t.pending} className="self-start">
          {t.create}
        </SubmitButton>
      </form>
    </Card>
  );
}

/** One category: edit name, order and active state, or delete it. */
export function CategoryRow({ category }: { category: AdminCategory }) {
  const [state, action, pending] = useActionState(updateCategory, initialAdminState);
  const [deleteState, deleteAction, deleting] = useActionState(deleteCategory, initialAdminState);
  const formRef = useFocusFirstError(state);
  const v = shownValues(state, {
    name: category.name,
    sortOrder: String(category.sortOrder),
    isActive: category.isActive,
  });
  const err = state.fieldErrors ?? {};
  const id = `cat-${category.id}`;

  return (
    <Card padding="md" className="flex flex-col gap-4">
      <p className="text-small text-muted">
        <span className="font-semibold text-navy">/{category.slug}</span> ·{" "}
        {category.isActive ? t.active : t.inactive}
      </p>
      <form
        key={state.status === "error" ? JSON.stringify(state.values) : `${category.name}-${category.sortOrder}-${category.isActive}`}
        ref={formRef}
        action={action}
        noValidate
        className="grid gap-4 md:grid-cols-[2fr_1fr_auto_auto] md:items-end"
      >
        <input type="hidden" name="id" value={category.id} />
        <Input id={`${id}-name`} name="name" label={t.name} required maxLength={CATEGORY_LIMITS.nameMax} defaultValue={v.name} error={err.name} />
        <Input
          id={`${id}-sort`}
          name="sortOrder"
          label={t.sortOrder}
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          defaultValue={v.sortOrder}
          error={err.sortOrder}
        />
        <Checkbox id={`${id}-active`} name="isActive" label={t.isActive} defaultChecked={v.isActive} />
        <SubmitButton pending={pending} pendingLabel={t.pending} variant="outline">
          {t.save}
        </SubmitButton>
      </form>
      <FormMessage state={state} />
      <form action={deleteAction} className="flex flex-col gap-3">
        <input type="hidden" name="id" value={category.id} />
        <FormMessage state={deleteState} />
        <button
          type="submit"
          disabled={deleting}
          aria-label={t.deleteLabel(category.name)}
          className="inline-flex min-h-11 items-center self-start rounded-control px-2 text-small font-semibold text-error underline-offset-4 hover:underline disabled:text-subtle"
        >
          {deleting ? t.pending : t.delete}
        </button>
      </form>
    </Card>
  );
}
