"use client";

import { useOptimistic, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ImageUp, LayoutGrid, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { CategoryIcon } from "@/components/categories/category-icon";
import { FormAlert } from "@/components/forms/form-alert";
import { ActionMenu, type ActionMenuItem } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { CATEGORY_LIMITS, type AdminFormState } from "@/lib/admin";
import { moveId, type SettingsCategory, type SettingsSubcategory } from "@/lib/admin-settings";
import { ADMIN_TEXT } from "@/lib/constants";
import { MEDIA_UPLOAD } from "@/lib/media";
import {
  createCategory,
  deleteCategory,
  deleteSubcategory,
  reorderCategories,
  reorderSubcategories,
  saveSubcategory,
  setCategoryIcon,
  updateCategory,
} from "@/lib/services/admin-settings-actions";
import { cn } from "@/lib/utils";
import { ActionDialog } from "./confirm-controls";
import { SettingsSection } from "./settings-frame";
import { useImageUpload } from "./use-image-upload";
import { useSettingAction } from "./use-setting-action";

const t = ADMIN_TEXT.settings.categories;

/** Items in the order just chosen, before the server has answered. */
function useOrder<T extends { id: string }>(items: readonly T[], save: (ids: string[]) => Promise<AdminFormState>) {
  const { run, pending, error } = useSettingAction();
  const [shown, setShown] = useOptimistic<readonly T[], string[]>(items, (now, ids) =>
    ids.flatMap((id) => now.find((x) => x.id === id) ?? []),
  );
  function move(id: string, by: -1 | 1) {
    if (pending) return;
    const ids = moveId(shown.map((x) => x.id), id, by);
    run(() => {
      setShown(ids);
      return save(ids);
    });
  }
  return { shown, move, error };
}

export function CategoriesTab({ categories }: { categories: readonly SettingsCategory[] }) {
  const [adding, setAdding] = useState(false);
  const { shown, move, error } = useOrder(categories, reorderCategories);
  return (
    <SettingsSection
      id="categories-title"
      title={t.title}
      text={t.text}
      icon={<LayoutGrid />}
      action={
        <Button size="md" leadingIcon={<Plus aria-hidden="true" />} onClick={() => setAdding(true)}>
          {t.add}
        </Button>
      }
    >
      {error && <FormAlert tone="error" title={error} />}
      {shown.length === 0 ? (
        <div className="rounded-control bg-surface-muted px-4 py-8 text-center">
          <p className="font-semibold text-navy">{t.empty}</p>
          <p className="text-small text-text">{t.emptyText}</p>
        </div>
      ) : (
        <ol aria-label={t.listLabel} className="flex flex-col divide-y divide-border">
          {shown.map((c, i) => (
            <CategoryRow key={c.id} category={c} first={i === 0} last={i === shown.length - 1} onMove={(by) => move(c.id, by)} />
          ))}
        </ol>
      )}
      {adding && (
        <NameDialog title={t.addTitle} withSlug confirmLabel={t.add} save={createCategory} onClose={() => setAdding(false)} />
      )}
    </SettingsSection>
  );
}

function CategoryRow({ category: c, ...order }: { category: SettingsCategory } & Order) {
  const [open, setOpen] = useState<"edit" | "remove-icon" | "delete" | null>(null);
  const [expanded, setExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const icon = useImageUpload({ purpose: "category-icon", categoryId: c.id }, "category_icon", (key) => setCategoryIcon(c.id, key));
  const close = () => setOpen(null);
  const panelId = `subs-${c.id}`;

  const items: ActionMenuItem[] = [
    { key: "edit", label: t.edit, icon: <Pencil />, onSelect: () => setOpen("edit") },
    { key: "icon", label: t.changeIcon, icon: <ImageUp />, onSelect: () => inputRef.current?.click() },
    ...(c.iconKey ? [{ key: "remove-icon", label: t.removeIcon, icon: <Undo2 />, onSelect: () => setOpen("remove-icon") }] : []),
    { key: "delete", label: t.delete, icon: <Trash2 />, danger: true, onSelect: () => setOpen("delete") },
  ];

  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-green-50 text-green-700">
          <CategoryIcon slug={c.slug} iconKey={c.iconKey} className="size-6" />
        </span>
        <div className="min-w-32 flex-1">
          <p className="font-semibold break-words text-navy">{c.name}</p>
          <p className="text-small break-words text-text">
            {c.slug} · {t.workers(c.workers)}
          </p>
        </div>
        <RowControls
          name={c.name}
          isActive={c.isActive}
          onActive={(isActive) => updateCategory(c.id, { name: c.name, isActive })}
          items={items}
          {...order}
        />
      </div>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        aria-label={`${t.showSubs(c.name)}: ${t.subcategories(c.subcategories.length)}`}
        onClick={() => setExpanded((v) => !v)}
        className="inline-flex min-h-11 items-center gap-1.5 self-start text-small font-semibold text-green underline-offset-4 hover:underline sm:ml-16"
      >
        {t.subcategories(c.subcategories.length)}
        <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform motion-reduce:transition-none", expanded && "rotate-180")} />
      </button>
      <div id={panelId} hidden={!expanded} className="sm:ml-16">
        {expanded && <Subcategories category={c} />}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={MEDIA_UPLOAD.types.join(",")}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) icon.upload(file);
        }}
      />
      <p role="status" className="text-small text-text empty:hidden">
        {icon.percent !== null && ADMIN_TEXT.settings.logo.uploading(icon.percent)}
      </p>
      {icon.error && <FormAlert tone="error" title={icon.error} />}

      {open === "edit" && (
        <NameDialog
          title={t.editTitle(c.name)}
          confirmLabel={ADMIN_TEXT.settings.save.save}
          name={c.name}
          isActive={c.isActive}
          save={(input) => updateCategory(c.id, input)}
          onClose={close}
        />
      )}
      {open === "remove-icon" && (
        <ActionDialog
          ask={{ title: t.removeIconTitle(c.name), text: t.removeIconText, label: t.removeIcon, danger: true }}
          action={() => setCategoryIcon(c.id, null)}
          onClose={close}
        />
      )}
      {open === "delete" && (
        <ActionDialog
          ask={{ title: t.deleteTitle(c.name), text: t.deleteText, label: t.delete, danger: true }}
          action={() => deleteCategory(c.id)}
          onClose={close}
        />
      )}
    </li>
  );
}

