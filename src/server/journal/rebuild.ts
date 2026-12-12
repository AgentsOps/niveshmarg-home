import type { Pool } from "pg";
import type { BrokerId } from "@/lib/brokers/brokers";
import { withTransaction } from "@/server/auth/store";
import { buildTrades, type JournalFill } from "./build";

async function rebuild(pool: Pool, connectionId: string): Promise<void> {
  await withTransaction(pool, async (db) => {
    const {
      rows: [owner],
    } = await db.query<{ userId: string; broker: BrokerId }>(
      `SELECT user_id AS "userId", broker FROM broker_connections
        WHERE id = $1 AND journal_rebuild_pending FOR NO KEY UPDATE`,
      [connectionId],
    );
    if (!owner) return;

    const { rows: fills } = await db.query<JournalFill>(
      `SELECT f.id, f.external_id AS "externalId", f.symbol, f.base, f.quote, f.settle, f.market, f.side,
              f.quantity, f.price, f.fee, f.fee_asset AS "feeAsset", f.realized_pnl AS "realizedPnl",
              f.kind, f.executed_at AS "executedAt",
              COALESCE(f.raw->>'reduce_only' = 'true' OR f.raw->>'reduceOnly' = 'true'
                OR o.raw->>'reduce_only' = 'true' OR o.raw->>'reduceOnly' = 'true', false) AS "reduceOnly",
              CASE WHEN f.raw #>> '{product,notional_type}' = 'inverse' THEN f.raw->>'size' END AS "inverseSize"
         FROM broker_fills f LEFT JOIN broker_orders o
           ON o.connection_id = f.connection_id AND o.external_id = f.order_id AND o.user_id = f.user_id
        WHERE f.connection_id = $1 AND f.user_id = $2
        ORDER BY f.executed_at, CASE WHEN f.external_id ~ '^[0-9]{1,38}$' THEN f.external_id::numeric END,
                 f.external_id COLLATE "C", f.id`,
      [connectionId, owner.userId],
    );
    const trades = buildTrades(fills);
    const { rows: saved } = await db.query<{ tradeKey: string; id: string }>(
      `INSERT INTO journal_trades (
         connection_id, user_id, broker, source, trade_key, symbol, base, quote, settle, market,
         direction, opened_at, closed_at, quantity, closed_quantity, open_quantity, entry_avg,
         exit_avg, open_entry_avg, fees, gross_pnl, net_pnl, pnl_currency, exchange_pnl, missing_entry
       )
       SELECT $1, $2, $3, 'broker', "tradeKey", symbol, base, quote, settle, market, direction,
              "openedAt", "closedAt", quantity, "closedQuantity", "openQuantity", "entryAvg",
              "exitAvg", "openEntryAvg", fees, "grossPnl", "netPnl", currency, "exchangePnl", "missingEntry"
         FROM jsonb_to_recordset($4::jsonb) AS x(
           "tradeKey" text, symbol text, base text, quote text, settle text, market text,
           direction text, "openedAt" timestamptz, "closedAt" timestamptz, quantity numeric,
           "closedQuantity" numeric, "openQuantity" numeric, "entryAvg" numeric, "exitAvg" numeric,
           "openEntryAvg" numeric, fees numeric, "grossPnl" numeric, "netPnl" numeric, currency text,
           "exchangePnl" numeric, "missingEntry" boolean
         )
       ON CONFLICT (connection_id, trade_key) DO UPDATE SET
         symbol = EXCLUDED.symbol, base = EXCLUDED.base, quote = EXCLUDED.quote, settle = EXCLUDED.settle,
         market = EXCLUDED.market, direction = EXCLUDED.direction, opened_at = EXCLUDED.opened_at,
         closed_at = EXCLUDED.closed_at, quantity = EXCLUDED.quantity, closed_quantity = EXCLUDED.closed_quantity,
         open_quantity = EXCLUDED.open_quantity, entry_avg = EXCLUDED.entry_avg, exit_avg = EXCLUDED.exit_avg,
         open_entry_avg = EXCLUDED.open_entry_avg, fees = EXCLUDED.fees, gross_pnl = EXCLUDED.gross_pnl,
         net_pnl = EXCLUDED.net_pnl, pnl_currency = EXCLUDED.pnl_currency, exchange_pnl = EXCLUDED.exchange_pnl,
         missing_entry = EXCLUDED.missing_entry, orphaned = false
       RETURNING id, trade_key AS "tradeKey"`,
      [
        connectionId,
        owner.userId,
        owner.broker,
        JSON.stringify(trades, (key, value) => (key === "parts" ? undefined : value)),
      ],
    );
    await db.query(
      "UPDATE journal_trades SET orphaned = true WHERE connection_id = $1 AND NOT (trade_key = ANY($2::text[]))",
      [connectionId, trades.map((trade) => trade.tradeKey)],
    );
    await db.query(
      "DELETE FROM journal_trade_fills l USING journal_trades t WHERE l.trade_id = t.id AND t.connection_id = $1",
      [connectionId],
    );
    const ids = new Map(saved.map((row) => [row.tradeKey, row.id]));
    const alloc = trades.flatMap((trade) =>
      trade.parts.map((part) => ({ tradeId: ids.get(trade.tradeKey), fillId: part.id, quantity: part.quantity })),
    );
    if (alloc.length) {
      await db.query(
        `INSERT INTO journal_trade_fills (trade_id, fill_id, quantity)
         SELECT "tradeId", "fillId", quantity FROM jsonb_to_recordset($1::jsonb)
           AS a("tradeId" bigint, "fillId" bigint, quantity numeric)`,
        [JSON.stringify(alloc)],
      );
    }
    await db.query("UPDATE broker_connections SET journal_rebuild_pending = false WHERE id = $1", [connectionId]);
  });
}

/** Also projects previously synced fills for paused brokers and when sync is disabled. */
export async function refreshPendingJournals(pool: Pool, userId?: number): Promise<void> {
  const { rows } = await pool.query<{ id: string }>(
    `SELECT c.id FROM broker_connections c WHERE c.journal_rebuild_pending
       AND ($1::bigint IS NULL OR c.user_id = $1)
       AND NOT EXISTS (SELECT 1 FROM broker_sync_runs r WHERE r.connection_id = c.id
         AND r.finished_at IS NULL AND r.started_at > now() - interval '15 minutes')
       ORDER BY c.id LIMIT 25`,
    [userId ?? null],
  );
  for (const { id } of rows) await rebuild(pool, id);
}
