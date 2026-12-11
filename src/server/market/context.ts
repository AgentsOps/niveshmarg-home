/**
 * What the trader bar above the chart shows (docs/plans/gochart-trader-tools.md §5.3–5.4):
 *
 * - mtfPayload: the trend on 5m, 15m, 1h, 4h and 1d from each one's closed bars
 *   (src/lib/quant/trend.ts), read from the history cache.
 * - contextPayload: today's range against the 14-day ATR and the change since the prior daily
 *   close for every instrument; for crypto, Binance USDⓈ-M futures' funding rate (and the time
 *   to the next funding), open interest with its 24-hour change, and the long/short account
 *   ratio, from Binance's public futures REST (no key); for metals, whether OANDA's market is
 *   open (Sunday 17:00 to Friday 17:00 New York time, with the daily 17:00–18:00 break).
 *
 * Binance's futures API is blocked in some countries: each futures number is fetched on its own
 * and left null when it can't be had, with the reason in `futures_error`. Both payloads are kept
 * a minute per instrument.
 */
import type { Instrument } from "@/lib/gochart/instruments";
import { atr, type Bar } from "@/lib/quant/core";
import { trendRead, type TrendRead } from "@/lib/quant/trend";
import { fetchWithTimeout } from "./candles";
import { getHistory } from "./history";
import { lastBarClosed } from "./studies";

export const MTF_TIMEFRAMES = ["5m", "15m", "1h", "4h", "1d"] as const;
const MTF_BARS = 400;
const TTL_MS = 60_000;
export const FAPI_BASE = "https://fapi.binance.com";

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
  return cached(`mtf|${inst.id}`, async () => {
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

/**
 * Whether OANDA's metals market is open at `nowMs`: from Sunday 17:00 to Friday 17:00 New York
 * time, closed for the daily break 17:00–18:00 (which also starts the week at 18:00 Sunday).
 */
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

async function fapi(path: string): Promise<any> {
  const res = await fetchWithTimeout(`${FAPI_BASE}${path}`, { headers: { Accept: "application/json" }, cache: "no-store" }, 6000);
  if (!res.ok) throw new Error(`Binance futures answered ${res.status}`);
  return res.json();
}

export interface Futures {
  funding_rate_pct: number | null;
  next_funding_time: number | null;
  mark_price: number | null;
  open_interest: number | null;
  open_interest_change_pct: number | null;
  long_short_ratio: number | null;
  long_pct: number | null;
}

/** The perpetual's funding, open interest and long/short ratio; each null when it can't be read. */
export async function futuresStats(symbol: string): Promise<{ futures: Futures; error: string | null }> {
  const q = `symbol=${encodeURIComponent(symbol)}`;
  const [premium, oi, oiHist, ratio] = await Promise.allSettled([
    fapi(`/fapi/v1/premiumIndex?${q}`),
    fapi(`/fapi/v1/openInterest?${q}`),
    fapi(`/futures/data/openInterestHist?${q}&period=1h&limit=25`),
    fapi(`/futures/data/globalLongShortAccountRatio?${q}&period=5m&limit=1`),
  ]);
  const val = <T>(r: PromiseSettledResult<any>, pick: (v: any) => T): T | null => {
    if (r.status !== "fulfilled") return null;
    const v = pick(r.value);
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };
  const hist = oiHist.status === "fulfilled" && Array.isArray(oiHist.value) ? oiHist.value : [];
  const firstOi = hist.length ? Number(hist[0].sumOpenInterest) : NaN;
  const nowOi = val(oi, (v) => Number(v.openInterest));
  const row = ratio.status === "fulfilled" && Array.isArray(ratio.value) ? ratio.value[ratio.value.length - 1] : null;
  const futures: Futures = {
    funding_rate_pct: val(premium, (v) => Number(v.lastFundingRate) * 100),
    next_funding_time: val(premium, (v) => Math.floor(Number(v.nextFundingTime) / 1000)),
    mark_price: val(premium, (v) => Number(v.markPrice)),
    open_interest: nowOi,
    open_interest_change_pct: nowOi !== null && Number.isFinite(firstOi) && firstOi > 0 ? ((nowOi - firstOi) / firstOi) * 100 : null,
    long_short_ratio: row && Number.isFinite(Number(row.longShortRatio)) ? Number(row.longShortRatio) : null,
    long_pct: row && Number.isFinite(Number(row.longAccount)) ? Number(row.longAccount) * 100 : null,
  };
  const failed = [premium, oi, oiHist, ratio].filter((r) => r.status === "rejected") as PromiseRejectedResult[];
  const error = failed.length === 4
    ? `Binance futures data is unreachable from this server (${failed[0].reason instanceof Error ? failed[0].reason.message : String(failed[0].reason)}).`
    : null;
  return { futures, error };
}

/** The trader bar's market context for one instrument. */
export function contextPayload(inst: Instrument, now = Date.now()): Promise<Record<string, any>> {
  return cached(`ctx|${inst.id}`, async () => {
    const [dailyRes, fut] = await Promise.allSettled([
      getHistory(inst, "1d", 40, null),
      inst.source === "binance" ? futuresStats(inst.sourceSymbol) : Promise.resolve(null),
    ]);
    // Fail only when nothing can be shown (metals' market hours need no prices)
    const noFutures = fut.status === "rejected" || fut.value === null || fut.value.error !== null;
    if (dailyRes.status === "rejected" && inst.source === "binance" && noFutures) throw dailyRes.reason;
    const day = dailyRes.status === "fulfilled" ? dayStats(dailyRes.value) : null;
    const out: Record<string, any> = {
      canonical_id: inst.id,
      asset_class: inst.assetClass,
      day,
      day_error: dailyRes.status === "rejected" ? String(dailyRes.reason?.message || dailyRes.reason) : null,
      computed_at: Math.floor(now / 1000),
    };
    if (inst.source === "binance") {
      const f = fut.status === "fulfilled" ? fut.value : null;
      out.futures = f?.futures ?? null;
      out.futures_error = f?.error ?? (fut.status === "rejected" ? String(fut.reason?.message || fut.reason) : null);
    } else {
      out.session = metalsOpen(now);
    }
    return out;
  }, now);
}
