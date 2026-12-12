/**
 * Broker connections against a real Postgres, when TEST_DATABASE_URL is set (in their own schema,
 * brokers_test, dropped and recreated).
 */
import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createUser } from "@/server/auth/store";
import {
  adminSetDisabled,
  countConnections,
  createConnection,
  DuplicateKey,
  findConnection,
  keyConnected,
  listAllConnections,
  listConnections,
  loadCredentials,
  removeConnection,
  replaceKey,
  setPaused,
  updateProxy,
} from "@/server/brokers/store";
import { migrate } from "@/server/db/migrate";

const url = process.env.TEST_DATABASE_URL;
const HASH = "scrypt$10$8$1$c2FsdHNhbHRzYWx0c2FsdA$" + "A".repeat(86);
const KEY = randomBytes(32);
const CREDS = { apiKey: "AKtara-0000-1111", apiSecret: "secret-tara-0000-1111" };

describe.skipIf(!url)("broker connections (Postgres)", () => {
  const admin = new Pool({ connectionString: url });
  const pool = new Pool({ connectionString: url, options: "-c search_path=brokers_test" });
  let tara = 0;
  let omar = 0;

  beforeAll(async () => {
    await admin.query("DROP SCHEMA IF EXISTS brokers_test CASCADE");
    await admin.query("CREATE SCHEMA brokers_test");
    await migrate(pool);
    tara = (await createUser(pool, { email: "tara@desk.io", name: "Tara", role: "trader", passwordHash: HASH, mustChangePassword: false, createdBy: null })).id;
    omar = (await createUser(pool, { email: "omar@desk.io", name: "Omar", role: "trader", passwordHash: HASH, mustChangePassword: false, createdBy: null })).id;
  });
  afterAll(async () => {
    await pool.end();
    await admin.query("DROP SCHEMA IF EXISTS brokers_test CASCADE");
    await admin.end();
  });

  it("saves a connection with its key encrypted and only a hint readable", async () => {
    const conn = await createConnection(pool, { userId: tara, broker: "delta", label: "Main", creds: CREDS }, KEY);
    expect(conn).toMatchObject({ userId: tara, broker: "delta", label: "Main", keyHint: "1111", status: "active", lastSyncAt: null });
    const { rows } = await pool.query("SELECT secret_enc, key_fingerprint FROM broker_connections WHERE id = $1", [conn.id]);
    expect((rows[0].secret_enc as Buffer).includes(Buffer.from(CREDS.apiSecret))).toBe(false);
    expect(rows[0].key_fingerprint).not.toContain(CREDS.apiKey);
    expect(await loadCredentials(pool, conn.id, KEY)).toMatchObject({ creds: CREDS, connection: { id: conn.id } });
    expect(JSON.stringify(await listConnections(pool, tara))).not.toContain(CREDS.apiSecret);
  });

  it("refuses the same key twice on one exchange, but not on another exchange or for another user", async () => {
    expect(await keyConnected(pool, tara, "delta", CREDS.apiKey)).toBe(true);
    expect(await keyConnected(pool, tara, "shark", CREDS.apiKey)).toBe(false);
    await expect(createConnection(pool, { userId: tara, broker: "delta", label: "Again", creds: CREDS }, KEY)).rejects.toBeInstanceOf(DuplicateKey);
    await createConnection(pool, { userId: tara, broker: "shark", label: "Shark", creds: CREDS }, KEY);
    await createConnection(pool, { userId: omar, broker: "delta", label: "Omar's", creds: CREDS }, KEY);
    expect(await countConnections(pool, tara)).toBe(2);
    expect(await countConnections(pool, omar)).toBe(1);
  });

  it("never lets one user see or change another's connection", async () => {
    const [omars] = await listConnections(pool, omar);
    expect(await findConnection(pool, tara, omars.id)).toBeNull();
    expect(await setPaused(pool, tara, omars.id, true)).toBeNull();
    expect(await replaceKey(pool, tara, omars.id, { apiKey: "AKother-9999", apiSecret: "other-secret-9999" }, KEY)).toBeNull();
    expect(await removeConnection(pool, tara, omars.id)).toBeNull();
    expect(await findConnection(pool, omar, omars.id)).toMatchObject({ status: "active", keyHint: "1111" });
  });

  it("replaces a key, which makes a connection needing attention active again", async () => {
    const [main] = await listConnections(pool, tara);
    await pool.query("UPDATE broker_connections SET status = 'needs_attention', status_reason = 'Key rejected', last_error = 'x' WHERE id = $1", [main.id]);
    const fresh = { apiKey: "AKtara-new-2222", apiSecret: "secret-tara-new-2222" };
    const updated = await replaceKey(pool, tara, main.id, fresh, KEY);
    expect(updated).toMatchObject({ status: "active", statusReason: null, lastError: null, keyHint: "2222" });
    expect((await loadCredentials(pool, main.id, KEY))?.creds).toEqual(fresh);
    // and the old key may now be connected again
    expect(await keyConnected(pool, tara, "delta", CREDS.apiKey)).toBe(false);
  });

  it("pauses and resumes, but an admin's switch-off wins until the admin undoes it", async () => {
    const [main] = await listConnections(pool, tara);
    expect((await setPaused(pool, tara, main.id, true))?.status).toBe("paused");
    expect((await setPaused(pool, tara, main.id, false))?.status).toBe("active");
    expect((await adminSetDisabled(pool, main.id, true))?.status).toBe("disabled_by_admin");
    expect(await setPaused(pool, tara, main.id, false)).toBeNull();
    const rekeyed = await replaceKey(pool, tara, main.id, { apiKey: "AKtara-new-3333", apiSecret: "secret-tara-new-3333" }, KEY);
    expect(rekeyed?.status).toBe("disabled_by_admin");
    expect((await adminSetDisabled(pool, main.id, false))?.status).toBe("active");
    expect(await adminSetDisabled(pool, main.id, false)).toBeNull();
  });

  it("lists every connection for admins, with owners and without keys", async () => {
    const all = await listAllConnections(pool);
    expect(all.map((c) => [c.user.name, c.label])).toEqual([
      ["Omar", "Omar's"],
      ["Tara", "Main"],
      ["Tara", "Shark"],
    ]);
    expect(JSON.stringify(all)).not.toMatch(/secret/);
  });

  it("removes a connection with its key", async () => {
    const [, sharkConn] = await listConnections(pool, tara);
    expect((await removeConnection(pool, tara, sharkConn.id))?.label).toBe("Shark");
    expect(await loadCredentials(pool, sharkConn.id, KEY)).toBeNull();
  });

  it("encrypts a connection's proxy and replaces it without exposing credentials or resuming a paused connection", async () => {
    const first = "http://proxy-owner:private-password@proxy.example:8080";
    const conn = await createConnection(pool, { userId: tara, broker: "shark", label: "Proxy", creds: { ...CREDS, proxyUrl: first } }, KEY);
    await setPaused(pool, tara, conn.id, true);
    expect(await loadCredentials(pool, conn.id, KEY, omar)).toBeNull();
    const old = (await loadCredentials(pool, conn.id, KEY, tara))!;
    expect(old.creds.proxyUrl).toBe(first);
    expect(old.encrypted.includes(Buffer.from("private-password"))).toBe(false);
    expect(JSON.stringify(await listConnections(pool, tara))).not.toContain("proxy.example");

    const replacement = { ...CREDS, proxyUrl: "https://other.example:9000" };
    expect(await updateProxy(pool, old.connection, replacement, KEY, old.encrypted)).toBe(true);
    expect(await updateProxy(pool, old.connection, old.creds, KEY, old.encrypted)).toBe(false);
    const saved = (await loadCredentials(pool, conn.id, KEY, tara))!;
    expect(saved.creds).toEqual(replacement);
    expect(saved.connection.status).toBe("paused");
    expect(await updateProxy(pool, saved.connection, CREDS, KEY, saved.encrypted)).toBe(true);
    expect((await loadCredentials(pool, conn.id, KEY, tara))?.creds).toEqual(CREDS);
  });

  it("deletes a user's connections with the user", async () => {
    await pool.query("DELETE FROM users WHERE id = $1", [omar]);
    expect(await listConnections(pool, omar)).toEqual([]);
  });
});
