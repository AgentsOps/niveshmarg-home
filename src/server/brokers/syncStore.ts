/**
 * What the sync writes (migration 006_broker_sync): fills and orders, idempotently on
 * (connection_id, external_id); where each connection resumes; and a record of each run.
 */
import type { Db } from "@/server/auth/store";
import type { Fill, Order, SyncState } from "./adapter";

/** Runs kept per connection; older ones are deleted. */
export const RUNS_KEPT = 200;

const json = (v: unknown) => JSON.stringify(v ?? {});

/** Inserts the fills not already stored; returns how many were new. */
export async function saveFills(db: Db, conn: { id: number; userId: number }, fills: Fill[]): Promise<number> {
  if (!fills.length) return 0;
  const rows = fills.map((f) => ({
    external_id: f.externalId,
    order_id: f.orderId,
    symbol: f.symbol,
    base: f.base,
    quote: f.quote,
    settle: f.settle,
    market: f.market,
    side: f.side,
    quantity: f.quantity,
    price: f.price,
    fee: f.fee,
    fee_asset: f.feeAsset,
    realized_pnl: f.realizedPnl,
    liquidity: f.liquidity,
    kind: f.kind,
    executed_at: f.executedAt.toISOString(),
    raw: f.raw ?? {},
  }));
  const { rows: [result] } = await db.query<{ count: number }>(
    `WITH inserted AS (
     INSERT INTO broker_fills (connection_id, user_id, external_id, order_id, symbol, base, quote, settle, market, side, quantity, price,
                               fee, fee_asset, realized_pnl, liquidity, kind, executed_at, raw)
     SELECT $1, $2, x.external_id, x.order_id, x.symbol, x.base, x.quote, x.settle, x.market, x.side, x.quantity, x.price,
            x.fee, x.fee_asset, x.realized_pnl, x.liquidity, x.kind, x.executed_at, x.raw
       FROM jsonb_to_recordset($3::jsonb) AS x(external_id text, order_id text, symbol text, base text, quote text, settle text, market text,
            side text, quantity numeric, price numeric, fee numeric, fee_asset text, realized_pnl numeric, liquidity text, kind text,
            executed_at timestamptz, raw jsonb)
     ON CONFLICT (connection_id, external_id) DO NOTHING RETURNING 1
     ), pending AS (
       UPDATE broker_connections SET journal_rebuild_pending = true WHERE id = $1 AND EXISTS (SELECT 1 FROM inserted)
     )
     SELECT count(*)::int AS count FROM inserted`,
    [conn.id, conn.userId, json(rows)],
  );
  return result.count;
}

/** Inserts new orders and updates known ones (their status changes); returns how many were new. */
export async function saveOrders(db: Db, conn: { id: number; userId: number }, orders: Order[]): Promise<number> {
  if (!orders.length) return 0;
  // one row per order: a page can repeat an order, which ON CONFLICT DO UPDATE refuses
  const unique = [...new Map(orders.map((o) => [o.externalId, o])).values()];
  const rows = unique.map((o) => ({
    external_id: o.externalId,
    symbol: o.symbol,
    side: o.side,
    type: o.type,
    status: o.status,
    quantity: o.quantity,
    filled: o.filled,
    avg_price: o.avgPrice,
    limit_price: o.limitPrice,
    stop_price: o.stopPrice,
    take_profit_price: o.takeProfitPrice,
    created_at_ex: o.createdAt?.toISOString() ?? null,
    updated_at_ex: o.updatedAt?.toISOString() ?? null,
    raw: o.raw ?? {},
  }));
  const { rows: written } = await db.query<{ inserted: boolean }>(
    `WITH written AS (
     INSERT INTO broker_orders AS o (connection_id, user_id, external_id, symbol, side, type, status, quantity, filled, avg_price, limit_price,
                                     stop_price, take_profit_price, created_at_ex, updated_at_ex, raw)
     SELECT $1, $2, x.external_id, x.symbol, x.side, x.type, x.status, x.quantity, x.filled, x.avg_price, x.limit_price,
            x.stop_price, x.take_profit_price, x.created_at_ex, x.updated_at_ex, x.raw
       FROM jsonb_to_recordset($3::jsonb) AS x(external_id text, symbol text, side text, type text, status text, quantity numeric, filled numeric,
            avg_price numeric, limit_price numeric, stop_price numeric, take_profit_price numeric, created_at_ex timestamptz,
            updated_at_ex timestamptz, raw jsonb)
     ON CONFLICT (connection_id, external_id) DO UPDATE
        SET status = EXCLUDED.status, filled = EXCLUDED.filled, avg_price = EXCLUDED.avg_price, quantity = EXCLUDED.quantity,
            limit_price = EXCLUDED.limit_price, stop_price = EXCLUDED.stop_price, take_profit_price = EXCLUDED.take_profit_price,
            created_at_ex = COALESCE(EXCLUDED.created_at_ex, o.created_at_ex), updated_at_ex = EXCLUDED.updated_at_ex,
            raw = EXCLUDED.raw, synced_at = now()
     RETURNING (xmax = 0) AS inserted
     ), pending AS (
       UPDATE broker_connections SET journal_rebuild_pending = true WHERE id = $1 AND EXISTS (SELECT 1 FROM written WHERE inserted)
     )
     SELECT inserted FROM written`,
    [conn.id, conn.userId, json(rows)],
  );
  return written.filter((r) => r.inserted).length;
}

