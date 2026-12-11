/**
 * Accounts, sessions and the audit log in Postgres (tables from migration 002_auth). Plain
 * functions over a pool or client so tests can run them against a scratch database; the pages
 * and actions reach them through the DAL (dal.ts), which supplies the signed-in user.
 */
import { createHash, randomBytes } from "node:crypto";
import type { Pool, PoolClient } from "pg";

export type Db = Pool | PoolClient;
export type Role = "admin" | "trader";
export const ROLES: readonly Role[] = ["admin", "trader"];

export interface User {
  id: number;
  email: string;
  name: string;
  role: Role;
  mustChangePassword: boolean;
  disabled: boolean;
  createdAt: Date;
  lastLoginAt: Date | null;
}

/** A user row with the password hash, for sign-in only. Never passed to a page. */
export interface UserWithHash extends User {
  passwordHash: string;
}

/** Sessions last at most this long from sign-in… */
export const SESSION_MAX_AGE_MS = 7 * 24 * 3600_000;
/** …and end after this long without a request. */
export const SESSION_IDLE_MS = 24 * 3600_000;
/** last_seen_at is written at most this often, not on every request. */
export const SESSION_TOUCH_MS = 3600_000;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Loose on purpose: one @, something either side, a dot in the domain, no spaces. */
export function isEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: Role;
  must_change_password: boolean;
  disabled_at: Date | null;
  created_at: Date;
  last_login_at: Date | null;
  password_hash?: string;
}

const USER_COLUMNS = "u.id, u.email, u.name, u.role, u.must_change_password, u.disabled_at, u.created_at, u.last_login_at";

function toUser(r: UserRow): User {
  return {
    id: Number(r.id),
    email: r.email,
    name: r.name,
    role: r.role,
    mustChangePassword: r.must_change_password,
    disabled: r.disabled_at !== null,
    createdAt: r.created_at,
    lastLoginAt: r.last_login_at,
  };
}

export async function countUsers(db: Db): Promise<number> {
  const { rows } = await db.query<{ n: string }>("SELECT count(*) AS n FROM users");
  return Number(rows[0].n);
}

export async function findUserByEmail(db: Db, email: string): Promise<UserWithHash | null> {
  const { rows } = await db.query<UserRow>(`SELECT ${USER_COLUMNS}, u.password_hash FROM users u WHERE lower(u.email) = $1`, [
    normalizeEmail(email),
  ]);
  return rows[0] ? { ...toUser(rows[0]), passwordHash: rows[0].password_hash as string } : null;
}

export async function findUserById(db: Db, id: number): Promise<UserWithHash | null> {
  const { rows } = await db.query<UserRow>(`SELECT ${USER_COLUMNS}, u.password_hash FROM users u WHERE u.id = $1`, [id]);
  return rows[0] ? { ...toUser(rows[0]), passwordHash: rows[0].password_hash as string } : null;
}

export class EmailTaken extends Error {
  constructor(email: string) {
    super(`An account with ${email} already exists.`);
  }
}

export async function createUser(
  db: Db,
  input: { email: string; name: string; role: Role; passwordHash: string; mustChangePassword: boolean; createdBy: number | null },
): Promise<User> {
  try {
    const { rows } = await db.query<UserRow>(
      `INSERT INTO users AS u (email, name, role, password_hash, must_change_password, created_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${USER_COLUMNS}`,
      [normalizeEmail(input.email), input.name.trim(), input.role, input.passwordHash, input.mustChangePassword, input.createdBy],
    );
    return toUser(rows[0]);
  } catch (err) {
    if ((err as { code?: string }).code === "23505") throw new EmailTaken(normalizeEmail(input.email));
    throw err;
  }
}

export async function setPassword(db: Db, userId: number, passwordHash: string, mustChange: boolean): Promise<void> {
  await db.query("UPDATE users SET password_hash = $2, must_change_password = $3, updated_at = now() WHERE id = $1", [
    userId,
    passwordHash,
    mustChange,
  ]);
}

export async function markLoggedIn(db: Db, userId: number): Promise<void> {
  await db.query("UPDATE users SET last_login_at = now() WHERE id = $1", [userId]);
}

// ---- sessions ----------------------------------------------------------------------------

export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface SessionMeta {
  ip: string | null;
  userAgent: string | null;
}

