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
  | "sessions_revoked"
  | "broker_connected"
  | "broker_key_replaced"
  | "broker_proxy_changed"
  | "broker_key_rejected"
  | "broker_removed"
  | "broker_disabled"
  | "broker_enabled";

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

// ---- user management (admins) -------------------------------------------------------------

export async function listUsers(db: Db): Promise<User[]> {
  const { rows } = await db.query<UserRow>(`SELECT ${USER_COLUMNS} FROM users u ORDER BY u.disabled_at IS NOT NULL, u.role, lower(u.name), u.id`);
  return rows.map(toUser);
}

/** Run `fn` in a transaction on one client. */
export async function withTransaction<T>(pool: Pool, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/** Refused account changes, with a message for the admin. */
export class AccountRuleError extends Error {}

/**
 * Inside a transaction: lock the active admins, so two admins demoting or disabling each other at
 * the same moment can't leave nobody able to manage accounts.
 */
async function lockActiveAdmins(client: PoolClient): Promise<number[]> {
  const { rows } = await client.query<{ id: string }>("SELECT id FROM users WHERE role = 'admin' AND disabled_at IS NULL ORDER BY id FOR UPDATE");
  return rows.map((r) => Number(r.id));
}

async function lockUser(client: PoolClient, userId: number): Promise<UserWithHash> {
  const { rows } = await client.query<UserRow>(`SELECT ${USER_COLUMNS}, u.password_hash FROM users u WHERE u.id = $1 FOR UPDATE`, [userId]);
  if (!rows[0]) throw new AccountRuleError("That account no longer exists.");
  return { ...toUser(rows[0]), passwordHash: rows[0].password_hash as string };
}

/** Whether taking `target` out of the active admins would leave none. */
function wouldLeaveNoAdmin(activeAdmins: number[], target: User): boolean {
  return target.role === "admin" && !target.disabled && activeAdmins.filter((id) => id !== target.id).length === 0;
}

/** Change a user's role. An admin can't change their own, and the last active admin stays an admin. */
export async function changeRole(pool: Pool, actorId: number, userId: number, role: Role, ip: string | null): Promise<User> {
  if (!ROLES.includes(role)) throw new AccountRuleError("Unknown role.");
  if (actorId === userId) throw new AccountRuleError("You can't change your own role. Ask another admin.");
  return withTransaction(pool, async (client) => {
    const admins = await lockActiveAdmins(client);
    const target = await lockUser(client, userId);
    if (target.role === role) return target;
    if (role !== "admin" && wouldLeaveNoAdmin(admins, target)) throw new AccountRuleError("This is the last active admin. Make someone else an admin first.");
    await client.query("UPDATE users SET role = $2, updated_at = now() WHERE id = $1", [userId, role]);
    await audit(client, { action: "role_changed", actorId, targetId: userId, ip, detail: { from: target.role, to: role } });
    return { ...target, role };
  });
}

/**
 * Disable or enable an account. Disabling signs it out everywhere at once; its data stays. An admin
 * can't disable themselves, nor the last active admin.
 */
export async function setDisabled(pool: Pool, actorId: number, userId: number, disabled: boolean, ip: string | null): Promise<User> {
  if (actorId === userId && disabled) throw new AccountRuleError("You can't disable your own account.");
  return withTransaction(pool, async (client) => {
    const admins = await lockActiveAdmins(client);
    const target = await lockUser(client, userId);
    if (target.disabled === disabled) return target;
    if (disabled && wouldLeaveNoAdmin(admins, target)) throw new AccountRuleError("This is the last active admin, so it can't be disabled.");
    await client.query(`UPDATE users SET disabled_at = ${disabled ? "now()" : "NULL"}, updated_at = now() WHERE id = $1`, [userId]);
    const revoked = disabled ? await revokeUserSessions(client, userId) : 0;
    await audit(client, { action: disabled ? "user_disabled" : "user_enabled", actorId, targetId: userId, ip, detail: disabled ? { sessions: revoked } : {} });
    return { ...target, disabled };
  });
}

/**
 * Give a user a new temporary password: they must choose their own at next sign-in, and their
 * sessions end. For one's own password, use the change-password page instead.
 */
export async function resetPassword(pool: Pool, actorId: number, userId: number, passwordHash: string, ip: string | null): Promise<User> {
  if (actorId === userId) throw new AccountRuleError("Use Change password for your own account.");
  return withTransaction(pool, async (client) => {
    const target = await lockUser(client, userId);
    await setPassword(client, userId, passwordHash, true);
    const revoked = await revokeUserSessions(client, userId);
    await audit(client, { action: "password_reset", actorId, targetId: userId, ip, detail: { sessions: revoked } });
    return { ...target, mustChangePassword: true };
  });
}

export interface SessionInfo {
  id: number;
  createdAt: Date;
  lastSeenAt: Date;
  ip: string | null;
  userAgent: string | null;
}

/** A user's sessions that are still valid, most recent first. */
export async function listSessions(db: Db, userId: number, now = new Date()): Promise<SessionInfo[]> {
  const { rows } = await db.query<{ id: string; created_at: Date; last_seen_at: Date; ip: string | null; user_agent: string | null }>(
    `SELECT id, created_at, last_seen_at, ip, user_agent FROM sessions
      WHERE user_id = $1 AND expires_at > $2 AND last_seen_at > $3 ORDER BY last_seen_at DESC`,
    [userId, now, new Date(now.getTime() - SESSION_IDLE_MS)],
  );
  return rows.map((r) => ({ id: Number(r.id), createdAt: r.created_at, lastSeenAt: r.last_seen_at, ip: r.ip, userAgent: r.user_agent }));
}

/** Count of valid sessions per user, for the users list. */
export async function sessionCounts(db: Db, now = new Date()): Promise<Map<number, number>> {
  const { rows } = await db.query<{ user_id: string; n: string }>(
    "SELECT user_id, count(*) AS n FROM sessions WHERE expires_at > $1 AND last_seen_at > $2 GROUP BY user_id",
    [now, new Date(now.getTime() - SESSION_IDLE_MS)],
  );
  return new Map(rows.map((r) => [Number(r.user_id), Number(r.n)]));
}

export interface AuditEntry {
  id: number;
  at: Date;
  action: AuditAction;
  actor: { id: number; name: string; email: string } | null;
  target: { id: number; name: string; email: string } | null;
  ip: string | null;
  detail: Record<string, unknown>;
}

/** The newest audit entries, with the names of who did what to whom. */
export async function recentAudit(db: Db, limit = 50): Promise<AuditEntry[]> {
  const { rows } = await db.query<{
    id: string;
    at: Date;
    action: AuditAction;
    ip: string | null;
    detail: Record<string, unknown>;
    actor_id: string | null;
    actor_name: string | null;
    actor_email: string | null;
    target_id: string | null;
    target_name: string | null;
    target_email: string | null;
  }>(
    `SELECT a.id, a.at, a.action, a.ip, a.detail,
            a.actor_id, ua.name AS actor_name, ua.email AS actor_email,
            a.target_id, ut.name AS target_name, ut.email AS target_email
       FROM audit_log a
       LEFT JOIN users ua ON ua.id = a.actor_id
       LEFT JOIN users ut ON ut.id = a.target_id
      ORDER BY a.at DESC, a.id DESC
      LIMIT $1`,
    [Math.min(Math.max(1, limit), 500)],
  );
  const who = (id: string | null, name: string | null, email: string | null) => (id && email ? { id: Number(id), name: name ?? "", email } : null);
  return rows.map((r) => ({
    id: Number(r.id),
    at: r.at,
    action: r.action,
    actor: who(r.actor_id, r.actor_name, r.actor_email),
    target: who(r.target_id, r.target_name, r.target_email),
    ip: r.ip,
    detail: r.detail ?? {},
  }));
}
