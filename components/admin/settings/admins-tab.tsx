"use client";

import { useState } from "react";
import { Ban, Check, CircleCheck, CircleHelp, KeyRound, LogOut, Minus, Pencil, Power, ShieldCheck, Trash2, UserPlus, UsersRound } from "lucide-react";
import { FormAlert } from "@/components/forms/form-alert";
import { ActionMenu, type ActionMenuItem } from "@/components/ui/action-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { WorkerAvatar } from "@/components/account/worker-avatar";
import { formatAccountDate } from "@/lib/account";
import { ADMIN_PERMISSIONS, ADMIN_ROLES } from "@/lib/admin-access";
import type { AdminPerson } from "@/lib/admin-settings";
import { ADMIN_TEXT } from "@/lib/constants";
import { grantAdminRole, removeAdmin, setAdminActive, signOutAdmin, updateAdmin } from "@/lib/services/admin-settings-actions";
import { ActionDialog } from "./confirm-controls";
import { SettingsSection } from "./settings-frame";
import { useSettingAction } from "./use-setting-action";

const t = ADMIN_TEXT.settings.admins;
const roleOptions = ADMIN_ROLES.map((r) => ({ value: r, label: ADMIN_TEXT.roles[r] }));

export const adminName = (p: AdminPerson): string => p.name || p.email || t.unnamed;

type Open = { kind: "edit" | "active" | "sign-out" | "remove"; person: AdminPerson } | { kind: "add" } | null;

export function AdminsTab({
  people,
  twoFactor,
  roles,
}: {
  people: readonly AdminPerson[];
  /** By user id. Someone who is missing could not be checked. */
  twoFactor: Record<string, boolean>;
  /** null when they could not be read. */
  roles: readonly { role: string; permissions: string[] }[] | null;
}) {
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);

  const menu = (person: AdminPerson): ActionMenuItem[] => [
    { key: "edit", label: t.edit, icon: <Pencil />, onSelect: () => setOpen({ kind: "edit", person }) },
    // Nobody can change their own access.
    ...(person.isMe
      ? []
      : [
          {
            key: "active",
            label: person.isActive ? t.turnOff : t.turnOn,
            icon: person.isActive ? <Ban /> : <Power />,
            onSelect: () => setOpen({ kind: "active", person }),
          },
          { key: "sign-out", label: t.signOut, icon: <LogOut />, onSelect: () => setOpen({ kind: "sign-out", person }) },
          { key: "remove", label: t.remove, icon: <Trash2 />, danger: true, onSelect: () => setOpen({ kind: "remove", person }) },
        ]),
  ];
  const th = "px-4 py-3 text-left font-semibold text-navy";

  return (
    <>
      <SettingsSection
        id="admins-title"
        title={t.title}
        text={t.text}
        icon={<UsersRound />}
        action={
          <Button size="md" leadingIcon={<UserPlus aria-hidden="true" />} onClick={() => setOpen({ kind: "add" })}>
            {t.add}
          </Button>
        }
      >
        <ul aria-label={t.listLabel} className="flex flex-col divide-y divide-border xl:hidden">
          {people.map((p) => (
            <li key={p.id} className="flex items-start gap-3 py-4 first:pt-0 last:pb-0">
              <WorkerAvatar name={adminName(p)} photo={null} size="ml" />
              <div className="flex min-w-0 flex-1 flex-col gap-2 text-small">
                <Person person={p} />
                <p className="text-navy">{ADMIN_TEXT.roles[p.role]}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <StateBadge active={p.isActive} />
                  <TwoFactorBadge on={twoFactor[p.id]} label />
                </div>
              </div>
              <ActionMenu label={t.menu(adminName(p))} items={menu(p)} />
            </li>
          ))}
        </ul>
        <table className="w-full text-small max-xl:hidden">
          <caption className="sr-only">{t.listLabel}</caption>
          <thead className="bg-surface-muted">
            <tr>
              <th scope="col" className={`${th} rounded-l-control`}>{t.columns.person}</th>
              <th scope="col" className={th}>{t.columns.role}</th>
              <th scope="col" className={th}>{t.columns.state}</th>
              <th scope="col" className={th}>{t.columns.twoFactor}</th>
              <th scope="col" className={th}>{t.columns.since}</th>
              <th scope="col" className="rounded-r-control">
                <span className="sr-only">{t.columns.actions}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id} className="border-b border-border last:border-0 [&>td]:px-4 [&>td]:py-3">
                <td>
                  <div className="flex items-center gap-3">
                    <WorkerAvatar name={adminName(p)} photo={null} size="ml" />
                    <Person person={p} />
                  </div>
                </td>
                <td className="text-navy">{ADMIN_TEXT.roles[p.role]}</td>
                <td><StateBadge active={p.isActive} /></td>
                <td><TwoFactorBadge on={twoFactor[p.id]} /></td>
                <td className="whitespace-nowrap text-text">{formatAccountDate(p.createdAt)}</td>
                <td><ActionMenu label={t.menu(adminName(p))} items={menu(p)} className="flex justify-end" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </SettingsSection>

      <RolesTable roles={roles} />

      {open?.kind === "add" && <AddDialog onClose={close} />}
      {open?.kind === "edit" && <EditDialog person={open.person} onClose={close} />}
      {open?.kind === "active" && (
        <ActionDialog
          ask={
            open.person.isActive
              ? { title: t.turnOffTitle(adminName(open.person)), text: t.turnOffText, label: t.turnOff, danger: true }
              : { title: t.turnOnTitle(adminName(open.person)), text: t.turnOnText, label: t.turnOn }
          }
          action={() => setAdminActive(open.person.id, !open.person.isActive)}
          onClose={close}
        />
      )}
      {open?.kind === "sign-out" && (
        <ActionDialog
          ask={{ title: t.signOutTitle(adminName(open.person)), text: t.signOutText, label: t.signOut, danger: true }}
          action={() => signOutAdmin(open.person.id)}
          onClose={close}
        />
      )}
      {open?.kind === "remove" && (
        <ActionDialog
          ask={{ title: t.removeTitle(adminName(open.person)), text: t.removeText, label: t.remove, danger: true }}
          action={() => removeAdmin(open.person.id)}
          onClose={close}
        />
      )}
    </>
  );
}

