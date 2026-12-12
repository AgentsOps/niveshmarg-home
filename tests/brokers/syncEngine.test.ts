/**
 * The sync engine against a real Postgres (TEST_DATABASE_URL; its own schema, brokers_sync_test),
 * with a fake adapter: saving and de-duplicating, resume points, run records, claiming, and what
 * each kind of failure does to the connection.
 */
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { BrokerId } from "@/lib/brokers/brokers";
import { BudgetSpent, type BrokerAdapter, type Fill, type Order, type SyncBatch, type SyncState } from "@/server/brokers/adapter";
import { ADAPTERS } from "@/server/brokers/adapters";
import { createUser } from "@/server/auth/store";
import { BrokerError } from "@/server/brokers/http";
import { createConnection, setPaused } from "@/server/brokers/store";
import { backoffMs, KEY_UNREADABLE, parseDuration, syncConnection, syncSettings, type SyncDeps } from "@/server/brokers/sync";
import {
  brokerAlerts,
  closeStaleRuns,
  dueConnections,
  finishRun,
  queueSync,
  recentRuns,
  RUNS_KEPT,
  saveOrders,
  startRun,
  syncSummaries,
} from "@/server/brokers/syncStore";
import { migrate } from "@/server/db/migrate";
import { createFakeExchange } from "./fake-exchange.mjs";

const url = process.env.TEST_DATABASE_URL;
const HASH = "scrypt$10$8$1$c2FsdHNhbHRzYWx0c2FsdA$" + "A".repeat(86);
const KEY = randomBytes(32);
const SETTINGS = { intervalMs: 5 * 60_000, backfillDays: 90 };
let keySeq = 0;

function fill(id: string, extra: Partial<Fill> = {}): Fill {
  return {
    externalId: id,
    orderId: "o1",
    symbol: "BTCUSD",
    base: "BTC",
    quote: "USD",
    settle: "USD",
    market: "perpetual",
    side: "buy",
    quantity: "0.01",
    price: "96000.5",
    fee: "0.48",
    feeAsset: "USD",
    realizedPnl: null,
    liquidity: "taker",
    kind: "trade",
    executedAt: new Date("2026-12-10T10:00:00Z"),
    raw: { id },
    ...extra,
  };
}

function order(id: string, status: string): Order {
  return { externalId: id, symbol: "BTCUSD", side: "sell", type: "limit", status, quantity: "0.01", filled: "0", avgPrice: null, limitPrice: "97000", stopPrice: "95000", takeProfitPrice: null, createdAt: new Date("2026-12-10T09:00:00Z"), updatedAt: null, raw: {} };
}

/** A fake exchange client: `script` produces the batches (and may throw). */
function fake(script: (state: SyncState) => AsyncGenerator<SyncBatch>): Record<BrokerId, BrokerAdapter> {
  const adapter: BrokerAdapter = { id: "delta", baseUrl: () => "https://fake", verify: async () => undefined, sync: (_c, state) => script(state) };
  return { ...ADAPTERS, delta: adapter };
}

