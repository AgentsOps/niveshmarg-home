/**
 * The multi-timeframe trend strip (docs/plans/gochart-trader-tools.md §5.3): one timeframe's
 * trend from its closed bars, read two ways:
 *
 * - structure: the direction of the last break of structure or change of character (the SMC
 *   engine's detectStructureBreaks, swing lookback 5);
 * - EMAs: up when the close is above the 50 EMA and the 50 above the 200, down when both are
 *   below, flat otherwise.
 *
 * The trend is the structure's direction when the EMAs agree or are flat, "mixed" when they
 * disagree, and the EMAs' when there is no structure break yet. Where the close sits in the
 * dealing range (last confirmed swing high and low) says premium, discount or equilibrium (the
 * middle 10 %).
 */
import { causalSwings, detectStructureBreaks } from "./smc";
import type { Bar } from "./core";

export type Dir = "up" | "down";
export type Trend = Dir | "mixed";

export interface TrendRead {
  tf: string;
  trend: Trend | null;
  structure: { type: "BOS" | "CHOCH"; dir: Dir; time: number; level: number } | null;
  ema: Dir | "flat" | null;
  ema50: number | null;
  ema200: number | null;
  zone: "premium" | "discount" | "equilibrium" | null;
  range: { high: number; low: number } | null;
  close: number | null;
  bars: number;
}

/** Exponential moving average seeded with the simple average of the first `period` values (NaN before). */
export function ema(values: number[], period: number): number[] {
  const out = new Array<number>(values.length).fill(NaN);
  if (values.length < period || period < 1) return out;
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let prev = sum / period;
  out[period - 1] = prev;
  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

const finite = (v: number) => (Number.isFinite(v) ? v : null);

/** One timeframe's trend from its closed bars (oldest first). */
export function trendRead(bars: Bar[], tf: string, swingLookback = 5): TrendRead {
  const n = bars.length;
  const close = n ? bars[n - 1].close : null;
  const closes = bars.map((b) => b.close);
  const e50 = n ? finite(ema(closes, 50)[n - 1]) : null;
  const e200 = n ? finite(ema(closes, 200)[n - 1]) : null;
  let emaDir: TrendRead["ema"] = null;
  if (close !== null && e50 !== null && e200 !== null) {
    emaDir = close > e50 && e50 > e200 ? "up" : close < e50 && e50 < e200 ? "down" : "flat";
  }

  const [bos, choch] = detectStructureBreaks(bars, swingLookback);
  const last = [...bos, ...choch].sort((a, b) => a.candle_index - b.candle_index).pop();
  const structure = last
    ? { type: last.type, dir: (last.direction === "BULLISH" ? "up" : "down") as Dir, time: last.time, level: last.level }
    : null;

  let trend: Trend | null = null;
  if (structure) trend = emaDir && emaDir !== "flat" && emaDir !== structure.dir ? "mixed" : structure.dir;
  else if (emaDir === "up" || emaDir === "down") trend = emaDir;

  // The dealing range: the last swing high and low confirmed by now
  let high: number | null = null;
  let low: number | null = null;
  for (const [, kind, , level] of causalSwings(bars.map((b) => b.high), bars.map((b) => b.low), swingLookback)) {
    if (kind === 1) high = level;
    else low = level;
  }
  let zone: TrendRead["zone"] = null;
  const range = high !== null && low !== null && high > low ? { high, low } : null;
  if (range && close !== null) {
    const pos = (close - range.low) / (range.high - range.low);
    zone = pos > 0.55 ? "premium" : pos < 0.45 ? "discount" : "equilibrium";
  }
  return { tf, trend, structure, ema: emaDir, ema50: e50, ema200: e200, zone, range, close, bars: n };
}

/** How many timeframes trend the signal's way (a long counts "up"). */
export function agreement(reads: Pick<TrendRead, "trend">[], long: boolean): number {
  const want: Dir = long ? "up" : "down";
  return reads.filter((r) => r.trend === want).length;
}
