/** Every dashboard coin's market figures for a user: tickers, 7-day lines, watched and held. */
import "server-only";
import { COINS } from "@/lib/crypto/coins";
import type { CoinRow } from "@/lib/crypto/rows";
import { computePositions } from "@/lib/portfolio/positions";
import { authDb } from "@/server/auth/dal";
import { listTrades } from "@/server/portfolio/store";
import { listWatchlist } from "@/server/watchlist/store";
import { getMarketTickers, getWeekSparks } from "./tickers";

export interface CoinRows {
  /** Every coin, in COINS order. */
  all: CoinRow[];
  /** The watched ones, in the order the user added them. */
  watched: CoinRow[];
  /** False when Binance couldn't be reached. */
  pricesLoaded: boolean;
}

export async function loadCoinRows(userId: number): Promise<CoinRows> {
  const db = await authDb();
  if (!db) throw new Error("No database configured.");
  const [watchlist, trades, tickers, weeks] = await Promise.all([listWatchlist(db, userId), listTrades(db, userId), getMarketTickers(), getWeekSparks()]);
  const byPair = new Map(tickers.map((t) => [t.pair, t]));
  const held = new Set(computePositions(trades).filter((p) => p.qty > 0).map((p) => p.symbol));
  const watching = new Set(watchlist);
  const all = COINS.map((c): CoinRow => {
    const t = byPair.get(c.pair);
    return {
      pair: c.pair,
      price: t?.price ?? null,
      changePct: t?.changePct ?? null,
      low: t?.low ?? null,
      high: t?.high ?? null,
      volume: t?.volume ?? null,
      week: weeks[c.pair] ?? [],
      held: held.has(c.pair),
      watched: watching.has(c.pair),
    };
  });
  const byCoin = new Map(all.map((r) => [r.pair, r]));
  return { all, watched: watchlist.map((p) => byCoin.get(p)!).filter(Boolean), pricesLoaded: tickers.length > 0 };
}
