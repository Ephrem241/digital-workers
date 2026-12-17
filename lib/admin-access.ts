/**
 * Who the signed-in admin is and what they may use. Pure helpers, so this
 * file can be unit-tested.
 *
 * Which role has which permission is decided only in Postgres
 * (private.role_has_permission, migration 0014). The website receives the
 * permission list and hides what is not on it; the database enforces it.
 */

export const ADMIN_ROLES = ["super_admin", "admin", "finance_admin"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ADMIN_PERMISSIONS = ["workers", "customers", "finance", "roles"] as const;
export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

export type AdminAccess = {
  role: AdminRole;
  fullName: string;
  permissions: readonly AdminPermission[];
};

/** Row returned by `get_my_admin_access`. There is none for a non-admin. */
export type AdminAccessRow = { role: string; full_name: string | null; permissions: string[] | null };

/** null for anything that is not a known admin role, so a surprise denies. */
export function accessFromRow(row: AdminAccessRow | null | undefined): AdminAccess | null {
  if (!row || !(ADMIN_ROLES as readonly string[]).includes(row.role)) return null;
  const given = row.permissions ?? [];
  return {
    role: row.role as AdminRole,
    fullName: row.full_name ?? "",
    permissions: ADMIN_PERMISSIONS.filter((p) => given.includes(p)),
  };
}

export function can(access: Pick<AdminAccess, "permissions">, permission: AdminPermission): boolean {
  return access.permissions.includes(permission);
}
