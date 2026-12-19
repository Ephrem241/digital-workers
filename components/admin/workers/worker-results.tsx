"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BadgeCheck, CircleCheck, Eye, MapPin, Pencil, PhoneOff, RotateCcw, X } from "lucide-react";
import { CategoryIcon } from "@/components/categories/category-icon";
import { ActionMenu, type ActionMenuItem } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import type { AdminWorkerListItem } from "@/lib/admin";
import {
  availableActions,
  nextStep,
  WORKER_ACTIONS,
  publishState,
  workerCode,
  type AdminWorkerView,
  type WorkerAction,
} from "@/lib/admin-workers";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";
import { formatEtb } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { PublishBadge, VerificationBadge } from "../status-badges";
import { ActionIcon } from "./action-icon";
import { AdminPhoto, PrivatePhotos } from "./private-photos";
import { WorkerActionDialog } from "./worker-action-dialog";

const t = ADMIN_TEXT.workers;

type Open = { action: WorkerAction; workers: readonly AdminWorkerListItem[] };

/**
 * The workers on this page, with selection, row actions and the bulk bar.
 * A table where there is room for its nine columns, cards below that and in
 * grid view. Render it with a `key` per page, so a selection never carries
 * over to other workers.
 */
export function WorkerResults({ workers, view }: { workers: readonly AdminWorkerListItem[]; view: AdminWorkerView }) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [open, setOpen] = useState<Open | null>(null);
  // Only workers still on the page count: an action can take one out of the filter.
  const chosen = workers.filter((w) => selected.has(w.id));
  const all = chosen.length === workers.length;

  const toggle = (id: string) =>
    setSelected((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const toggleAll = () => setSelected(all ? new Set() : new Set(workers.map((w) => w.id)));

  const row = (w: AdminWorkerListItem): RowProps => ({
    worker: w,
    checked: selected.has(w.id),
    onToggle: () => toggle(w.id),
    onAction: (action) => setOpen({ action, workers: [w] }),
  });
  const selectAll = (
    <SelectBox label={t.selectAll} checked={all} mixed={chosen.length > 0 && !all} onChange={toggleAll} />
  );

  return (
    <PrivatePhotos photoIds={workers.flatMap((w) => (w.photoKey || !w.mainPhotoId ? [] : [w.mainPhotoId]))}>
      <div className="@container flex flex-col gap-4">
        {chosen.length > 0 && (
          <BulkBar
            count={chosen.length}
            onAction={(action) => setOpen({ action, workers: chosen })}
            onClear={() => setSelected(new Set())}
          />
        )}

        {view === "list" && (
          <div className="rounded-card border border-border bg-surface shadow-sm @max-4xl:hidden">
            <table className="w-full text-small">
              <caption className="sr-only">{t.tableLabel}</caption>
              <thead className="bg-navy-50 text-left text-navy [&_th]:px-2 [&_th]:py-2 [&_th]:font-semibold">
                <tr>
                  <th scope="col" className="w-12 rounded-tl-card pl-3!">
                    {selectAll}
                  </th>
                  <th scope="col">{t.columns.profile}</th>
                  <th scope="col">{t.columns.name}</th>
                  <th scope="col">{t.columns.profession}</th>
                  <th scope="col">{t.columns.location}</th>
                  <th scope="col">{t.columns.experience}</th>
                  <th scope="col">{t.columns.status}</th>
                  <th scope="col">{t.columns.price}</th>
                  <th scope="col" className="rounded-tr-card">
                    {t.columns.actions}
                  </th>
                </tr>
              </thead>
              <tbody>
                {workers.map((w) => (
                  <TableRow key={w.id} {...row(w)} />
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className={cn("flex flex-col gap-3", view === "list" && "@4xl:hidden")}>
          <div className="flex items-center gap-1 text-small font-medium text-navy">
            {selectAll}
            <span aria-hidden="true">{t.selectAll}</span>
          </div>
          <ul className="grid gap-4 @xl:grid-cols-2 @5xl:grid-cols-3">
            {workers.map((w) => (
              <WorkerCard key={w.id} {...row(w)} />
            ))}
          </ul>
        </div>
      </div>

      {open && (
        <WorkerActionDialog
          action={open.action}
          targets={open.workers.map((w) => ({ id: w.id, name: w.displayName, unlockPriceSantim: w.unlockPriceSantim }))}
          onClose={(changed) => {
            setOpen(null);
            if (changed && open.workers.length > 1) setSelected(new Set());
          }}
        />
      )}
    </PrivatePhotos>
  );
}

type RowProps = {
  worker: AdminWorkerListItem;
  checked: boolean;
  onToggle: () => void;
  onAction: (action: WorkerAction) => void;
};

/** A 20px checkbox in a 44px hit area. */
function SelectBox({
  label,
  checked,
  mixed = false,
  onChange,
}: {
  label: string;
  checked: boolean;
  mixed?: boolean;
  onChange: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = mixed;
  }, [mixed]);
  return (
    <label className="-m-1 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center">
      <input
        ref={ref}
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={onChange}
        className="size-5 cursor-pointer accent-green"
      />
    </label>
  );
}

type WorkerOnly = Pick<RowProps, "worker">;

function Name({ worker: w }: WorkerOnly) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="flex items-center gap-1.5 text-body font-semibold text-navy">
        <span className="min-w-0 break-words">{w.displayName}</span>
        {w.verificationStatus === "verified" && (
          <BadgeCheck
            role="img"
            aria-hidden="false"
            aria-label={t.verifiedMark}
            className="size-5 shrink-0 fill-green text-white"
          />
        )}
      </span>
      <span className="text-caption whitespace-nowrap text-muted">{t.code(workerCode(w.workerNumber))}</span>
    </span>
  );
}

function Profession({ worker: w }: WorkerOnly) {
  return (
    <span className="inline-flex max-w-full flex-col items-start gap-1">
      <span className="inline-flex max-w-full items-center gap-2 rounded-full bg-navy-50 px-3 py-1.5 text-small font-semibold text-navy">
        <CategoryIcon slug={w.categorySlug} className="size-4 shrink-0" />
        <span className="min-w-0 break-words">{w.profession}</span>
      </span>
      {w.specialization && <span className="px-1 text-caption break-words text-muted">{w.specialization}</span>}
    </span>
  );
}

function Status({ worker: w }: WorkerOnly) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <VerificationBadge status={w.verificationStatus} />
      {!w.isListed && <PublishBadge state={publishState(w)} />}
    </span>
  );
}

function NoPhone() {
  return (
    <span className="inline-flex items-center gap-1 text-caption text-muted">
      <PhoneOff aria-hidden="true" className="size-3.5 shrink-0" />
      {t.noPhone}
    </span>
  );
}

const small =
  "relative inline-flex h-9 items-center justify-center gap-1.5 rounded-control border px-2.5 text-small font-semibold whitespace-nowrap shadow-sm transition-colors pointer-coarse:min-h-11 [&_svg]:size-4 [&_svg]:shrink-0";
const plain = cn(small, "border-border bg-surface text-navy hover:border-green");
const strong = cn(small, "border-transparent bg-green-50 text-green-700 hover:bg-green-100");

/** View, the most useful next step, and the rest behind "…". */
function RowActions({
  worker: w,
  onAction,
  grow = false,
}: Pick<RowProps, "worker" | "onAction"> & { grow?: boolean }) {
  const step = nextStep(w);
  const items: ActionMenuItem[] = [
    ...(step === "edit"
      ? []
      : [{ key: "edit", label: t.edit, icon: <Pencil />, href: ROUTES.adminEditWorker(w.id) }]),
    ...availableActions(w)
      .filter((a) => a !== "restore")
      .map((a) => ({
        key: a,
        label: ADMIN_TEXT.workerActions.names[a],
        icon: <ActionIcon action={a} />,
        danger: a === "suspend",
        onSelect: () => onAction(a),
      })),
  ];
  const wide = grow && "flex-1";
  return (
    <div className="flex items-center gap-2">
      <Link href={ROUTES.adminWorker(w.id)} aria-label={t.viewOf(w.displayName)} className={cn(plain, wide)}>
        <Eye aria-hidden="true" />
        {t.view}
      </Link>
      {step === "verify" && (
        <Link href={ROUTES.adminWorkerReview(w.id)} aria-label={t.verifyOf(w.displayName)} className={cn(strong, wide)}>
          <CircleCheck aria-hidden="true" />
          {t.verify}
        </Link>
      )}
      {step === "restore" && (
        <button
          type="button"
          onClick={() => onAction("restore")}
          aria-label={t.restoreOf(w.displayName)}
          className={cn(strong, wide)}
        >
          <RotateCcw aria-hidden="true" />
          {t.restore}
        </button>
      )}
      {step === "edit" && (
        <Link href={ROUTES.adminEditWorker(w.id)} aria-label={t.editOf(w.displayName)} className={cn(plain, wide)}>
          <Pencil aria-hidden="true" />
          {t.edit}
        </Link>
      )}
      <ActionMenu label={t.more(w.displayName)} items={items} />
    </div>
  );
}

function TableRow({ worker: w, checked, onToggle, onAction }: RowProps) {
  return (
    <tr className={cn("border-t border-border [&>td]:px-2 [&>td]:py-2", checked && "bg-green-50")}>
      <td className="pl-3!">
        <SelectBox label={t.select(w.displayName)} checked={checked} onChange={onToggle} />
      </td>
      <td>
        <AdminPhoto
          name={w.displayName}
          photoKey={w.photoKey}
          photoId={w.mainPhotoId}
          sizes="64px"
          className="size-14 rounded-full @6xl:size-16"
        />
      </td>
      <th scope="row" className="px-2 py-2 text-left font-normal">
        <Name worker={w} />
        {!w.hasPhone && <NoPhone />}
      </th>
      <td>
        <Profession worker={w} />
      </td>
      <td>
        <span className="inline-flex items-center gap-1.5">
          <MapPin aria-hidden="true" className="size-4 shrink-0 text-green" />
          {w.location}
        </span>
      </td>
      <td className="whitespace-nowrap">{t.experience(w.yearsExperience)}</td>
      <td>
        <Status worker={w} />
      </td>
      <td className="font-bold whitespace-nowrap text-navy tabular-nums">{formatEtb(w.unlockPriceSantim)}</td>
      <td>
        <RowActions worker={w} onAction={onAction} />
      </td>
    </tr>
  );
}

function WorkerCard({ worker: w, checked, onToggle, onAction }: RowProps) {
  return (
    <li
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-card border p-4 text-small shadow-sm",
        checked ? "border-green bg-green-50" : "border-border bg-surface",
      )}
    >
      <div className="flex items-start gap-3">
        <AdminPhoto
          name={w.displayName}
          photoKey={w.photoKey}
          photoId={w.mainPhotoId}
          sizes="64px"
          className="size-16 rounded-full"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1 pt-1">
          <Name worker={w} />
          {!w.hasPhone && <NoPhone />}
        </div>
        <SelectBox label={t.select(w.displayName)} checked={checked} onChange={onToggle} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Profession worker={w} />
        <Status worker={w} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span className="inline-flex items-center gap-1.5">
          <MapPin aria-hidden="true" className="size-4 shrink-0 text-green" />
          {w.location} · {t.experience(w.yearsExperience)}
        </span>
        <span className="text-body font-bold text-navy tabular-nums">{formatEtb(w.unlockPriceSantim)}</span>
      </div>
      <div className="mt-auto border-t border-border pt-3">
        <RowActions worker={w} onAction={onAction} grow />
      </div>
    </li>
  );
}

function BulkBar({
  count,
  onAction,
  onClear,
}: {
  count: number;
  onAction: (action: WorkerAction) => void;
  onClear: () => void;
}) {
  return (
    <div
      role="region"
      aria-label={t.bulk.label}
      className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-card border border-green bg-surface p-3 shadow-card"
    >
      <p role="status" className="mr-2 text-small font-bold text-navy">
        {t.bulk.selected(count)}
      </p>
      {WORKER_ACTIONS.map((action) => (
        <button key={action} type="button" onClick={() => onAction(action)} className={plain}>
          <ActionIcon action={action} />
          {ADMIN_TEXT.workerActions.names[action]}
        </button>
      ))}
      <Button variant="ghost" size="sm" onClick={onClear} leadingIcon={<X aria-hidden="true" />} className="ml-auto">
        {t.bulk.clear}
      </Button>
    </div>
  );
}
