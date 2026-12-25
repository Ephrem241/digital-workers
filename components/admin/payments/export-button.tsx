"use client";

import { CsvExportButton } from "@/components/admin/csv-export-button";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";

/** Every payment that matches the current filters, as CSV. */
export function ExportButton(props: { params: Readonly<Record<string, string>>; disabled: boolean }) {
  return <CsvExportButton url={ROUTES.adminPaymentsExport} text={ADMIN_TEXT.payments.exportCsv} {...props} />;
}
