"use client";

import { CsvExportButton } from "@/components/admin/csv-export-button";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";

/** Every entry that matches the current filters, as CSV. Needs the `roles` permission. */
export function AuditExportButton(props: { params: Readonly<Record<string, string>>; disabled: boolean }) {
  return <CsvExportButton url={ROUTES.adminAuditExport} text={ADMIN_TEXT.auditLog.exportCsv} {...props} />;
}
