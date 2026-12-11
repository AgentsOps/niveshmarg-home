/**
 * Managing accounts: the rules against Postgres (TEST_DATABASE_URL, in schema auth_admin_test),
 * and the activity sentences and formatters.
 */
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auditSentence } from "@/lib/auth/auditText";
import { describeUserAgent, formatAgo, formatDateTime } from "@/lib/auth/format";
import {
  AccountRuleError,
  changeRole,
  createSession,
  createUser,
  findSession,
  findUserById,
  listSessions,
  listUsers,
  recentAudit,
  resetPassword,
  sessionCounts,
  setDisabled,
  type Role,
  type User,
} from "@/server/auth/store";
import { migrate } from "@/server/db/migrate";

const url = process.env.TEST_DATABASE_URL;
const HASH = "scrypt$10$8$1$c2FsdHNhbHRzYWx0c2FsdA$" + "A".repeat(86);
const NEW_HASH = "scrypt$10$8$1$bmV3c2FsdG5ld3NhbHQ$" + "B".repeat(86);
const IP = "192.0.2.9";

describe.skipIf(!url)("managing accounts (Postgres)", () => {
  const admin = new Pool({ connectionString: url });
  const pool = new Pool({ connectionString: url, options: "-c search_path=auth_admin_test" });
  let ana: User, ben: User, tia: User;
  const make = (email: string, role: Role) =>
    createUser(pool, { email, name: email.split("@")[0], role, passwordHash: HASH, mustChangePassword: false, createdBy: null });

  beforeAll(async () => {
    await admin.query("DROP SCHEMA IF EXISTS auth_admin_test CASCADE");
    await admin.query("CREATE SCHEMA auth_admin_test");
    await migrate(pool);
    ana = await make("ana@desk.io", "admin");
    ben = await make("ben@desk.io", "admin");
    tia = await make("tia@desk.io", "trader");
  });
  afterAll(async () => {
    await pool.end();
    await admin.query("DROP SCHEMA IF EXISTS auth_admin_test CASCADE");
    await admin.end();
  });

  it("won't let an admin change their own role or disable themselves", async () => {
    await expect(changeRole(pool, ana.id, ana.id, "trader", IP)).rejects.toThrow(/your own role/);
    await expect(setDisabled(pool, ana.id, ana.id, true, IP)).rejects.toThrow(/your own account/);
    await expect(resetPassword(pool, ana.id, ana.id, NEW_HASH, IP)).rejects.toThrow(/Change password/);
  });

  it("changes roles, and keeps at least one active admin", async () => {
    expect((await changeRole(pool, ana.id, tia.id, "admin", IP)).role).toBe("admin");
    expect((await changeRole(pool, ana.id, tia.id, "trader", IP)).role).toBe("trader");
    // ben can be demoted while ana remains…
    await changeRole(pool, ana.id, ben.id, "trader", IP);
    // …but disabling or demoting ana now would leave nobody (tested from a former admin's id, as
    // the guard is about the outcome, not who asks)
    await expect(changeRole(pool, ben.id, ana.id, "trader", IP)).rejects.toThrow(/last active admin/);
    await expect(setDisabled(pool, ben.id, ana.id, true, IP)).rejects.toBeInstanceOf(AccountRuleError);
    await changeRole(pool, ana.id, ben.id, "admin", IP);
  });

  it("can't race two admins into demoting each other", async () => {
    const results = await Promise.allSettled([changeRole(pool, ana.id, ben.id, "trader", IP), changeRole(pool, ben.id, ana.id, "trader", IP)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    const admins = (await listUsers(pool)).filter((u) => u.role === "admin" && !u.disabled);
    expect(admins).toHaveLength(1);
    // put both back as admins
    const left = admins[0];
    await changeRole(pool, left.id, left.id === ana.id ? ben.id : ana.id, "admin", IP);
  });

  it("a disabled admin doesn't count as the other admin", async () => {
    await setDisabled(pool, ana.id, ben.id, true, IP);
    await expect(changeRole(pool, tia.id, ana.id, "trader", IP)).rejects.toThrow(/last active admin/);
    await setDisabled(pool, ana.id, ben.id, false, IP);
  });

  it("disabling signs the account out everywhere; enabling lets it sign in again", async () => {
    const now = new Date();
    const s1 = await createSession(pool, tia.id, { ip: IP, userAgent: "a" }, now);
    await createSession(pool, tia.id, { ip: IP, userAgent: "b" }, now);
    expect((await sessionCounts(pool, now)).get(tia.id)).toBe(2);
    expect((await setDisabled(pool, ana.id, tia.id, true, IP)).disabled).toBe(true);
    expect(await findSession(pool, s1.token, now)).toBeNull();
    expect((await sessionCounts(pool, now)).get(tia.id)).toBeUndefined();
    expect((await setDisabled(pool, ana.id, tia.id, false, IP)).disabled).toBe(false);
    const s3 = await createSession(pool, tia.id, { ip: IP, userAgent: "c" }, now);
    expect(await findSession(pool, s3.token, now)).not.toBeNull();
  });

  it("resetting a password requires a new one at next sign-in and ends the sessions", async () => {
    const now = new Date();
    const s = await createSession(pool, tia.id, { ip: IP, userAgent: "Mozilla/5.0 (Macintosh) Chrome/131 Safari/537" }, now);
    expect((await listSessions(pool, tia.id, now)).length).toBeGreaterThanOrEqual(1);
    await resetPassword(pool, ana.id, tia.id, NEW_HASH, IP);
    const after = await findUserById(pool, tia.id);
    expect(after).toMatchObject({ mustChangePassword: true, passwordHash: NEW_HASH });
    expect(await findSession(pool, s.token, now)).toBeNull();
    expect(await listSessions(pool, tia.id, now)).toEqual([]);
  });

  it("refuses unknown accounts and roles", async () => {
    await expect(changeRole(pool, ana.id, 999_999, "trader", IP)).rejects.toThrow(/no longer exists/);
    await expect(changeRole(pool, ana.id, tia.id, "owner" as Role, IP)).rejects.toThrow(/Unknown role/);
  });

  it("records each change in the audit log, newest first, with names", async () => {
    const entries = await recentAudit(pool, 100);
    expect(entries[0]).toMatchObject({ action: "password_reset", actor: { email: "ana@desk.io" }, target: { email: "tia@desk.io" }, ip: IP });
    const actions = entries.map((e) => e.action);
    expect(actions).toEqual(expect.arrayContaining(["role_changed", "user_disabled", "user_enabled", "password_reset"]));
    const disabled = entries.find((e) => e.action === "user_disabled" && e.target?.id === tia.id);
    expect(disabled?.detail).toEqual({ sessions: 2 });
  });
});

describe("activity sentences", () => {
  const ana = { id: 1, name: "Ana", email: "ana@desk.io" };
  const tia = { id: 3, name: "Tia", email: "tia@desk.io" };
  it("reads each action as a sentence", () => {
    expect(auditSentence({ action: "user_created", actor: ana, target: tia, detail: { role: "trader" } })).toBe("Ana created tia@desk.io as trader");
    expect(auditSentence({ action: "user_created", actor: null, target: ana, detail: { role: "admin", via: "bootstrap" } })).toBe(
      "First admin ana@desk.io created from the server settings",
    );
    expect(auditSentence({ action: "role_changed", actor: ana, target: tia, detail: { from: "trader", to: "admin" } })).toBe("Ana changed tia@desk.io from trader to admin");
    expect(auditSentence({ action: "login_failed", actor: null, target: null, detail: { email: "x@y.io", reason: "unknown" } })).toBe(
      "Failed sign-in for x@y.io (no such account)",
    );
    expect(auditSentence({ action: "sessions_revoked", actor: ana, target: ana, detail: { sessions: 1 } })).toBe("Ana signed out 1 other browser");
    expect(auditSentence({ action: "sessions_revoked", actor: ana, target: tia, detail: { sessions: 3 } })).toBe("Ana signed tia@desk.io out of 3 browsers");
    expect(auditSentence({ action: "user_disabled", actor: ana, target: null, detail: {} })).toBe("Ana disabled a deleted account");
    expect(auditSentence({ action: "something_new", actor: ana, target: null, detail: {} })).toBe("Ana: something new");
  });
});

describe("formatters", () => {
  it("names browsers", () => {
    const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
    expect(describeUserAgent(mac)).toBe("Chrome on macOS");
    expect(describeUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36 Edg/131.0")).toBe("Edge on Windows");
    expect(describeUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1")).toBe("Safari on iPhone");
    expect(describeUserAgent("Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0")).toBe("Firefox on Linux");
    expect(describeUserAgent("curl/8.5.0")).toBe("A script");
    expect(describeUserAgent(null)).toBe("Unknown browser");
  });

  it("formats times in IST and relative to now", () => {
    expect(formatDateTime(new Date("2026-12-11T14:56:00Z"))).toBe("11 Dec 2026, 20:26 IST");
    expect(formatDateTime(null)).toBe("Never");
    const now = new Date("2026-12-11T12:00:00Z");
    expect(formatAgo(new Date(now.getTime() - 20_000), now)).toBe("Just now");
    expect(formatAgo(new Date(now.getTime() - 5 * 60_000), now)).toBe("5 min ago");
    expect(formatAgo(new Date(now.getTime() - 3 * 3600_000), now)).toBe("3 h ago");
    expect(formatAgo(new Date(now.getTime() - 30 * 3600_000), now)).toBe("Yesterday");
    expect(formatAgo(new Date(now.getTime() - 3 * 86400_000), now)).toBe("3 days ago");
    expect(formatAgo(new Date("2026-11-01T06:30:00Z"), now)).toBe("1 Nov 2026, 12:00 IST");
  });
});
