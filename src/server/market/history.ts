/**
 * The history API's data: an instrument's candles at a timeframe from Delta Exchange (crypto)
 * or OANDA (metals), cached by (provider, sourceSymbol, id, timeframe, cursor, limit), with the
 * live forming bar merged on latest (`before === null`) requests.
 */
import type { FeedBar } from "@/lib/gochart/barBuilder";
import type { Instrument } from "@/lib/gochart/instruments";
import { cleanCandles, timeframeSeconds, type Candle } from "./candles";
import { fetchDeltaCandles } from "./delta";
import { fetchOandaCandles } from "./oanda";
import { liveFeed } from "../live/feedManager";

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
  return inst.source === "delta"
    ? fetchDeltaCandles(inst.sourceSymbol, tf, limit, before)
    : fetchOandaCandles(inst.sourceSymbol, tf, limit, before);
}

/** Merge the server's active forming 1m bar into the newest history candles (like edge's chart_views.merge_live_bar). */
export function mergeLiveBar(candles: Candle[], liveBar: FeedBar | null, tf: string): Candle[] {
  if (!liveBar) return candles;
  const barSec = Math.floor(new Date(liveBar.timestamp).getTime() / 1000);
  if (!Number.isFinite(barSec) || barSec <= 0) return candles;
  const step = timeframeSeconds(tf);
  if (step > 86400) return candles;
  const bucketStart = Math.floor(barSec / step) * step;

  if (!candles.length) {
    return [{ time: bucketStart, open: liveBar.open, high: liveBar.high, low: liveBar.low, close: liveBar.close, volume: liveBar.volume, complete: false }];
  }

  const out = candles.slice();
  const last = out[out.length - 1];
  if (step === 60) {
    if (last.time === bucketStart) {
      out[out.length - 1] = {
        time: bucketStart,
        open: last.open,
        high: Math.max(last.high, liveBar.high),
        low: Math.min(last.low, liveBar.low),
        close: liveBar.close,
        volume: Math.max(last.volume, liveBar.volume),
        complete: false,
      };
      return out;
    }
    if (bucketStart > last.time) {
      out.push({ time: bucketStart, open: liveBar.open, high: liveBar.high, low: liveBar.low, close: liveBar.close, volume: liveBar.volume, complete: false });
      return out;
    }
    return out;
  }

  // Higher intraday timeframes (5m..1d): fold current forming 1m bar into the current bucket
  if (last.time === bucketStart) {
    out[out.length - 1] = {
      time: bucketStart,
      open: last.open,
      high: Math.max(last.high, liveBar.high),
      low: Math.min(last.low, liveBar.low),
      close: liveBar.close,
      volume: Math.max(last.volume, liveBar.volume),
      complete: false,
    };
  } else if (bucketStart > last.time) {
    out.push({ time: bucketStart, open: liveBar.open, high: liveBar.high, low: liveBar.low, close: liveBar.close, volume: liveBar.volume, complete: false });
  }
  return out;
}

export async function getHistory(inst: Instrument, tf: string, limit: number, before: number | null, now = Date.now()): Promise<Candle[]> {
  const rows = Math.min(Math.max(Math.floor(limit) || DEFAULT_HISTORY_BARS, 1), MAX_HISTORY_BARS);
  const key = `${inst.source}|${inst.sourceSymbol}|${inst.id}|${tf}|${before ?? "latest"}|${rows}`;
  const hit = cache.get(key);
  let promise: Promise<Candle[]>;
  if (hit && now - hit.at < hit.ttl) {
    promise = hit.candles;
  } else {
    promise = sourceFetch(inst, tf, rows, before).then(cleanCandles);
    const stepMs = timeframeSeconds(tf) * 1000;
    const ttl = before === null ? Math.min(LATEST_TTL_MS, stepMs - (now % stepMs)) : OLDER_TTL_MS;
    cache.set(key, { at: now, ttl, candles: promise });
    promise.catch(() => {
      if (cache.get(key)?.candles === promise) cache.delete(key);
    });
    while (cache.size > MAX_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
  }
  const candles = await promise;
  if (before === null) {
    return mergeLiveBar(candles, liveFeed.getLiveBar(inst.id, now), tf);
  }
  return candles;
}

/** Drop every cached page of an instrument at a timeframe (all timeframes without one). */
export function forgetHistory(inst: Instrument, tf?: string): number {
  let dropped = 0;
  for (const key of Array.from(cache.keys())) {
    const [source, sourceSymbol, id, keyTf] = key.split("|");
    if ((id === inst.id || (source === inst.source && sourceSymbol === inst.sourceSymbol)) && (!tf || keyTf === tf)) {
      cache.delete(key);
      dropped += 1;
    }
  }
  return dropped;
}