function Subcategories({ category: c }: { category: SettingsCategory }) {
  const [adding, setAdding] = useState(false);
  const { shown, move, error } = useOrder(c.subcategories, (ids) => reorderSubcategories(c.id, ids));
  return (
    <div className="flex flex-col gap-3 rounded-control bg-surface-muted p-4">
      <p className="text-small text-text">{shown.length === 0 ? `${t.noSubs} ${t.subNote}` : t.subNote}</p>
      {error && <FormAlert tone="error" title={error} />}
      {shown.length > 0 && (
        <ol aria-label={t.showSubs(c.name)} className="flex flex-col divide-y divide-border">
          {shown.map((s, i) => (
            <SubcategoryRow
              key={s.id}
              categoryId={c.id}
              sub={s}
              first={i === 0}
              last={i === shown.length - 1}
              onMove={(by) => move(s.id, by)}
            />
          ))}
        </ol>
      )}
      <Button size="sm" variant="outline" className="self-start" leadingIcon={<Plus aria-hidden="true" />} onClick={() => setAdding(true)}>
        {t.addSub}
      </Button>
      {adding && (
        <NameDialog
          title={t.addSubTitle(c.name)}
          confirmLabel={t.addSub}
          save={(input) => saveSubcategory(c.id, null, input)}
          onClose={() => setAdding(false)}
        />
      )}
    </div>
  );
}

