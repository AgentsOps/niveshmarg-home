/**
 * Each user's transactions in Postgres (migration 003_holdings). Every function takes the user's
 * id from its caller, which is always the session (see actions.ts), and every query filters by
 * it: an id from a form can only reach the caller's own rows.
 *
 * Writes run in a transaction under a per-user lock and re-check the whole history for oversells,
 * so an edit or delete of an earlier trade can't leave a later sell selling coins that weren't held.
 */
import type { Pool } from "pg";
import { formatDateTime } from "@/lib/auth/format";
import { coinByPair } from "@/lib/crypto/coins";
import { parseDecimal } from "@/lib/portfolio/decimal";
import { findOversell, type Side, type Trade } from "@/lib/portfolio/positions";
import type { TradeInput } from "@/lib/portfolio/validate";
import { withTransaction, type Db } from "@/server/auth/store";

/** A refused change, with a message for the user. */
export class HoldingsRuleError extends Error {}

interface Row {
  id: string;
  symbol: string;
  side: Side;
  quantity: string;
  price: string;
  fee: string;
  executed_at: Date;
  note: string | null;
}

const COLUMNS = "id, symbol, side, quantity::text, price::text, fee::text, executed_at, note";

function toTrade(r: Row): Trade {
  return {
    id: Number(r.id),
    symbol: r.symbol,
    side: r.side,
    quantity: parseDecimal(r.quantity) ?? "0",
    price: Number(r.price),
    fee: Number(r.fee),
    executedAt: r.executed_at.getTime(),
    note: r.note,
  };
}

export interface TradeFilter {
  symbol?: string;
  side?: Side;
  /** Epoch ms, inclusive. */
  from?: number;
  /** Epoch ms, exclusive. */
  to?: number;
}

/** The user's trades, newest first. */
export async function listTrades(db: Db, userId: number, filter: TradeFilter = {}): Promise<Trade[]> {
  const where = ["user_id = $1"];
  const args: unknown[] = [userId];
  if (filter.symbol) where.push(`symbol = $${args.push(filter.symbol)}`);
  if (filter.side) where.push(`side = $${args.push(filter.side)}`);
  if (filter.from !== undefined) where.push(`executed_at >= $${args.push(new Date(filter.from))}`);
  if (filter.to !== undefined) where.push(`executed_at < $${args.push(new Date(filter.to))}`);
  const { rows } = await db.query<Row>(`SELECT ${COLUMNS} FROM transactions WHERE ${where.join(" AND ")} ORDER BY executed_at DESC, id DESC`, args);
  return rows.map(toTrade);
}

function refuseOversell(trades: Trade[]): void {
  const bad = findOversell(trades);
  if (!bad) return;
  const coin = coinByPair(bad.trade.symbol)?.symbol ?? bad.trade.symbol;
  throw new HoldingsRuleError(`The sell of ${bad.trade.quantity} ${coin} on ${formatDateTime(new Date(bad.trade.executedAt))} would be more than the ${bad.held} ${coin} held then.`);
}

/** Inside a transaction: one writer per user at a time, then the user's whole history. */
async function lockAndLoad(db: Db, userId: number): Promise<Trade[]> {
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended('nm_holdings:' || $1::text, 0))", [userId]);
  const { rows } = await db.query<Row>(`SELECT ${COLUMNS} FROM transactions WHERE user_id = $1`, [userId]);
  return rows.map(toTrade);
}

function asTrade(input: TradeInput, id: number): Trade {
  return { id, symbol: input.symbol, side: input.side, quantity: input.quantity, price: Number(input.price), fee: Number(input.fee), executedAt: input.executedAt, note: input.note };
}

/** Adds a trade, or replaces trade `id` when given. Refuses an oversell anywhere in the history. */
export function saveTrade(pool: Pool, userId: number, input: TradeInput, id?: number): Promise<Trade> {
  return withTransaction(pool, async (db) => {
    const trades = await lockAndLoad(db, userId);
    if (id !== undefined && !trades.some((t) => t.id === id)) throw new HoldingsRuleError("That transaction no longer exists.");
    // a new trade sorts after any already entered at the same moment
    const next = id !== undefined ? trades.map((t) => (t.id === id ? asTrade(input, id) : t)) : [...trades, asTrade(input, Number.MAX_SAFE_INTEGER)];
    refuseOversell(next);
    const values = [input.symbol, input.side, input.quantity, input.price, input.fee, new Date(input.executedAt), input.note];
    const { rows } =
      id !== undefined
        ? await db.query<Row>(
            `UPDATE transactions SET symbol = $3, side = $4, quantity = $5, price = $6, fee = $7, executed_at = $8, note = $9, updated_at = now()
             WHERE id = $1 AND user_id = $2 RETURNING ${COLUMNS}`,
            [id, userId, ...values],
          )
        : await db.query<Row>(
            `INSERT INTO transactions (user_id, symbol, side, quantity, price, fee, executed_at, note)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${COLUMNS}`,
            [userId, ...values],
          );
    return toTrade(rows[0]);
  });
}

/** Deletes the user's trade `id`. Refused when a later sell would then sell more than was held. */
export function deleteTrade(pool: Pool, userId: number, id: number): Promise<void> {
  return withTransaction(pool, async (db) => {
    const trades = await lockAndLoad(db, userId);
    if (!trades.some((t) => t.id === id)) throw new HoldingsRuleError("That transaction no longer exists.");
    refuseOversell(trades.filter((t) => t.id !== id));
    await db.query("DELETE FROM transactions WHERE id = $1 AND user_id = $2", [id, userId]);
  });
}
