/**
 * The performance chart's data: the user's trades and Binance closes for the coins they held in
 * the range. Candles are cached for a minute per pair and interval, shared by everyone, so
 * switching ranges or many users opening the dashboard don't each call Binance.
 */
import "server-only";
import { buildCurve, curveWindow, pairsInWindow, type CloseCandle, type Performance, type RangeKey } from "@/lib/portfolio/curve";
import type { Trade } from "@/lib/portfolio/positions";
import { fetchBinanceKlines } from "@/server/market/binance";

export type { Performance };

const TTL_MS = 60_000;
const cache = new Map<string, { at: number; data: Promise<CloseCandle[]> }>();

function closes(pair: string, interval: string, count: number, now: number): Promise<CloseCandle[]> {
  const key = `${pair}|${interval}|${count}`;
  const hit = cache.get(key);
  if (hit && now - hit.at < TTL_MS) return hit.data;
  const data = fetchBinanceKlines(pair, interval, count)
    .then((rows) => rows.map((c) => ({ time: c.time, close: c.close })))
    .catch((err) => {
      console.warn(`[performance] ${pair} ${interval} candles unavailable:`, (err as Error).message);
      cache.delete(key);
      return [] as CloseCandle[];
    });
  if (cache.size > 200) cache.clear();
  cache.set(key, { at: now, data });
  return data;
}

/** A coin's price now and its change over 24 hours (from the 24h ticker). */
export interface PerfQuote {
  price: number;
  changePct: number;
}

/**
 * The curve for `range` from `trades` (any order). The last point uses today's prices; 1D starts
 * from the 24h ticker's price a day ago, so its gain is the same as the portfolio's "today".
 */
export async function loadPerformance(trades: Trade[], range: RangeKey, quotes: Record<string, PerfQuote>, now = Date.now()): Promise<Performance> {
  const first = trades.length ? Math.min(...trades.map((t) => t.executedAt)) : null;
  const window = curveWindow(range, first, now);
  const pairs = pairsInWindow(trades, window.start);
  const fetched = await Promise.all(pairs.map((p) => closes(p, window.interval, window.candles, now)));
  const byPair = Object.fromEntries(pairs.map((p, i) => [p, fetched[i]]));
  const live = Object.fromEntries(Object.entries(quotes).map(([p, q]) => [p, q.price]));
  const dayAgo = range === "1D" && window.start === now - 86_400_000 ? Object.fromEntries(Object.entries(quotes).map(([p, q]) => [p, q.price / (1 + q.changePct / 100)])) : undefined;
  return { range, complete: fetched.every((c) => c.length > 0), ...buildCurve(trades, byPair, window, now, { live, start: dayAgo }) };
}
