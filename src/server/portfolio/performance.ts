/**
 * The performance chart's data: the user's trades and Delta Exchange closes for the coins held in the range.
 */
import "server-only";
import { toDeltaSymbol } from "@/lib/crypto/coins";
import { buildCurve, curveWindow, pairsInWindow, type CloseCandle, type Performance, type RangeKey } from "@/lib/portfolio/curve";
import type { Trade } from "@/lib/portfolio/positions";
import { fetchDeltaCandles } from "@/server/market/delta";

export type { Performance };

const TTL_MS = 60_000;
const cache = new Map<string, { at: number; data: Promise<CloseCandle[]> }>();

function closes(pair: string, interval: string, count: number, now: number): Promise<CloseCandle[]> {
  const deltaSym = toDeltaSymbol(pair);
  const key = `${deltaSym}|${interval}|${count}`;
  const hit = cache.get(key);
  if (hit && now - hit.at < TTL_MS) return hit.data;
  const data = fetchDeltaCandles(deltaSym, interval, count)
    .then((rows) => rows.map((c) => ({ time: c.time, close: c.close })))
    .catch((err) => {
      console.warn(`[performance] ${deltaSym} ${interval} candles unavailable:`, (err as Error).message);
      cache.delete(key);
      return [] as CloseCandle[];
    });
  if (cache.size > 200) cache.clear();
  cache.set(key, { at: now, data });
  return data;
}

export interface PerfQuote {
  price: number;
  changePct: number;
}

export async function loadPerformance(trades: Trade[], range: RangeKey, quotes: Record<string, PerfQuote>, now = Date.now()): Promise<Performance> {
  const first = trades.length ? Math.min(...trades.map((t) => t.executedAt)) : null;
  const window = curveWindow(range, first, now);
  const pairs = pairsInWindow(trades, window.start);
  const fetched = await Promise.all(pairs.map((p) => closes(p, window.interval, window.candles, now)));
  const byPair = Object.fromEntries(pairs.map((p, i) => [p, fetched[i]]));
  const live = Object.fromEntries(Object.entries(quotes).map(([p, q]) => [p, q.price]));
  const dayAgo =
    range === "1D" && window.start === now - 86_400_000
      ? Object.fromEntries(Object.entries(quotes).map(([p, q]) => [p, q.price / (1 + q.changePct / 100)]))
      : undefined;
  return { range, complete: fetched.every((c) => c.length > 0), ...buildCurve(trades, byPair, window, now, { live, start: dayAgo }) };
}
