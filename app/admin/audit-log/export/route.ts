import type { NextRequest } from "next/server";
import { readAuditFilters } from "@/lib/admin-audit";
import { ethiopianToday } from "@/lib/admin-dashboard";
import { ADMIN_TEXT } from "@/lib/constants";
import { toCsv } from "@/lib/csv";
import { isSameOrigin } from "@/lib/same-origin";
import { exportAuditEvents } from "@/lib/services/admin-audit";

const t = ADMIN_TEXT.auditLog.exportCsv;
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const refuse = (status: number, message: string) => new Response(message, { status, headers });

/**
 * The audit entries that match the filters, as CSV (spec 0017). POST, because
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
  const today = ethiopianToday(new Date());

  const result = await exportAuditEvents(readAuditFilters(raw, today));
  if (!result.ok) {
    if (result.reason === "signedOut") return refuse(401, t.signedOut);
    if (result.reason === "tooManyRows") return refuse(422, t.tooManyRows);
    const status = { forbidden: 403, tooManyRequests: 429 }[result.reason as string] ?? 500;
    return refuse(status, ADMIN_TEXT.errors[result.reason]);
  }

  return new Response(toCsv(t.columns, result.rows), {
    headers: {
      ...headers,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${t.fileName(today)}"`,
    },
  });
}
