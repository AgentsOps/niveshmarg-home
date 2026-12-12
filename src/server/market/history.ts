/**
 * The history API's data: an instrument's candles at a timeframe from its source, with a small
 * in-memory cache. The newest page is kept a few seconds (its last bar is still forming); older
 * pages, which can't change, ten minutes. "Fix candles" drops an instrument's pages (forget).
 */
import type { Instrument } from "@/lib/gochart/instruments";
import { fetchBinanceKlines } from "./binance";
import { timeframeSeconds, type Candle } from "./candles";
import { fetchOandaCandles } from "./oanda";

export const MAX_HISTORY_BARS = 5000;
export const DEFAULT_HISTORY_BARS = 1000;
const LATEST_TTL_MS = 3000;
const OLDER_TTL_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 300;

interface Entry {
  at: number;
  ttl: number;
  candles: Promise<Candle[]>;
}

type Store = Map<string, Entry>;
const globalStore = globalThis as unknown as { __gochartHistory?: Store };
const cache: Store = globalStore.__gochartHistory || (globalStore.__gochartHistory = new Map());

function sourceFetch(inst: Instrument, tf: string, limit: number, before: number | null): Promise<Candle[]> {
  return inst.source === "binance"
    ? fetchBinanceKlines(inst.sourceSymbol, tf, limit, before)
    : fetchOandaCandles(inst.sourceSymbol, tf, limit, before);
}

export function getHistory(inst: Instrument, tf: string, limit: number, before: number | null, now = Date.now()): Promise<Candle[]> {
  const rows = Math.min(Math.max(Math.floor(limit) || DEFAULT_HISTORY_BARS, 1), MAX_HISTORY_BARS);
  const key = `${inst.id}|${tf}|${before ?? "latest"}|${rows}`;
  const hit = cache.get(key);
  if (hit && now - hit.at < hit.ttl) return hit.candles;
  const candles = sourceFetch(inst, tf, rows, before);
  const stepMs = timeframeSeconds(tf) * 1000;
  // A snapshot fetched just before the boundary should never serve as the next period's latest page.
  const ttl = before === null ? Math.min(LATEST_TTL_MS, stepMs - now % stepMs) : OLDER_TTL_MS;
  cache.set(key, { at: now, ttl, candles });
  candles.catch(() => {
    if (cache.get(key)?.candles === candles) cache.delete(key);
  });
  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  return candles;
}

/** Drop every cached page of an instrument at a timeframe (all timeframes without one). */
export function forgetHistory(inst: Instrument, tf?: string): number {
  let dropped = 0;
  for (const key of Array.from(cache.keys())) {
    const [id, keyTf] = key.split("|");
    if (id === inst.id && (!tf || keyTf === tf)) {
      cache.delete(key);
      dropped += 1;
    }
  }
  return dropped;
}
