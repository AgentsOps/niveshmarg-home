/**
 * The Data Access Layer for sign-in (Next's authentication guide): every page, Server Action and
 * Route Handler that needs a user goes through here. Proxy (src/proxy.ts) only redirects requests
 * with no cookie at all; the real check is this one, against the sessions table, on each request.
 */
import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import type { Pool } from "pg";
import { ensureSchema } from "@/server/db/migrate";
import { getPool } from "@/server/db/pool";
import { safeNext, sessionCookieName } from "./cookie";
import { findSession, type Role, type SessionMeta, type SessionUser, type User } from "./store";

/** Header Proxy sets to the requested path, so a stale cookie can still return the user there after sign-in. */
export const PATH_HEADER = "x-nm-path";

/** The pool with the schema in place, or null when this server has no database (sign-in is then off). */
export async function authDb(): Promise<Pool | null> {
  const pool = getPool();
  if (!pool) return null;
  await ensureSchema();
  return pool;
}

export async function sessionToken(): Promise<string | null> {
  return (await cookies()).get(sessionCookieName())?.value || null;
}

/** The signed-in session, or null. Read once per render. */
export const getSession = cache(async (): Promise<SessionUser | null> => {
  const token = await sessionToken();
  if (!token) return null;
  const db = await authDb();
  return db ? findSession(db, token) : null;
});

export async function getUser(): Promise<User | null> {
  return (await getSession())?.user ?? null;
}

export function loginPath(next: string | null | undefined): string {
  const safe = safeNext(next);
  return safe ? `/login?next=${encodeURIComponent(safe)}` : "/login";
}

/**
 * The signed-in user; without one, redirects to /login (and back here afterwards). A user who
 * must choose a new password is sent to do that first, except on that page itself.
 */
export async function requireUser(opts: { allowPasswordChange?: boolean } = {}): Promise<User> {
  const session = await getSession();
  const here = (await headers()).get(PATH_HEADER);
  if (!session) redirect(loginPath(here));
  if (session.user.mustChangePassword && !opts.allowPasswordChange) {
    const next = safeNext(here);
    redirect(next ? `/account/password?next=${encodeURIComponent(next)}` : "/account/password");
  }
  return session.user;
}

/** The signed-in user with this role; anyone else signed in gets the 403 page. */
export async function requireRole(role: Role): Promise<User> {
  const user = await requireUser();
  if (user.role !== role) forbidden();
  return user;
}

/** For Route Handlers: the user, or the 401 / 403 JSON response to return instead. */
export async function requireApiUser(): Promise<User | Response> {
  const session = await getSession();
  if (!session) return Response.json({ error: "Sign in to use this." }, { status: 401 });
  if (session.user.mustChangePassword) return Response.json({ error: "Choose a new password first." }, { status: 403 });
  return session.user;
}

/**
 * For long-lived responses (the live stream): a check that the session that opened it is still
 * signed in, to call now and then.
 */
export async function sessionProbe(): Promise<() => Promise<boolean>> {
  const token = await sessionToken();
  return async () => {
    if (!token) return false;
    const db = await authDb().catch(() => null);
    if (!db) return false;
    try {
      return (await findSession(db, token)) !== null;
    } catch {
      return true; // a database blip doesn't end the stream; the next check decides
    }
  };
}

/** The caller's address and browser, for the session row and the attempt limiter. */
export async function requestMeta(): Promise<SessionMeta> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || h.get("x-real-ip")?.trim() || null;
  return { ip: ip ? ip.slice(0, 64) : null, userAgent: h.get("user-agent") };
}
