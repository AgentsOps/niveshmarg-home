/**
 * Each user's watchlist (migration 004_watchlist): which markets they follow.
 * Supports both legacy COINS pairs (BTCUSDT) and app-owned market IDs (CRYPTO:BTC-USD, BINANCE:BTCUSDT).
 */
import type { Pool } from "pg";
import { COINS, coinByPair } from "@/lib/crypto/coins";
import type { Db } from "@/server/auth/store";

const MARKET_ID_RE = /^(CRYPTO|BINANCE|OANDA):[A-Z0-9._-]{2,32}$/;

export function normalizeWatchSymbol(raw: string): string | null {
  if (typeof raw !== "string") return null;
  const clean = raw.trim().toUpperCase();
  if (!clean) return null;
  if (MARKET_ID_RE.test(clean)) return clean;
  const legacy = coinByPair(clean);
  if (legacy) return legacy.pair;
  if (/^[A-Z0-9]{2,15}-[A-Z]{2,5}$/.test(clean)) return `CRYPTO:${clean}`;
  return null;
}

/** The user's watched market identifiers, oldest first. */
export async function listWatchlist(db: Db, userId: number): Promise<string[]> {
  const { rows } = await db.query<{ symbol: string }>("SELECT symbol FROM watchlist WHERE user_id = $1 ORDER BY added_at, symbol", [userId]);
  const knownLegacy = new Set(COINS.map((c) => c.pair));
  return rows
    .map((r) => r.symbol)
    .filter((s) => knownLegacy.has(s) || MARKET_ID_RE.test(s));
}

/** Adds the pairs/market IDs (unknown formats are ignored); already watched ones stay where they are. */
export async function watch(pool: Pool, userId: number, pairs: string[]): Promise<void> {
  const clean = [...new Set(pairs.map(normalizeWatchSymbol).filter((p): p is string => Boolean(p)))];
  if (!clean.length) return;
  await pool.query(
    `INSERT INTO watchlist (user_id, symbol, added_at)
     SELECT $1, p, clock_timestamp() + (n * interval '1 microsecond') FROM unnest($2::text[]) WITH ORDINALITY AS u(p, n)
     ON CONFLICT DO NOTHING`,
    [userId, clean],
  );
}

export async function unwatch(pool: Pool, userId: number, pair: string): Promise<void> {
  const norm = normalizeWatchSymbol(pair);
  const targets = norm && norm !== pair ? [pair, norm] : [norm ?? pair];
  await pool.query("DELETE FROM watchlist WHERE user_id = $1 AND symbol = ANY($2::text[])", [userId, targets]);
}
