/**
 * What the Market info drawer shows:
 * - mtfPayload: trend on 5m, 15m, 1h, 4h and 1d from closed bars.
 * - contextPayload: today's range against the 14-day ATR and change since prior daily close,
 *   plus OANDA market hours for metals or Delta Exchange live stats for crypto.
 */
import type { Instrument } from "@/lib/gochart/instruments";
import { atr, type Bar } from "@/lib/quant/core";
import { trendRead, type TrendRead } from "@/lib/quant/trend";
import { getHistory } from "./history";
import { lastBarClosed } from "./studies";

export const MTF_TIMEFRAMES = ["5m", "15m", "1h", "4h", "1d"] as const;
const MTF_BARS = 400;
const TTL_MS = 60_000;

type Store = Map<string, { at: number; value: Promise<any> }>;
const g = globalThis as unknown as { __gochartContext?: Store };
const cache: Store = g.__gochartContext || (g.__gochartContext = new Map());

function cached<T>(key: string, build: () => Promise<T>, now: number): Promise<T> {
  const hit = cache.get(key);
  if (hit && now - hit.at < TTL_MS) return hit.value;
  const value = build();
  cache.set(key, { at: now, value });
  value.catch(() => cache.delete(key));
  return value;
}

/** Drop an instrument's cached trend and context (Fix candles). */
export function forgetContext(inst: Instrument): void {
  for (const key of [...cache.keys()]) if (key.endsWith(`|${inst.id}`)) cache.delete(key);
}

export interface MtfPayload {
  canonical_id: string;
  timeframes: (TrendRead & { error?: string })[];
  computed_at: number;
}

/** The trend on each strip timeframe; a timeframe whose candles can't be read carries `error`. */
export function mtfPayload(inst: Instrument, now = Date.now()): Promise<MtfPayload> {
  return cached(`mtf|${inst.source}|${inst.id}`, async () => {
    const nowSec = Math.floor(now / 1000);
    const reads = await Promise.all(MTF_TIMEFRAMES.map(async (tf) => {
      try {
        const all = await getHistory(inst, tf, MTF_BARS, null);
        const bars = lastBarClosed(all, tf, nowSec) ? all : all.slice(0, -1);
        return trendRead(bars, tf);
      } catch (err) {
        return { ...trendRead([], tf), error: err instanceof Error ? err.message : String(err) };
      }
    }));
    if (reads.every((r) => "error" in r && r.error)) throw new Error((reads[0] as any).error);
    return { canonical_id: inst.id, timeframes: reads, computed_at: nowSec };
  }, now);
}

/** Whether OANDA's metals market is open at `nowMs`. */
export function metalsOpen(nowMs: number): { open: boolean; reason: string } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23" })
    .formatToParts(new Date(nowMs));
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
  const day = get("weekday");
  const minutes = Number(get("hour")) * 60 + Number(get("minute"));
  if (day === "Sat") return { open: false, reason: "Weekend: reopens Sunday 18:00 New York time" };
  if (day === "Sun" && minutes < 18 * 60) return { open: false, reason: "Weekend: reopens Sunday 18:00 New York time" };
  if (day === "Fri" && minutes >= 17 * 60) return { open: false, reason: "Weekend: reopens Sunday 18:00 New York time" };
  if (minutes >= 17 * 60 && minutes < 18 * 60) return { open: false, reason: "Daily break, 17:00–18:00 New York time" };
  return { open: true, reason: "" };
}

/** Today's range, the 14-day ATR of completed days and the change since the prior close. */
export function dayStats(daily: Bar[]): { high: number; low: number; open: number; prior_close: number | null; change_pct: number | null; atr14: number | null; range_atr: number | null } | null {
  if (!daily.length) return null;
  const today = daily[daily.length - 1];
  const done = daily.slice(0, -1);
  const a = done.length > 14 ? atr(done.map((b) => b.high), done.map((b) => b.low), done.map((b) => b.close), 14).pop()! : NaN;
  const prior = done.length ? done[done.length - 1].close : null;
  const atr14 = Number.isFinite(a) ? a : null;
  return {
    high: today.high,
    low: today.low,
    open: today.open,
    prior_close: prior,
    change_pct: prior ? ((today.close - prior) / prior) * 100 : null,
    atr14,
    range_atr: atr14 ? (today.high - today.low) / atr14 : null,
  };
}

/** Market info's market context for one instrument. */
export function contextPayload(inst: Instrument, now = Date.now()): Promise<Record<string, any>> {
  return cached(`ctx|${inst.source}|${inst.id}`, async () => {
    let daily: Bar[] = [];
    let dayError: string | null = null;
    try {
      daily = await getHistory(inst, "1d", 40, null);
    } catch (err) {
      if (inst.source !== "oanda") throw err;
      dayError = err instanceof Error ? err.message : String(err);
    }
    const day = daily.length ? dayStats(daily) : null;
    const out: Record<string, any> = {
      canonical_id: inst.id,
      asset_class: inst.assetClass,
      source: inst.source,
      venue: inst.venueName,
      quote: inst.quote,
      day,
      day_error: dayError,
      computed_at: Math.floor(now / 1000),
    };
    if (inst.assetClass === "METAL") {
      out.session = metalsOpen(now);
    }
    return out;
  }, now);
}
