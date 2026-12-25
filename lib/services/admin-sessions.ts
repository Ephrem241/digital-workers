import "server-only";
import { auth, clerkClient } from "@clerk/nextjs/server";
import type { SignInState } from "@/lib/admin-settings";
import { isClerkConfigured } from "@/lib/clerk";

/*
 * What Clerk knows about admins' sign in (spec 0016). Clerk owns sign in, so
 * nothing here is stored. Callers check the `roles` permission first.
 */

const UNKNOWN: SignInState = { twoFactor: null, sessions: null };
/** Clerk limits requests per second, so sessions are read for this many admins. */
const MAX_SESSION_READS = 20;

/** Two-factor state by user id. Missing ids could not be checked. */
export async function readTwoFactor(userIds: readonly string[]): Promise<Record<string, boolean>> {
  if (!isClerkConfigured() || userIds.length === 0) return {};
  try {
    const client = await clerkClient();
    const { data } = await client.users.getUserList({ userId: [...userIds], limit: Math.min(userIds.length, 500) });
    return Object.fromEntries(data.map((u) => [u.id, u.twoFactorEnabled]));
  } catch {
    return {};
  }
}

/** Two-factor and open sessions by user id. */
export async function readSignIns(userIds: readonly string[]): Promise<Record<string, SignInState>> {
  if (!isClerkConfigured()) return {};
  const [twoFactor, sessions] = await Promise.all([
    readTwoFactor(userIds),
    Promise.all(userIds.slice(0, MAX_SESSION_READS).map(readSessions)),
  ]);
  return Object.fromEntries(
    userIds.map((id, i) => [id, { ...UNKNOWN, twoFactor: twoFactor[id] ?? null, sessions: sessions[i] ?? null }]),
  );
}

async function readSessions(userId: string): Promise<SignInState["sessions"]> {
  try {
    const client = await clerkClient();
    const { data } = await client.sessions.getSessionList({ userId, status: "active", limit: 20 });
    return data.map((s) => {
      const a = s.latestActivity;
      return {
        id: s.id,
        lastActiveAt: s.lastActiveAt,
        device: [a?.browserName, a?.deviceType].filter(Boolean).join(", "),
        place: [a?.city, a?.country].filter(Boolean).join(", "),
      };
    });
  } catch {
    return null;
  }
}

/** End every open session of one person. false when Clerk could not do all of it. */
export async function endAllSessions(userId: string): Promise<boolean> {
  if (!isClerkConfigured()) return false;
  try {
    const client = await clerkClient();
    // A person can have more sessions than one page holds.
    for (let round = 0; round < 10; round++) {
      const { data } = await client.sessions.getSessionList({ userId, status: "active", limit: 100 });
      if (data.length === 0) return true;
      await Promise.all(data.map((s) => client.sessions.revokeSession(s.id)));
    }
    return false;
  } catch {
    return false;
  }
}

/** Did this session use a second factor? Only for the page's text: the database decides. */
export async function usedSecondFactor(): Promise<boolean> {
  if (!isClerkConfigured()) return false;
  const { factorVerificationAge } = await auth();
  return (factorVerificationAge?.[1] ?? -1) >= 0;
}
