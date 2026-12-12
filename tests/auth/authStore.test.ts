/**
 * Accounts and sessions against a real Postgres, when TEST_DATABASE_URL is set (a throwaway
 * database; these tests work in their own schema, auth_test, which they drop and recreate).
 */
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { bootstrapAdmin } from "@/server/auth/bootstrap";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import {
  audit,
  countUsers,
  createSession,
  createUser,
  EmailTaken,
  findSession,
  findUserByEmail,
  hashToken,
  LOGIN_LIMITS,
  loginAllowed,
  purgeSessions,
  revokeUserSessions,
  SESSION_IDLE_MS,
  SESSION_MAX_AGE_MS,
} from "@/server/auth/store";
import { migrate } from "@/server/db/migrate";

const url = process.env.TEST_DATABASE_URL;
const META = { ip: "203.0.113.7", userAgent: "vitest" };
const HASH = "scrypt$10$8$1$c2FsdHNhbHRzYWx0c2FsdA$" + "A".repeat(86);

describe.skipIf(!url)("accounts and sessions (Postgres)", () => {
  const admin = new Pool({ connectionString: url });
  const pool = new Pool({ connectionString: url, options: "-c search_path=auth_test" });

  beforeAll(async () => {
    await admin.query("DROP SCHEMA IF EXISTS auth_test CASCADE");
    await admin.query("CREATE SCHEMA auth_test");
    await migrate(pool);
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterAll(async () => {
    await pool.end();
    await admin.query("DROP SCHEMA IF EXISTS auth_test CASCADE");
    await admin.end();
  });

  it("creates the first admin only while there are no accounts", async () => {
    expect(await bootstrapAdmin(pool, {})).toBe("not-configured");
    expect(await bootstrapAdmin(pool, { ADMIN_BOOTSTRAP_EMAIL: "root@desk.io", ADMIN_BOOTSTRAP_PASSWORD: "short" })).toBe("invalid");
    const env = { ADMIN_BOOTSTRAP_EMAIL: " Root@Desk.io ", ADMIN_BOOTSTRAP_PASSWORD: "a long first password", ADMIN_BOOTSTRAP_NAME: "Rita Root" };
    expect(await bootstrapAdmin(pool, env)).toBe("created");
    expect(await bootstrapAdmin(pool, env)).toBe("users-exist");
    expect(await bootstrapAdmin(pool, { ...env, ADMIN_BOOTSTRAP_EMAIL: "other@desk.io" })).toBe("users-exist");
    expect(await countUsers(pool)).toBe(1);

    const root = await findUserByEmail(pool, "ROOT@desk.io");
    expect(root).toMatchObject({ email: "root@desk.io", name: "Rita Root", role: "admin", mustChangePassword: true, disabled: false });
    expect(await verifyPassword("a long first password", root!.passwordHash)).toBe(true);
    const { rows } = await pool.query("SELECT action, target_id, detail FROM audit_log");
    expect(rows).toEqual([{ action: "user_created", target_id: String(root!.id), detail: { role: "admin", via: "bootstrap" } }]);
  });

  it("gives a lost admin account back with ADMIN_RESET_EMAIL, keeping everything else", async () => {
    const root = (await findUserByEmail(pool, "root@desk.io"))!;
    await createSession(pool, root.id, META);
    await pool.query("UPDATE users SET role = 'trader', disabled_at = now(), must_change_password = false WHERE id = $1", [root.id]);
    const base = { ADMIN_BOOTSTRAP_EMAIL: "root@desk.io", ADMIN_BOOTSTRAP_PASSWORD: "a recovery password" };

    expect(await bootstrapAdmin(pool, { ...base, ADMIN_RESET_EMAIL: "nobody@desk.io" })).toBe("invalid");
    expect(await bootstrapAdmin(pool, { ADMIN_RESET_EMAIL: "root@desk.io", ADMIN_BOOTSTRAP_PASSWORD: "short" })).toBe("invalid");
    expect(await bootstrapAdmin(pool, { ...base, ADMIN_RESET_EMAIL: " ROOT@desk.io " })).toBe("reset");

    const after = (await findUserByEmail(pool, "root@desk.io"))!;
    expect(after).toMatchObject({ id: root.id, role: "admin", disabled: false, mustChangePassword: true });
    expect(await verifyPassword("a recovery password", after.passwordHash)).toBe(true);
    expect((await pool.query("SELECT count(*)::int AS n FROM sessions WHERE user_id = $1", [root.id])).rows[0].n).toBe(0);
    const { rows } = await pool.query("SELECT detail FROM audit_log WHERE action = 'password_reset'");
    expect(rows).toEqual([{ detail: { via: "ADMIN_RESET_EMAIL", role: "admin" } }]);
    expect(await countUsers(pool)).toBe(1);
  });

  it("keeps emails unique whatever their case, and roles to admin or trader", async () => {
    const input = { email: "Tara@Desk.io", name: "Tara", role: "trader" as const, passwordHash: HASH, mustChangePassword: true, createdBy: null };
    const tara = await createUser(pool, input);
    expect(tara).toMatchObject({ email: "tara@desk.io", role: "trader" });
    await expect(createUser(pool, { ...input, email: "TARA@desk.io" })).rejects.toBeInstanceOf(EmailTaken);
    await expect(createUser(pool, { ...input, email: "x@desk.io", role: "owner" as never })).rejects.toThrow(/check constraint/);
  });

  it("signs in with a token whose hash alone is stored, and reads the user fresh each time", async () => {
    const tara = (await findUserByEmail(pool, "tara@desk.io"))!;
    const t0 = new Date("2026-12-11T10:00:00Z");
    const { token, expiresAt } = await createSession(pool, tara.id, META, t0);
    expect(token).toMatch(/^[\w-]{43}$/);
    expect(expiresAt.getTime()).toBe(t0.getTime() + SESSION_MAX_AGE_MS);
    const stored = await pool.query("SELECT token_hash, ip, user_agent FROM sessions WHERE user_id = $1", [tara.id]);
    expect(stored.rows).toEqual([{ token_hash: hashToken(token), ip: META.ip, user_agent: "vitest" }]);

    const found = await findSession(pool, token, new Date(t0.getTime() + 60_000));
    expect(found?.user).toMatchObject({ id: tara.id, role: "trader" });
    expect(await findSession(pool, token + "x", t0)).toBeNull();
    expect(await findSession(pool, "", t0)).toBeNull();

    // a role change counts on the next request
    await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [tara.id]);
    expect((await findSession(pool, token, new Date(t0.getTime() + 120_000)))?.user.role).toBe("admin");
    await pool.query("UPDATE users SET role = 'trader' WHERE id = $1", [tara.id]);

    // a disabled account is signed out at once
    await pool.query("UPDATE users SET disabled_at = now() WHERE id = $1", [tara.id]);
    expect(await findSession(pool, token, new Date(t0.getTime() + 180_000))).toBeNull();
    await pool.query("UPDATE users SET disabled_at = NULL WHERE id = $1", [tara.id]);
  });

  it("ends sessions after a day idle or a week in all, touching last_seen at most hourly", async () => {
    const tara = (await findUserByEmail(pool, "tara@desk.io"))!;
    const t0 = new Date("2026-12-11T10:00:00Z");
    const { token } = await createSession(pool, tara.id, META, t0);
    const lastSeen = async () => (await pool.query("SELECT last_seen_at FROM sessions WHERE token_hash = $1", [hashToken(token)])).rows[0].last_seen_at;

    await findSession(pool, token, new Date(t0.getTime() + 30 * 60_000));
    expect(await lastSeen()).toEqual(t0); // under an hour: not written
    const t1 = new Date(t0.getTime() + 2 * 3600_000);
    await findSession(pool, token, t1);
    expect(await lastSeen()).toEqual(t1);

    // used every 20 hours it lives until the week is up…
    let t = t1.getTime();
    while (t + 20 * 3600_000 < t0.getTime() + SESSION_MAX_AGE_MS) {
      t += 20 * 3600_000;
      expect(await findSession(pool, token, new Date(t))).not.toBeNull();
    }
    expect(await findSession(pool, token, new Date(t0.getTime() + SESSION_MAX_AGE_MS + 1))).toBeNull();

    // …and one left alone for a day ends
    const other = await createSession(pool, tara.id, META, t0);
    expect(await findSession(pool, other.token, new Date(t0.getTime() + SESSION_IDLE_MS - 60_000))).not.toBeNull();
    expect(await findSession(pool, other.token, new Date(t0.getTime() + 2 * SESSION_IDLE_MS))).toBeNull();
    expect(await purgeSessions(pool, new Date(t0.getTime() + SESSION_MAX_AGE_MS + 1))).toBeGreaterThanOrEqual(2);
  });

  it("revokes a user's other sessions, keeping the one that asked", async () => {
    const tara = (await findUserByEmail(pool, "tara@desk.io"))!;
    const now = new Date();
    const a = await createSession(pool, tara.id, META, now);
    const b = await createSession(pool, tara.id, META, now);
    const keep = (await findSession(pool, a.token, now))!.sessionId;
    expect(await revokeUserSessions(pool, tara.id, keep)).toBeGreaterThanOrEqual(1);
    expect(await findSession(pool, a.token, now)).not.toBeNull();
    expect(await findSession(pool, b.token, now)).toBeNull();
    expect(await revokeUserSessions(pool, tara.id)).toBe(1);
    expect(await findSession(pool, a.token, now)).toBeNull();
  });

  it("limits failed sign-ins per email (since the last success) and per address", async () => {
    const now = new Date();
    const fail = (email: string, ip: string) => audit(pool, { action: "login_failed", ip, detail: { email } });
    for (let i = 0; i < LOGIN_LIMITS.perEmail - 1; i++) await fail("tara@desk.io", `198.51.100.${i}`);
    expect(await loginAllowed(pool, "Tara@desk.io", "192.0.2.1", null, now)).toBe(true);
    await fail("tara@desk.io", "198.51.100.99");
    expect(await loginAllowed(pool, "tara@desk.io", "192.0.2.1", null, new Date())).toBe(false);
    // a successful sign-in after those failures starts the count again
    expect(await loginAllowed(pool, "tara@desk.io", "192.0.2.1", new Date(), new Date())).toBe(true);
    // other emails aren't affected…
    expect(await loginAllowed(pool, "root@desk.io", "192.0.2.1", null, new Date())).toBe(true);
    // …until one address has failed too often, whatever the emails
    for (let i = 0; i < LOGIN_LIMITS.perIp; i++) await fail(`guess${i}@desk.io`, "192.0.2.50");
    expect(await loginAllowed(pool, "root@desk.io", "192.0.2.50", null, new Date())).toBe(false);
    expect(await loginAllowed(pool, "root@desk.io", null, null, new Date())).toBe(true);
    // and the window passes
    const later = new Date(Date.now() + LOGIN_LIMITS.windowMs + 1000);
    expect(await loginAllowed(pool, "tara@desk.io", "192.0.2.50", null, later)).toBe(true);
  });

  it("stores real scrypt hashes that verify", async () => {
    const hash = await hashPassword("a passphrase to keep", { log2N: 10, r: 8, p: 1 });
    const u = await createUser(pool, { email: "hash@desk.io", name: "H", role: "trader", passwordHash: hash, mustChangePassword: false, createdBy: null });
    expect(await verifyPassword("a passphrase to keep", (await findUserByEmail(pool, u.email))!.passwordHash)).toBe(true);
  });
});
