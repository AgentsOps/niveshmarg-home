/**
 * Correlation between two instruments (docs/plans/gochart-trader-tools.md §6): Pearson
 * correlation of their log returns, on bars matched by period.
 *
 * Bars are matched by the period their middle falls in, so venues that open a bar at different
 * times of the period (OANDA's 4-hour bars, say) still line up. Returns run between consecutive
 * matched periods: when gold is closed at the weekend, crypto's Friday-to-Monday move is one
 * return, as gold's is.
 */
import type { Bar } from "./core";

/** The two series' log returns over the periods both have, with each return's period start (epoch s). */
export function matchedReturns(a: Bar[], b: Bar[], stepSec: number): { times: number[]; x: number[]; y: number[] } {
  const key = (bar: Bar) => Math.floor((bar.time + stepSec / 2) / stepSec);
  const byKey = new Map<number, Bar>();
  for (const bar of b) byKey.set(key(bar), bar);
  const pairs: [number, number, number][] = [];
  for (const bar of a) {
    const other = byKey.get(key(bar));
    if (other && bar.close > 0 && other.close > 0) pairs.push([key(bar) * stepSec, bar.close, other.close]);
  }
  const times: number[] = [];
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 1; i < pairs.length; i++) {
    times.push(pairs[i][0]);
    x.push(Math.log(pairs[i][1] / pairs[i - 1][1]));
    y.push(Math.log(pairs[i][2] / pairs[i - 1][2]));
  }
  return { times, x, y };
}

/** Pearson correlation of the last `n` pairs (all when omitted); null with fewer than 10 or no variance. */
export function pearson(x: number[], y: number[], n?: number): number | null {
  const len = Math.min(x.length, y.length);
  const k = n === undefined ? len : Math.min(n, len);
  if (k < 10) return null;
  let sx = 0, sy = 0;
  for (let i = len - k; i < len; i++) {
    sx += x[i];
    sy += y[i];
  }
  const mx = sx / k, my = sy / k;
  let cov = 0, vx = 0, vy = 0;
  for (let i = len - k; i < len; i++) {
    const dx = x[i] - mx, dy = y[i] - my;
    cov += dx * dy;
    vx += dx * dx;
    vy += dy * dy;
  }
  // flat (a variance at rounding level): no correlation
  if (!(vx > 1e-18 && vy > 1e-18)) return null;
  return Math.max(-1, Math.min(1, cov / Math.sqrt(vx * vy)));
}

/** The correlation over each `window` returns ending at every return from the `window`-th on. */
export function rollingCorrelation(times: number[], x: number[], y: number[], window: number): { time: number; value: number }[] {
  const out: { time: number; value: number }[] = [];
  for (let end = window; end <= x.length; end++) {
    const v = pearson(x.slice(end - window, end), y.slice(end - window, end));
    if (v !== null) out.push({ time: times[end - 1], value: v });
  }
  return out;
}
