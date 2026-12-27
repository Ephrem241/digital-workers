import { bellItems } from "@/lib/admin-notifications";
import { getAdminAccess } from "@/lib/services/admin";
import { getUnreadNotifications } from "@/lib/services/admin-notifications";

/**
 * What the bell shows, for the signed-in admin only (spec 0018). The bell
 * asks for it when a new notification arrives, instead of refreshing the
 * whole page: that could reset a form the admin is filling in.
 */
export async function GET() {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  const access = await getAdminAccess();
  if (!access || access.blocked) return Response.json(null, { status: 403, headers });
  const unread = await getUnreadNotifications();
  if (!unread) return Response.json(null, { status: 503, headers });
  return Response.json({ unread: unread.unread, items: bellItems(unread.items, access, new Date()) }, { headers });
}