/** Start a session; returns the cookie token (shown nowhere else) and when it expires. */
export async function createSession(db: Db, userId: number, meta: SessionMeta, now = new Date()): Promise<{ token: string; expiresAt: Date }> {
  const token = newSessionToken();
  const expiresAt = new Date(now.getTime() + SESSION_MAX_AGE_MS);
  await db.query(
    "INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at, ip, user_agent) VALUES ($1, $2, $3, $4, $3, $5, $6)",
    [hashToken(token), userId, now, expiresAt, meta.ip, meta.userAgent?.slice(0, 400) ?? null],
  );
  return { token, expiresAt };
}

export interface SessionUser {
  sessionId: number;
  user: User;
}

/**
 * The user signed in with `token`, or null when the session is unknown, expired, idle too long, or
 * its account is disabled. Read fresh on every request, so a role change, a disabled account or a
 * revoked session counts at once. Touches last_seen_at at most once an hour.
 */
export async function findSession(db: Db, token: string, now = new Date()): Promise<SessionUser | null> {
  if (!token || token.length > 100) return null;
  const { rows } = await db.query<UserRow & { session_id: string; last_seen_at: Date }>(
    `SELECT s.id AS session_id, s.last_seen_at, ${USER_COLUMNS}
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > $2 AND s.last_seen_at > $3 AND u.disabled_at IS NULL`,
    [hashToken(token), now, new Date(now.getTime() - SESSION_IDLE_MS)],
  );
  const row = rows[0];
  if (!row) return null;
  if (now.getTime() - row.last_seen_at.getTime() > SESSION_TOUCH_MS) {
    await db.query("UPDATE sessions SET last_seen_at = $2 WHERE id = $1", [row.session_id, now]);
  }
  return { sessionId: Number(row.session_id), user: toUser(row) };
}

export async function deleteSession(db: Db, token: string): Promise<void> {
  await db.query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
}

/** End a user's sessions, except `keepSessionId` (the browser that asked); returns how many. */
export async function revokeUserSessions(db: Db, userId: number, keepSessionId: number | null = null): Promise<number> {
  const { rowCount } = await db.query("DELETE FROM sessions WHERE user_id = $1 AND id IS DISTINCT FROM $2", [userId, keepSessionId]);
  return rowCount ?? 0;
}

/** Drop sessions past their expiry or idle limit. */
export async function purgeSessions(db: Db, now = new Date()): Promise<number> {
  const { rowCount } = await db.query("DELETE FROM sessions WHERE expires_at <= $1 OR last_seen_at <= $2", [
    now,
    new Date(now.getTime() - SESSION_IDLE_MS),
  ]);
  return rowCount ?? 0;
}

// ---- audit log and the sign-in limiter -----------------------------------------------------

export type AuditAction =
  | "login"
  | "login_failed"
  | "logout"
  | "password_changed"
  | "user_created"
  | "role_changed"
  | "user_disabled"
  | "user_enabled"
  | "password_reset"
  | "sessions_revoked";

export async function audit(
  db: Db,
  entry: { action: AuditAction; actorId?: number | null; targetId?: number | null; ip?: string | null; detail?: Record<string, unknown> },
): Promise<void> {
  await db.query("INSERT INTO audit_log (action, actor_id, target_id, ip, detail) VALUES ($1, $2, $3, $4, $5)", [
    entry.action,
    entry.actorId ?? null,
    entry.targetId ?? null,
    entry.ip ?? null,
    JSON.stringify(entry.detail ?? {}),
  ]);
}

/** Failed sign-ins allowed in the window, per email and per IP address, before further tries wait. */
export const LOGIN_LIMITS = { windowMs: 15 * 60_000, perEmail: 5, perIp: 20 };

/**
 * Whether another sign-in may be tried for this email from this address. Failures for an email
 * count only since that account's last successful sign-in, so a user who mistyped and then got in
 * starts afresh.
 */
export async function loginAllowed(db: Db, email: string, ip: string | null, lastLoginAt: Date | null, now = new Date()): Promise<boolean> {
  const windowStart = new Date(now.getTime() - LOGIN_LIMITS.windowMs);
  const emailSince = lastLoginAt && lastLoginAt > windowStart ? lastLoginAt : windowStart;
  const { rows } = await db.query<{ by_email: string; by_ip: string }>(
    `SELECT count(*) FILTER (WHERE detail->>'email' = $1 AND at > $2) AS by_email,
            count(*) FILTER (WHERE $3::text IS NOT NULL AND ip = $3) AS by_ip
       FROM audit_log WHERE action = 'login_failed' AND at > $4`,
    [normalizeEmail(email), emailSince, ip, windowStart],
  );
  return Number(rows[0].by_email) < LOGIN_LIMITS.perEmail && Number(rows[0].by_ip) < LOGIN_LIMITS.perIp;
}
