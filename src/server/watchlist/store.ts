/**
 * Each user's watchlist (migration 004_watchlist): which dashboard coins they follow. Only pairs in
 * COINS are stored; the user's id always comes from the session (see actions.ts).
 */
import type { Pool } from "pg";
import { COINS, coinByPair } from "@/lib/crypto/coins";
import type { Db } from "@/server/auth/store";

/** The user's watched pairs, oldest first. */
export async function listWatchlist(db: Db, userId: number): Promise<string[]> {
  const { rows } = await db.query<{ symbol: string }>("SELECT symbol FROM watchlist WHERE user_id = $1 ORDER BY added_at, symbol", [userId]);
  const known = new Set(COINS.map((c) => c.pair));
  return rows.map((r) => r.symbol).filter((p) => known.has(p));
}

/** Adds the pairs (unknown ones are ignored); already watched ones stay where they are. */
export async function watch(pool: Pool, userId: number, pairs: string[]): Promise<void> {
  const clean = [...new Set(pairs.map((p) => coinByPair(p)?.pair).filter((p): p is string => Boolean(p)))];
  if (!clean.length) return;
  // one statement; clock_timestamp() + ordinality keeps them in the order given
  await pool.query(
    `INSERT INTO watchlist (user_id, symbol, added_at)
     SELECT $1, p, clock_timestamp() + (n * interval '1 microsecond') FROM unnest($2::text[]) WITH ORDINALITY AS u(p, n)
     ON CONFLICT DO NOTHING`,
    [userId, clean],
  );
}

export async function unwatch(pool: Pool, userId: number, pair: string): Promise<void> {
  await pool.query("DELETE FROM watchlist WHERE user_id = $1 AND symbol = $2", [userId, pair]);
}