function Person({ person: p }: { person: AdminPerson }) {
  return (
    <div className="min-w-0">
      <p className="font-semibold break-words text-navy">
        {p.name || t.unnamed}
        {p.isMe && <span className="font-normal text-text"> ({t.you})</span>}
      </p>
      <p className="break-all text-text">{p.email}</p>
    </div>
  );
}

function StateBadge({ active }: { active: boolean }) {
  return active ? (
    <Badge tone="success" icon={<CircleCheck />}>{t.active}</Badge>
  ) : (
    <Badge tone="error" icon={<Ban />}>{t.turnedOff}</Badge>
  );
}

/** undefined: Clerk could not be asked. */
export function TwoFactorBadge({ on, label = false }: { on: boolean | null | undefined; label?: boolean }) {
  const prefix = label ? `${t.columns.twoFactor}: ` : "";
  if (on === undefined || on === null) return <Badge icon={<CircleHelp />}>{prefix + t.twoFactorUnknown}</Badge>;
  return on ? (
    <Badge tone="success" icon={<ShieldCheck />}>{prefix + t.twoFactorOn}</Badge>
  ) : (
    <Badge tone="warning" icon={<KeyRound />}>{prefix + t.twoFactorOff}</Badge>
  );
}

function AddDialog({ onClose }: { onClose: () => void }) {
  const { run, pending, state } = useSettingAction();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const errors = state.fieldErrors ?? {};
  return (
    <ConfirmDialog
      title={t.addTitle}
      description={t.addText}
      confirmLabel={t.add}
      pending={pending}
      error={state.fieldErrors ? undefined : state.message}
      onConfirm={() => run(() => grantAdminRole(email, role), onClose)}
      onClose={onClose}
    >
      <Input
        id="admin-email"
        type="email"
        label={t.email}
        requiredMark
        required
        autoComplete="off"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={errors.email}
      />
      <Select
        id="admin-role"
        label={t.role}
        requiredMark
        required
        placeholder={t.rolePlaceholder}
        options={roleOptions}
        value={role}
        onChange={(event) => setRole(event.target.value)}
        error={errors.role}
      />
    </ConfirmDialog>
  );
}

function EditDialog({ person, onClose }: { person: AdminPerson; onClose: () => void }) {
  const { run, pending, state } = useSettingAction();
  const [name, setName] = useState(person.name);
  const [role, setRole] = useState<string>(person.role);
  return (
    <ConfirmDialog
      title={t.editTitle(adminName(person))}
      confirmLabel={ADMIN_TEXT.settings.save.save}
      pending={pending}
      error={state.status === "error" && !state.fieldErrors ? state.message : undefined}
      onConfirm={() => run(() => updateAdmin(person.id, name, role), onClose)}
      onClose={onClose}
    >
      <Input
        id="admin-name"
        label={t.name}
        requiredMark
        required
        maxLength={80}
        autoComplete="off"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={state.fieldErrors?.name}
      />
      <Select
        id="admin-edit-role"
        label={t.role}
        disabled={person.isMe}
        hint={person.isMe ? t.ownRole : undefined}
        options={roleOptions}
        value={role}
        onChange={(event) => setRole(event.target.value)}
      />
    </ConfirmDialog>
  );
}

function RolesTable({ roles }: { roles: readonly { role: string; permissions: string[] }[] | null }) {
  const th = "p-3 font-semibold text-navy";
  return (
    <SettingsSection id="roles-title" title={t.rolesTitle} text={t.rolesText} icon={<ShieldCheck />}>
      {roles === null ? (
        <FormAlert tone="error" title={ADMIN_TEXT.errors.loadTitle} />
      ) : (
        <div className="overflow-x-auto" role="region" aria-labelledby="roles-title" tabIndex={0}>
          <table className="w-full min-w-120 text-small">
            <thead className="bg-surface-muted">
              <tr>
                <td className="rounded-l-control" />
                {ADMIN_ROLES.map((r) => (
                  <th key={r} scope="col" className={`${th} text-center last:rounded-r-control`}>
                    {ADMIN_TEXT.roles[r]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ADMIN_PERMISSIONS.map((p) => (
                <tr key={p} className="border-b border-border last:border-0">
                  <th scope="row" className={`${th} text-left font-medium`}>{t.permissions[p]}</th>
                  {ADMIN_ROLES.map((r) => {
                    const yes = roles.find((x) => x.role === r)?.permissions.includes(p) ?? false;
                    return (
                      <td key={r} className="p-3 text-center">
                        <span className="inline-flex items-center gap-1.5 text-navy [&_svg]:size-4.5">
                          {yes ? <Check aria-hidden="true" className="text-green" /> : <Minus aria-hidden="true" className="text-muted" />}
                          {yes ? t.yes : t.no}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SettingsSection>
  );
}
