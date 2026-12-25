import type { NextRequest } from "next/server";
import { ethiopianToday } from "@/lib/admin-dashboard";
import { EXPORT_COLUMNS, readPaymentFilters } from "@/lib/admin-payments";
import { ADMIN_TEXT } from "@/lib/constants";
import { toCsv } from "@/lib/csv";
import { isSameOrigin } from "@/lib/same-origin";
import { exportAdminPayments } from "@/lib/services/admin";

const t = ADMIN_TEXT.payments.exportCsv;
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const refuse = (status: number, message: string) => new Response(message, { status, headers });

/**
 * The transactions that match the filters, as CSV (spec 0014). POST, because
 * every export is counted and logged. The database checks the permission.
 */
export async function POST(request: NextRequest) {
  // Another site must not be able to start an export with the admin's cookies.
  if (!isSameOrigin(request.headers)) return refuse(403, ADMIN_TEXT.errors.forbidden);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return refuse(400, ADMIN_TEXT.errors.invalid);
  }
  const raw = Object.fromEntries([...form].filter((e): e is [string, string] => typeof e[1] === "string"));

  const result = await exportAdminPayments(readPaymentFilters(raw));
  if (!result.ok) {
    if (result.reason === "signedOut") return refuse(401, t.signedOut);
    const status = { forbidden: 403, tooManyRows: 422, tooManyRequests: 429 }[result.reason as string] ?? 500;
    return refuse(status, ADMIN_TEXT.errors[result.reason]);
  }

  const csv = toCsv(EXPORT_COLUMNS.map(([key]) => t.columns[key]), result.rows);
  return new Response(csv, {
    headers: {
      ...headers,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${t.fileName(ethiopianToday(new Date()))}"`,
    },
  });
}
