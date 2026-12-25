import type { NextRequest } from "next/server";
import { isWorkerUuid } from "@/lib/contact-unlock";
import { isBot } from "@/lib/profile-views";
import { isSameOrigin } from "@/lib/same-origin";
import { recordWorkerView } from "@/lib/services/profile-views";

/**
 * Counts one view of a public profile (spec 0015). The browser sends it after
 * the page opens. The answer is always the same, so it tells nobody whether a
 * worker exists. The database decides what counts.
 */
export async function POST(request: NextRequest, { params }: RouteContext<"/workers/[id]/view">) {
  const { id } = await params;
  if (isSameOrigin(request.headers) && isWorkerUuid(id) && !isBot(request.headers.get("user-agent"))) {
    await recordWorkerView(id);
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