export async function saveSyncState(db: Db, id: number, state: SyncState): Promise<void> {
  await db.query("UPDATE broker_connections SET sync_state = $2::jsonb WHERE id = $1", [id, json(state)]);
}

export async function startRun(db: Db, connectionId: number): Promise<number> {
  const { rows } = await db.query<{ id: string }>("INSERT INTO broker_sync_runs (connection_id) VALUES ($1) RETURNING id", [connectionId]);
  return Number(rows[0].id);
}

export async function finishRun(db: Db, runId: number, r: { ok: boolean; more?: boolean; fills: number; orders: number; error?: string | null }): Promise<void> {
  const { rows } = await db.query<{ connection_id: string }>(
    `UPDATE broker_sync_runs SET finished_at = now(), ok = $2, more = $3, fills_added = $4, orders_added = $5, error = $6
      WHERE id = $1 RETURNING connection_id`,
    [runId, r.ok, Boolean(r.more), r.fills, r.orders, r.error ?? null],
  );
  if (!rows[0]) return;
  await db.query(
    `DELETE FROM broker_sync_runs WHERE connection_id = $1 AND id NOT IN
       (SELECT id FROM broker_sync_runs WHERE connection_id = $1 ORDER BY started_at DESC, id DESC LIMIT $2)`,
    [rows[0].connection_id, RUNS_KEPT],
  );
}

/** Active connections due for a sync, those waiting longest first. */
export async function dueConnections(db: Db, limit: number, now = new Date()): Promise<number[]> {
  if (limit <= 0) return [];
  const { rows } = await db.query<{ id: string }>(
    `SELECT id FROM broker_connections WHERE status = 'active' AND next_sync_at <= $2
      ORDER BY last_sync_at ASC NULLS FIRST, id LIMIT $1`,
    [limit, now],
  );
  return rows.map((r) => Number(r.id));
}

/** A sync stopped mid-run (the server restarted): its run is closed so it isn't shown as running. */
export async function closeStaleRuns(db: Db, olderThanMs = 30 * 60_000): Promise<number> {
  const { rowCount } = await db.query(
    `UPDATE broker_sync_runs SET finished_at = now(), ok = false, error = 'Stopped: the server restarted during the sync.'
      WHERE finished_at IS NULL AND started_at < now() - make_interval(secs => $1)`,
    [olderThanMs / 1000],
  );
  return rowCount ?? 0;
}

// ---- what the pages show ------------------------------------------------------------------------

export interface RunSummary {
  connectionId: number;
  startedAt: Date;
  finishedAt: Date | null;
  ok: boolean | null;
  more: boolean;
  fillsAdded: number;
  ordersAdded: number;
  error: string | null;
}

interface RunRow {
  connection_id: string;
  started_at: Date;
  finished_at: Date | null;
  ok: boolean | null;
  more: boolean;
  fills_added: number;
  orders_added: number;
  error: string | null;
}

function runFrom(r: RunRow): RunSummary {
  return {
    connectionId: Number(r.connection_id),
    startedAt: r.started_at,
    finishedAt: r.finished_at,
    ok: r.ok,
    more: r.more,
    fillsAdded: r.fills_added,
    ordersAdded: r.orders_added,
    error: r.error,
  };
}

export interface SyncSummary {
  fills: number;
  lastRun: RunSummary | null;
  /** A run has started and not finished. */
  running: boolean;
  /** Due now, waiting for the scheduler. */
  due: boolean;
  nextSyncAt: Date;
  /** Until the next sync (0 when due), worked out by the database so pages render the same. */
  nextInMs: number;
}