function SubcategoryRow({ categoryId, sub, ...order }: { categoryId: string; sub: SettingsSubcategory } & Order) {
  const [open, setOpen] = useState<"edit" | "delete" | null>(null);
  const close = () => setOpen(null);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
      <div className="min-w-28 flex-1">
        <p className="text-small font-semibold break-words text-navy">{sub.name}</p>
        <p className="text-small text-text">{t.workers(sub.workers)}</p>
      </div>
      <RowControls
        name={sub.name}
        isActive={sub.isActive}
        onActive={(isActive) => saveSubcategory(categoryId, sub.id, { name: sub.name, isActive })}
        items={[
          { key: "edit", label: t.edit, icon: <Pencil />, onSelect: () => setOpen("edit") },
          { key: "delete", label: t.delete, icon: <Trash2 />, danger: true, onSelect: () => setOpen("delete") },
        ]}
        {...order}
      />
      {open === "edit" && (
        <NameDialog
          title={t.editTitle(sub.name)}
          confirmLabel={ADMIN_TEXT.settings.save.save}
          name={sub.name}
          isActive={sub.isActive}
          save={(input) => saveSubcategory(categoryId, sub.id, input)}
          onClose={close}
        />
      )}
      {open === "delete" && (
        <ActionDialog
          ask={{ title: t.deleteTitle(sub.name), text: t.deleteSubText, label: t.delete, danger: true }}
          action={() => deleteSubcategory(sub.id)}
          onClose={close}
        />
      )}
    </li>
  );
}

type Order = { first: boolean; last: boolean; onMove: (by: -1 | 1) => void };

function RowControls({
  name,
  isActive,
  onActive,
  items,
  first,
  last,
  onMove,
}: {
  name: string;
  isActive: boolean;
  onActive: (next: boolean) => Promise<AdminFormState>;
  items: readonly ActionMenuItem[];
} & Order) {
  const { run, pending, error } = useSettingAction();
  const [on, setOn] = useOptimistic(isActive);
  // aria-disabled, not disabled: a button that disables itself would drop the keyboard focus.
  const arrow = "aria-disabled:cursor-not-allowed aria-disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="flex">
        <IconButton size="sm" tone="ghost" label={t.up(name)} aria-disabled={first || undefined} className={arrow} onClick={() => !first && onMove(-1)}>
          <ArrowUp aria-hidden="true" />
        </IconButton>
        <IconButton size="sm" tone="ghost" label={t.down(name)} aria-disabled={last || undefined} className={arrow} onClick={() => !last && onMove(1)}>
          <ArrowDown aria-hidden="true" />
        </IconButton>
      </div>
      <Switch
        id={`active-${items.length}-${name}`.replace(/\s+/g, "-")}
        label={t.activeLabel(name)}
        hideLabel
        checked={on}
        onCheckedChange={(next) => {
          if (pending) return;
          run(() => {
            setOn(next);
            return onActive(next);
          });
        }}
      />
      <span aria-hidden="true" className="w-15 text-small text-text">{on ? t.active : t.inactive}</span>
      <ActionMenu label={t.menu(name)} items={items} />
      {error && <FormAlert tone="error" title={error} className="basis-full" />}
    </div>
  );
}

/** Add or rename a category or subcategory. */
function NameDialog({
  title,
  confirmLabel,
  withSlug = false,
  name: startName = "",
  isActive: startActive = true,
  save,
  onClose,
}: {
  title: string;
  confirmLabel: string;
  withSlug?: boolean;
  name?: string;
  isActive?: boolean;
  save: (input: { name: string; slug: string; isActive: boolean }) => Promise<AdminFormState>;
  onClose: () => void;
}) {
  const { run, pending, state } = useSettingAction();
  const [name, setName] = useState(startName);
  const [slug, setSlug] = useState("");
  const [isActive, setIsActive] = useState(startActive);
  const errors = state.fieldErrors ?? {};
  return (
    <ConfirmDialog
      title={title}
      confirmLabel={confirmLabel}
      pending={pending}
      error={state.status === "error" && !state.fieldErrors ? state.message : undefined}
      onConfirm={() => run(() => save({ name, slug, isActive }), onClose)}
      onClose={onClose}
    >
      <Input
        id="category-name"
        label={t.name}
        requiredMark
        required
        maxLength={CATEGORY_LIMITS.nameMax}
        autoComplete="off"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={errors.name}
      />
      {withSlug && (
        <Input
          id="category-slug"
          label={t.slug}
          hint={t.slugHint}
          maxLength={CATEGORY_LIMITS.slugMax}
          autoComplete="off"
          value={slug}
          onChange={(event) => setSlug(event.target.value)}
          error={errors.slug}
        />
      )}
      <Switch id="category-active" label={t.isActive} checked={isActive} onCheckedChange={setIsActive} />
    </ConfirmDialog>
  );
}