describe.skipIf(!url)("the broker sync engine (Postgres)", () => {
  const admin = new Pool({ connectionString: url });
  const pool = new Pool({ connectionString: url, options: "-c search_path=brokers_sync_test" });
  let userId = 0;
  let otherId = 0;
  let conn = 0;
  const deps = (adapters: Record<BrokerId, BrokerAdapter>, extra: Partial<SyncDeps> = {}): SyncDeps => ({ key: KEY, settings: SETTINGS, adapters, ...extra });
  const row = async (id = conn) =>
    (
      await pool.query<{ status: string; status_reason: string | null; last_error: string | null; failures: number; sync_state: SyncState; next_in: number; last_success_at: Date | null }>(
        "SELECT status, status_reason, last_error, failures, sync_state, extract(epoch FROM next_sync_at - now())::float8 AS next_in, last_success_at FROM broker_connections WHERE id = $1",
        [id],
      )
    ).rows[0];
  const makeDue = (id = conn) => pool.query("UPDATE broker_connections SET next_sync_at = now() - interval '1 second', last_sync_at = NULL WHERE id = $1", [id]);

  beforeAll(async () => {
    await admin.query("DROP SCHEMA IF EXISTS brokers_sync_test CASCADE");
    await admin.query("CREATE SCHEMA brokers_sync_test");
    await migrate(pool);
    userId = (await createUser(pool, { email: "ravi@desk.io", name: "Ravi", role: "trader", passwordHash: HASH, mustChangePassword: false, createdBy: null })).id;
    otherId = (await createUser(pool, { email: "mira@desk.io", name: "Mira", role: "trader", passwordHash: HASH, mustChangePassword: false, createdBy: null })).id;
  });
  afterAll(async () => {
    await pool.end();
    await admin.query("DROP SCHEMA IF EXISTS brokers_sync_test CASCADE");
    await admin.end();
  });
  beforeEach(async () => {
    keySeq++;
    conn = (await createConnection(pool, { userId, broker: "delta", label: `Main ${keySeq}`, creds: { apiKey: `AKravi-${keySeq}-0000`, apiSecret: "s3cret-0000-0000" } }, KEY)).id;
  });

  it("verifies and syncs all three brokers over HTTP, including a key refused after verification", async () => {
    const server = createFakeExchange();
    try {
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("Fake exchange did not bind to TCP");
      const base = `http://127.0.0.1:${address.port}`;
      const ctx = {
        env: { BROKER_DELTA_URL: base, BROKER_SHARK_URL: base, BROKER_COINDCX_URL: base },
        sleep: async () => {},
      };
      const syncDeps = { ...deps(ADAPTERS, { ctx }), settings: { ...SETTINGS, backfillDays: 7 } };
      const creds = { apiKey: "FAKEKEY0001", apiSecret: "fake-secret-0001" };

      for (const broker of ["delta", "shark", "coindcx"] as const) {
        await ADAPTERS[broker].verify(creds, ctx);
        const connection = await createConnection(pool, { userId, broker, label: broker, creds }, KEY);
        expect(await syncConnection(pool, connection.id, syncDeps)).toMatchObject({ ok: true, fills: 3, orders: 1 });
        await makeDue(connection.id);
        expect(await syncConnection(pool, connection.id, syncDeps)).toMatchObject({ ok: true, fills: 0, orders: 0 });
      }

      const expired = { ...creds, apiKey: "FLIPKEY002" };
      await ADAPTERS.delta.verify(expired, ctx);
      const connection = await createConnection(pool, { userId, broker: "delta", label: "Revoked Delta key", creds: expired }, KEY);
      expect(await syncConnection(pool, connection.id, syncDeps)).toMatchObject({ ok: false, status: "needs_attention" });
      expect(await brokerAlerts(pool, userId)).toContainEqual(expect.objectContaining({ id: connection.id, label: "Revoked Delta key" }));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("saves fills and orders page by page, drops repeats, and keeps the resume point", async () => {
    const adapters = fake(async function* (state) {
      expect(state).toEqual(state.page ? { page: 2 } : {});
      yield { fills: [fill("f1"), fill("f2")], orders: [order("o1", "open")], state: { page: 1 } };
      yield { fills: [fill("f2"), fill("f3", { side: "sell", fee: "-0.1", liquidity: "maker" })], orders: [order("o1", "open")], state: { page: 2 } };
    });
    const first = await syncConnection(pool, conn, deps(adapters));
    expect(first).toEqual({ ok: true, more: false, fills: 3, orders: 1, error: null, status: "active" });
    const r = await row();
    expect(r.sync_state).toEqual({ page: 2 });
    expect(r.failures).toBe(0);
    expect(r.last_success_at).not.toBeNull();
    expect(r.next_in).toBeGreaterThan(290);
    expect(r.next_in).toBeLessThanOrEqual(300);

    const { rows: stored } = await pool.query("SELECT external_id, quantity::text, price::text, fee::text, liquidity, user_id::int FROM broker_fills WHERE connection_id = $1 ORDER BY external_id", [conn]);
    expect(stored).toEqual([
      { external_id: "f1", quantity: "0.010000000000000000", price: "96000.500000000000000000", fee: "0.480000000000000000", liquidity: "taker", user_id: userId },
      { external_id: "f2", quantity: "0.010000000000000000", price: "96000.500000000000000000", fee: "0.480000000000000000", liquidity: "taker", user_id: userId },
      { external_id: "f3", quantity: "0.010000000000000000", price: "96000.500000000000000000", fee: "-0.100000000000000000", liquidity: "maker", user_id: userId },
    ]);

    // not due again until its interval has passed
    expect(await syncConnection(pool, conn, deps(adapters))).toBeNull();
    await makeDue();
    expect(await syncConnection(pool, conn, deps(adapters))).toMatchObject({ ok: true, fills: 0, orders: 0 });

    const summary = (await syncSummaries(pool, userId)).get(conn)!;
    expect(summary).toMatchObject({ fills: 3, running: false, due: false, lastRun: { ok: true, fillsAdded: 0, more: false } });
    expect((await syncSummaries(pool, otherId)).has(conn)).toBe(false);
  });

  it("updates a known order's status without counting it as new", async () => {
    const c = { id: conn, userId };
    expect(await saveOrders(pool, c, [order("x1", "open")])).toBe(1);
    expect(await saveOrders(pool, c, [order("x1", "filled"), order("x2", "open")])).toBe(1);
    const { rows } = await pool.query("SELECT status FROM broker_orders WHERE connection_id = $1 AND external_id = 'x1'", [conn]);
    expect(rows[0].status).toBe("filled");
  });

  it("claims a connection, so two passes at once don't both sync it", async () => {
    let release = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const adapters = fake(async function* () {
      await gate;
      yield { fills: [fill("only")], orders: [], state: {} };
    });
    const a = syncConnection(pool, conn, deps(adapters));
    await new Promise((r) => setTimeout(r, 50));
    const b = await syncConnection(pool, conn, deps(adapters));
    expect(b).toBeNull();
    expect((await syncSummaries(pool, userId)).get(conn)?.running).toBe(true);
    expect(await queueSync(pool, userId, conn)).toEqual({ result: "running", label: expect.any(String) });
    release();
    expect(await a).toMatchObject({ ok: true, fills: 1 });
  });

  it("marks a refused key as needing the user, and the bell lists it", async () => {
    const adapters = fake(async function* () {
      yield { fills: [fill("before")], orders: [], state: { at: 1 } };
      throw new BrokerError("auth", "Delta rejected the API key.");
    });
    const out = await syncConnection(pool, conn, deps(adapters));
    expect(out).toMatchObject({ ok: false, fills: 1, status: "needs_attention", error: "Delta rejected the API key." });
    const r = await row();
    expect(r).toMatchObject({ status: "needs_attention", status_reason: "Delta rejected the API key.", sync_state: { at: 1 } });
    expect(await brokerAlerts(pool, userId)).toContainEqual({ id: conn, label: expect.any(String), broker: "delta", reason: "Delta rejected the API key." });
    expect(await brokerAlerts(pool, otherId)).toEqual([]);
    expect(await dueConnections(pool, 50)).not.toContain(conn);
    expect((await recentRuns(pool, 1))[0]).toMatchObject({ connectionId: conn, ok: false, error: "Delta rejected the API key.", fillsAdded: 1, userName: "Ravi" });
  });

  it("backs off 10 minutes, then 30, after other failures", async () => {
    const adapters = fake(async function* () {
      yield* [];
      throw new BrokerError("network", "Couldn't reach the exchange.");
    });
    await syncConnection(pool, conn, deps(adapters));
    let r = await row();
    expect(r).toMatchObject({ status: "active", failures: 1, last_error: "Couldn't reach the exchange." });
    expect(r.next_in).toBeGreaterThan(590);
    await pool.query("UPDATE broker_connections SET next_sync_at = now() - interval '1 second' WHERE id = $1", [conn]);
    await syncConnection(pool, conn, deps(adapters));
    r = await row();
    expect(r.failures).toBe(2);
    expect(r.next_in).toBeGreaterThan(1790);
    expect([backoffMs(1), backoffMs(2), backoffMs(3), backoffMs(9)]).toEqual([600_000, 1_800_000, 3_600_000, 3_600_000]);

    // a good sync clears the count and the error
    await pool.query("UPDATE broker_connections SET next_sync_at = now() - interval '1 second' WHERE id = $1", [conn]);
    await syncConnection(pool, conn, deps(fake(async function* () {})));
    expect(await row()).toMatchObject({ failures: 0, last_error: null });
  });

  it("hides an unexpected error's details from the page", async () => {
    const adapters = fake(async function* () {
      yield* [];
      throw new Error("connect ECONNREFUSED 10.0.0.3:5432 password=hunter2");
    });
    const quiet = console.error;
    console.error = () => {};
    try {
      expect(await syncConnection(pool, conn, deps(adapters))).toMatchObject({ ok: false, error: "The sync failed unexpectedly; it will try again." });
    } finally {
      console.error = quiet;
    }
  });

  it("waits as long as a rate limit asks, at least a minute", async () => {
    await syncConnection(pool, conn, deps(fake(async function* () {
      yield* [];
      throw new BrokerError("rate_limit", "Slow down.", 120_000);
    })));
    const r = await row();
    expect(r).toMatchObject({ status: "active", failures: 0, last_error: "Slow down." });
    expect(r.next_in).toBeGreaterThan(115);
    expect(r.next_in).toBeLessThanOrEqual(120);
  });

  it("comes back in a minute when a sync stopped at its request budget", async () => {
    const out = await syncConnection(pool, conn, deps(fake(async function* () {
      yield { fills: [fill("b1")], orders: [], state: { cursor: "c1" } };
      throw new BudgetSpent();
    })));
    expect(out).toMatchObject({ ok: true, more: true, fills: 1 });
    const r = await row();
    expect(r.sync_state).toEqual({ cursor: "c1" });
    expect(r.next_in).toBeLessThanOrEqual(60);
    expect((await syncSummaries(pool, userId)).get(conn)?.lastRun).toMatchObject({ ok: true, more: true });
  });

  it("needs the key replaced when this server can no longer decrypt it", async () => {
    const out = await syncConnection(pool, conn, deps(fake(async function* () {}), { key: randomBytes(32) }));
    expect(out).toMatchObject({ ok: false, status: "needs_attention", error: KEY_UNREADABLE });
  });

  it("leaves a connection paused during its sync paused", async () => {
    const out = await syncConnection(pool, conn, deps(fake(async function* () {
      await setPaused(pool, userId, conn, true);
      yield { fills: [fill("p1")], orders: [], state: {} };
    })));
    expect(out).toMatchObject({ ok: true, fills: 1 });
    expect((await row()).status).toBe("paused");
    expect(await syncConnection(pool, conn, deps(fake(async function* () {})))).toBeNull();
  });

  it("queues Sync now only for the owner's active, idle connection", async () => {
    expect(await queueSync(pool, otherId, conn)).toEqual({ result: "missing", label: null });
    await pool.query("UPDATE broker_connections SET next_sync_at = now() + interval '1 hour', last_sync_at = now() WHERE id = $1", [conn]);
    expect((await queueSync(pool, userId, conn)).result).toBe("recent");
    await pool.query("UPDATE broker_connections SET last_sync_at = now() - interval '1 minute' WHERE id = $1", [conn]);
    expect((await queueSync(pool, userId, conn)).result).toBe("queued");
    expect(await dueConnections(pool, 50)).toContain(conn);
    await setPaused(pool, userId, conn, true);
    expect((await queueSync(pool, userId, conn)).result).toBe("inactive");
  });

  it("keeps the latest runs, closes ones a restart cut short, and drops everything with the connection", async () => {
    await pool.query("INSERT INTO broker_sync_runs (connection_id, started_at, finished_at, ok) SELECT $1, now() - make_interval(mins => g), now(), true FROM generate_series(1, $2) g", [conn, RUNS_KEPT + 5]);
    const run = await startRun(pool, conn);
    await finishRun(pool, run, { ok: true, fills: 0, orders: 0 });
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM broker_sync_runs WHERE connection_id = $1", [conn]);
    expect(rows[0].n).toBe(RUNS_KEPT);

    await pool.query("INSERT INTO broker_sync_runs (connection_id, started_at) VALUES ($1, now() - interval '2 hours')", [conn]);
    expect(await closeStaleRuns(pool)).toBeGreaterThanOrEqual(1);
    expect((await syncSummaries(pool, userId)).get(conn)?.running).toBe(false);

    await pool.query("INSERT INTO broker_fills (connection_id, user_id, external_id, symbol, market, side, quantity, price, executed_at) VALUES ($1, $2, 'z', 'X', 'spot', 'buy', 1, 1, now())", [conn, userId]);
    await pool.query("DELETE FROM broker_connections WHERE id = $1", [conn]);
    const left = await pool.query("SELECT (SELECT count(*) FROM broker_fills WHERE connection_id = $1)::int + (SELECT count(*) FROM broker_sync_runs WHERE connection_id = $1)::int AS n", [conn]);
    expect(left.rows[0].n).toBe(0);
  });

  it("reads its settings, within bounds", () => {
    expect(parseDuration("5m")).toBe(300_000);
    expect(parseDuration("90s")).toBe(90_000);
    expect(parseDuration("2h")).toBe(7_200_000);
    expect(parseDuration("300")).toBe(300_000);
    expect(parseDuration("soon")).toBeNull();
    expect(syncSettings({})).toEqual({ intervalMs: 300_000, backfillDays: 90 });
    expect(syncSettings({ BROKER_SYNC_INTERVAL: "10s", BROKER_BACKFILL_DAYS: "9999" })).toEqual({ intervalMs: 60_000, backfillDays: 365 });
    expect(syncSettings({ BROKER_SYNC_INTERVAL: "15m", BROKER_BACKFILL_DAYS: "30" })).toEqual({ intervalMs: 900_000, backfillDays: 30 });
  });
});