/** Per connection of one user (or of everyone, for admins): fills stored, the latest run, what's next. */
export async function syncSummaries(db: Db, userId: number | null): Promise<Map<number, SyncSummary>> {
  const { rows } = await db.query<RunRow & { id: string; fills: number; next_sync_at: Date; status: string; due: boolean; next_in_ms: number }>(
    `SELECT c.id, c.next_sync_at, c.status, (c.status = 'active' AND c.next_sync_at <= now()) AS due,
            greatest(0, extract(epoch FROM c.next_sync_at - now()) * 1000)::float8 AS next_in_ms,
            (SELECT count(*)::int FROM broker_fills f WHERE f.connection_id = c.id) AS fills,
            r.connection_id, r.started_at, r.finished_at, r.ok, r.more, r.fills_added, r.orders_added, r.error
       FROM broker_connections c
       LEFT JOIN LATERAL (SELECT * FROM broker_sync_runs r WHERE r.connection_id = c.id ORDER BY r.started_at DESC, r.id DESC LIMIT 1) r ON true
      WHERE $1::bigint IS NULL OR c.user_id = $1`,
    [userId],
  );
  const out = new Map<number, SyncSummary>();
  for (const r of rows) {
    const lastRun = r.connection_id ? runFrom(r) : null;
    out.set(Number(r.id), { fills: r.fills, lastRun, running: Boolean(lastRun && !lastRun.finishedAt), due: r.due, nextSyncAt: r.next_sync_at, nextInMs: r.next_in_ms });
  }
  return out;
}

export interface AdminRun extends RunSummary {
  label: string;
  broker: string;
  userName: string;
}

/** The latest runs across everyone, for /admin/brokers. */
export async function recentRuns(db: Db, limit = 20, offset = 0): Promise<AdminRun[]> {
  const { rows } = await db.query<RunRow & { label: string; broker: string; name: string }>(
    `SELECT r.*, c.label, c.broker, u.name FROM broker_sync_runs r
       JOIN broker_connections c ON c.id = r.connection_id JOIN users u ON u.id = c.user_id
      ORDER BY r.started_at DESC, r.id DESC LIMIT $1 OFFSET $2`,
    [limit, offset],
  );
  return rows.map((r) => ({ ...runFrom(r), label: r.label, broker: r.broker, userName: r.name }));
}

export interface BrokerAlert {
  id: number;
  label: string;
  broker: string;
  reason: string | null;
}

/** The user's connections that need them to act (a key refused), for the bell. */
export async function brokerAlerts(db: Db, userId: number): Promise<BrokerAlert[]> {
  const { rows } = await db.query<{ id: string; label: string; broker: string; status_reason: string | null }>(
    "SELECT id, label, broker, status_reason FROM broker_connections WHERE user_id = $1 AND status = 'needs_attention' ORDER BY updated_at DESC",
    [userId],
  );
  return rows.map((r) => ({ id: Number(r.id), label: r.label, broker: r.broker, reason: r.status_reason }));
}

export type QueueResult = "queued" | "running" | "recent" | "inactive" | "missing";

/** "Sync now" on the owner's connection: makes it due at once, unless it is syncing or just synced. */
export async function queueSync(db: Db, userId: number, id: number, now = new Date()): Promise<{ result: QueueResult; label: string | null }> {
  const { rows } = await db.query<{ label: string; status: string; last_sync_at: Date | null; running: boolean }>(
    `SELECT c.label, c.status, c.last_sync_at,
            EXISTS (SELECT 1 FROM broker_sync_runs r WHERE r.connection_id = c.id AND r.finished_at IS NULL AND r.started_at > $3::timestamptz - interval '30 minutes') AS running
       FROM broker_connections c WHERE c.id = $1 AND c.user_id = $2`,
    [id, userId, now],
  );
  const c = rows[0];
  if (!c) return { result: "missing", label: null };
  if (c.status !== "active") return { result: "inactive", label: c.label };
  if (c.running) return { result: "running", label: c.label };
  if (c.last_sync_at && now.getTime() - c.last_sync_at.getTime() < 30_000) return { result: "recent", label: c.label };
  await db.query("UPDATE broker_connections SET next_sync_at = $3 WHERE id = $1 AND user_id = $2 AND status = 'active'", [id, userId, now]);
  return { result: "queued", label: c.label };
}
