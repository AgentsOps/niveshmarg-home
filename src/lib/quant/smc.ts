/**
 * Smart Money Concepts, ported line for line from niveshmarg-edge's apps/quant/smc.py: causal
 * order blocks, fair value gaps, structure breaks (BOS / CHoCH), liquidity sweeps, order-block
 * retest setups with their stop and targets, the trade simulation behind the track record, and
 * the chart overlay payload. Field names are edge's, so the ported chart code reads them as is.
 *
 * Causality: every pattern records the bar at which it becomes known (`confirmed_index`; for
 * structure breaks and sweeps, `candle_index` is that bar) and the first later bar that touches
 * it. A setup with signal_index t uses bars up to t only.
 *
 * Left out: edge's `retracements` summary (from the smartmoneyconcepts package, whose swing
 * detector looks ahead); the chart never shows it. Fair value gaps are the same 3-candle rule that
 * package implements, written out here.
 *
 * tests/gochart/parity.test.ts checks this against edge's own output on recorded candles.
 */
import { alignClosed, atr as atrSeries, pyFixed, pyRound, pyStr, resample, type Bar } from "./core";

export type Dir = "BULLISH" | "BEARISH";

export interface OrderBlock {
  type: Dir;
  top: number;
  bottom: number;
  time: number;
  candle_index: number;
  confirmed_index: number;
  is_mitigated: boolean;
  mitigated_time: number | null;
  mitigated_index: number | null;
  volume: number;
  strength_pct: number;
  mean_threshold: number;
  mitigated_50_index: number | null;
  mitigated_50_time: number | null;
  invalidated_index: number | null;
  invalidated_time: number | null;
}

export interface FairValueGap {
  type: Dir;
  top: number;
  bottom: number;
  time: number;
  candle_index: number;
  confirmed_index: number;
  is_filled: boolean;
  touched_index: number | null;
  filled_index: number | null;
}

export interface StructureBreak {
  type: "BOS" | "CHOCH";
  direction: Dir;
  level: number;
  time: number;
  candle_index: number;
  swing_index: number | null;
  swing_time: number | null;
}

export interface LiquiditySweep {
  type: "BSL_SWEEP" | "SSL_SWEEP";
  direction: Dir;
  level: number;
  sweep_price: number;
  time: number;
  candle_index: number;
  swing_time: number;
  swing_index: number;
  description: string;
}

/** (confirmed_index, kind, swing_index, price): kind 1 a swing high, -1 a swing low. */
export type SwingEvent = [number, 1 | -1, number, number];

const cols = (bars: Bar[]) => ({
  open: bars.map((b) => b.open),
  high: bars.map((b) => b.high),
  low: bars.map((b) => b.low),
  close: bars.map((b) => b.close),
  volume: bars.map((b) => (Number.isFinite(b.volume) ? b.volume : 1000)),
  times: bars.map((b) => b.time),
});

/** Python's round for prices: 2 decimals from 10, 4 from 0.1, else 8. */
export function roundPx(x: number): number {
  const ax = Math.abs(x);
  return pyRound(x, ax >= 10 ? 2 : ax >= 0.1 ? 4 : 8);
}

// Detection --------------------------------------------------------------------------------

/**
 * Swing points known without looking ahead, sorted by confirmation bar: a swing high at bar i
 * has a high above the `swingLength` bars before it and at least as high as the `swingLength`
 * bars after it, so it is known at the close of bar i + swingLength.
 */
export function causalSwings(highs: number[], lows: number[], swingLength: number): SwingEvent[] {
  const n = highs.length;
  const L = Math.max(1, Math.trunc(swingLength));
  const events: SwingEvent[] = [];
  for (let i = L; i < n - L; i++) {
    let beforeH = -Infinity;
    let afterH = -Infinity;
    let beforeL = Infinity;
    let afterL = Infinity;
    for (let j = i - L; j < i; j++) {
      beforeH = Math.max(beforeH, highs[j]);
      beforeL = Math.min(beforeL, lows[j]);
    }
    for (let j = i + 1; j <= i + L; j++) {
      afterH = Math.max(afterH, highs[j]);
      afterL = Math.min(afterL, lows[j]);
    }
    if (highs[i] > beforeH && highs[i] >= afterH) events.push([i + L, 1, i, highs[i]]);
    if (lows[i] < beforeL && lows[i] <= afterL) events.push([i + L, -1, i, lows[i]]);
  }
  return events.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
}

function swingsByConfirmation(highs: number[], lows: number[], L: number): Map<number, [1 | -1, number, number][]> {
  const byBar = new Map<number, [1 | -1, number, number][]>();
  for (const [confirmed, kind, idx, price] of causalSwings(highs, lows, L)) {
    if (!byBar.has(confirmed)) byBar.set(confirmed, []);
    byBar.get(confirmed)!.push([kind, idx, price]);
  }
  return byBar;
}

/** 3-candle fair value gaps at least `minGapPct` % tall, with their touch and fill bars. */
export function detectFairValueGaps(bars: Bar[], minGapPct = 0.05): FairValueGap[] {
  const n = bars.length;
  if (n < 3) return [];
  const { open, high, low, close, times } = cols(bars);
  const out: FairValueGap[] = [];
  for (let i = 1; i < n - 1; i++) {
    const up = close[i] > open[i];
    const down = close[i] < open[i];
    const bull = high[i - 1] < low[i + 1] && up;
    const bear = low[i - 1] > high[i + 1] && down;
    if (!bull && !bear) continue;
    const val = up ? 1 : -1;
    const top = up ? low[i + 1] : low[i - 1];
    const bottom = up ? high[i - 1] : high[i + 1];
    const base = val === 1 ? bottom : top;
    const gapPct = base > 0 ? ((top - bottom) / base) * 100 : 0;
    if (gapPct < minGapPct) continue;
    const fvg: FairValueGap = {
      type: val === 1 ? "BULLISH" : "BEARISH",
      top,
      bottom,
      time: times[i],
      candle_index: i,
      confirmed_index: Math.min(n - 1, i + 1),
      is_filled: false,
      touched_index: null,
      filled_index: null,
    };
    for (let j = i + 2; j < n; j++) {
      if (val === 1 ? low[j] <= top : high[j] >= bottom) {
        fvg.touched_index = j;
        break;
      }
    }
    for (let k = fvg.confirmed_index + 1; k < n; k++) {
      if (val === 1 ? low[k] <= bottom : high[k] >= top) {
        fvg.filled_index = k;
        fvg.is_filled = true;
        break;
      }
    }
    out.push(fvg);
  }
  return out;
}

function makeOb(direction: Dir, obIdx: number, confirmIdx: number, c: ReturnType<typeof cols>): OrderBlock {
  const top = c.high[obIdx];
  const bottom = c.low[obIdx];
  const window = c.volume.slice(Math.max(0, confirmIdx - 2), confirmIdx + 1);
  const impulse = window.slice(-2).reduce((a, b) => a + b, 0);
  const base = window.length === 3 ? window[0] : 0;
  const hi = Math.max(impulse, base);
  const strength = hi > 0 ? (Math.min(impulse, base) / hi) * 100 : 0;
  return {
    type: direction,
    top,
    bottom,
    time: c.times[obIdx],
    candle_index: obIdx,
    confirmed_index: confirmIdx,
    is_mitigated: false,
    mitigated_time: null,
    mitigated_index: null,
    volume: window.reduce((a, b) => a + b, 0),
    strength_pct: pyRound(strength, 2),
    mean_threshold: (top + bottom) / 2,
    mitigated_50_index: null,
    mitigated_50_time: null,
    invalidated_index: null,
    invalidated_time: null,
  };
}

/** Retest / 50% retest and invalidation bars, scanning only bars after confirmation. */
function trackObRetest(ob: OrderBlock, c: ReturnType<typeof cols>, closeMitigation: boolean): void {
  const n = c.close.length;
  const start = ob.confirmed_index + 1;
  if (start >= n) return;
  const bull = ob.type === "BULLISH";
  const probe = (k: number) =>
    bull ? (closeMitigation ? Math.min(c.open[k], c.close[k]) : c.low[k]) : closeMitigation ? Math.max(c.open[k], c.close[k]) : c.high[k];
  let inv = -1;
  for (let k = start; k < n; k++) {
    if (bull ? c.close[k] < ob.bottom : c.close[k] > ob.top) {
      inv = k;
      break;
    }
  }
  const end = inv >= 0 ? inv : n;
  let hit = -1;
  let hit50 = -1;
  for (let k = start; k < end; k++) {
    const p = probe(k);
    if (hit < 0 && (bull ? p <= ob.top : p >= ob.bottom)) hit = k;
    if (hit50 < 0 && (bull ? p <= ob.mean_threshold : p >= ob.mean_threshold)) hit50 = k;
    if (hit >= 0 && hit50 >= 0) break;
  }
  if (hit >= 0) {
    ob.mitigated_index = hit;
    ob.mitigated_time = c.times[hit];
    ob.is_mitigated = true;
  }
  if (hit50 >= 0) {
    ob.mitigated_50_index = hit50;
    ob.mitigated_50_time = c.times[hit50];
  }
  if (inv >= 0) {
    ob.invalidated_index = inv;
    ob.invalidated_time = c.times[inv];
  }
}

/**
 * Order blocks, causally: a close through the latest confirmed, unbroken swing leaves a block on
 * the candle with the lowest low (bullish) / highest high (bearish) between that swing and the
 * breaking bar. `lookback` keeps the most recent N (null: all).
 */
export function detectOrderBlocks(bars: Bar[], lookback: number | null = 20, swingLookback = 5, closeMitigation = false): OrderBlock[] {
  if (bars.length < swingLookback * 2 + 2) return [];
  const c = cols(bars);
  const n = bars.length;
  const swings = swingsByConfirmation(c.high, c.low, swingLookback);
  let lastHigh: [number, number] | null = null;
  let lastLow: [number, number] | null = null;
  const obs: OrderBlock[] = [];
  for (let t = 0; t < n; t++) {
    for (const [kind, idx, price] of swings.get(t) || []) {
      if (kind === 1) lastHigh = [idx, price];
      else lastLow = [idx, price];
    }
    if (lastHigh && c.close[t] > lastHigh[1]) {
      const lo = lastHigh[0] + 1;
      const hi = t - 1;
      let best = lo <= hi ? lo : t - 1;
      for (let j = best + 1; j <= hi; j++) if (c.low[j] < c.low[best]) best = j;
      obs.push(makeOb("BULLISH", best, t, c));
      lastHigh = null;
    }
    if (lastLow && c.close[t] < lastLow[1]) {
      const lo = lastLow[0] + 1;
      const hi = t - 1;
      let best = lo <= hi ? lo : t - 1;
      for (let j = best + 1; j <= hi; j++) if (c.high[j] > c.high[best]) best = j;
      obs.push(makeOb("BEARISH", best, t, c));
      lastLow = null;
    }
  }
  for (const ob of obs) trackObRetest(ob, c, closeMitigation);
  obs.sort((a, b) => a.candle_index - b.candle_index);
  return lookback ? obs.slice(-lookback) : obs;
}

/** BOS and CHoCH, stamped on the bar that breaks the latest confirmed swing. */
export function detectStructureBreaks(bars: Bar[], swingLookback = 5, closeBreak = true): [StructureBreak[], StructureBreak[]] {
  if (bars.length < swingLookback * 2 + 2) return [[], []];
  const c = cols(bars);
  const swings = swingsByConfirmation(c.high, c.low, swingLookback);
  let lastHigh: [number, number] | null = null;
  let lastLow: [number, number] | null = null;
  let trend: Dir | null = null;
  const bos: StructureBreak[] = [];
  const choch: StructureBreak[] = [];
  for (let t = 0; t < bars.length; t++) {
    for (const [kind, idx, price] of swings.get(t) || []) {
      if (kind === 1) lastHigh = [idx, price];
      else lastLow = [idx, price];
    }
    const up = closeBreak ? c.close[t] : c.high[t];
    const down = closeBreak ? c.close[t] : c.low[t];
    if (lastHigh && up > lastHigh[1]) {
      const kind = trend === "BEARISH" ? "CHOCH" : "BOS";
      const brk: StructureBreak = { type: kind, direction: "BULLISH", level: lastHigh[1], time: c.times[t], candle_index: t, swing_index: lastHigh[0], swing_time: c.times[lastHigh[0]] };
      (kind === "CHOCH" ? choch : bos).push(brk);
      trend = "BULLISH";
      lastHigh = null;
    }
    if (lastLow && down < lastLow[1]) {
      const kind = trend === "BULLISH" ? "CHOCH" : "BOS";
      const brk: StructureBreak = { type: kind, direction: "BEARISH", level: lastLow[1], time: c.times[t], candle_index: t, swing_index: lastLow[0], swing_time: c.times[lastLow[0]] };
      (kind === "CHOCH" ? choch : bos).push(brk);
      trend = "BEARISH";
      lastLow = null;
    }
  }
  return [bos, choch];
}

function makeSweep(kind: 1 | -1, level: number, pierceIdx: number, confirmIdx: number, swingIdx: number, c: ReturnType<typeof cols>): LiquiditySweep {
  if (kind === 1) {
    const px = Math.max(...c.high.slice(pierceIdx, confirmIdx + 1));
    return {
      type: "BSL_SWEEP", direction: "BEARISH", level: pyRound(level, 2), sweep_price: pyRound(px, 2),
      time: c.times[confirmIdx], candle_index: confirmIdx, swing_time: c.times[swingIdx], swing_index: swingIdx,
      description: `Buyside Liquidity (BSL) Swept at ${pyFixed(level, 2)} (High: ${pyFixed(px, 2)})`,
    };
  }
  const px = Math.min(...c.low.slice(pierceIdx, confirmIdx + 1));
  return {
    type: "SSL_SWEEP", direction: "BULLISH", level: pyRound(level, 2), sweep_price: pyRound(px, 2),
    time: c.times[confirmIdx], candle_index: confirmIdx, swing_time: c.times[swingIdx], swing_index: swingIdx,
    description: `Sellside Liquidity (SSL) Swept at ${pyFixed(level, 2)} (Low: ${pyFixed(px, 2)})`,
  };
}

/**
 * Buyside / sellside liquidity sweeps: a bar trades beyond a confirmed swing and closes back, or
 * closes beyond and the very next bar closes back (stamped on that next bar). A swing accepted
 * beyond (two closes past it) is spent; swings older than `maxAge` bars are ignored.
 */
export function detectLiquiditySweeps(bars: Bar[], swingLookback = 4, maxAge = 45): LiquiditySweep[] {
  if (bars.length < swingLookback * 2 + 3) return [];
  const c = cols(bars);
  const n = bars.length;
  const sweeps: LiquiditySweep[] = [];
  for (const [confirmed, kind, sIdx, level] of causalSwings(c.high, c.low, swingLookback)) {
    let piercedAt: number | null = null;
    for (let k = confirmed + 1; k < Math.min(n, sIdx + maxAge); k++) {
      const beyond = kind === 1 ? c.high[k] > level : c.low[k] < level;
      const back = kind === 1 ? c.close[k] <= level : c.close[k] >= level;
      if (piercedAt !== null) {
        if (back) sweeps.push(makeSweep(kind, level, piercedAt, k, sIdx, c));
        break;
      }
      if (beyond) {
        if (back) {
          sweeps.push(makeSweep(kind, level, k, k, sIdx, c));
          break;
        }
        piercedAt = k;
      }
    }
  }
  return sweeps.sort((a, b) => a.candle_index - b.candle_index || a.time - b.time);
}

// Setups ----------------------------------------------------------------------------------

/** Roughly 16x the chart timeframe. */
export const HIGHER_TIMEFRAME: Record<string, string> = { "1m": "15m", "3m": "1h", "5m": "1h", "15m": "4h", "30m": "4h", "1h": "4h", "2h": "1d", "4h": "1d", "1d": "1w" };
export const CONFLUENCES = ["trend", "htf", "discount", "sweep", "fvg", "rejection"] as const;

export interface SetupParams {
  swing_lookback: number;
  max_retest_bars: number;
  atr_period: number;
  stop_buffer_atr: number;
  min_risk_atr: number;
  max_risk_atr: number;
  target: "liquidity" | "fixed";
  reward_risk: number;
  min_reward_risk: number;
  require_trend: boolean;
  require_htf: boolean;
  require_discount: boolean;
  require_rejection: boolean;
  require_sweep: boolean;
  break_types: string[];
  higher_timeframe: string | null;
  min_confluence: number;
  cost_pct: number;
  max_cost_r: number | null;
  valid_bars: number;
}

export const DEFAULT_SETUP_PARAMS: SetupParams = {
  swing_lookback: 5, max_retest_bars: 40, atr_period: 14, stop_buffer_atr: 0.25, min_risk_atr: 0.5, max_risk_atr: 3.0,
  target: "liquidity", reward_risk: 2.0, min_reward_risk: 1.5, require_trend: true, require_htf: false,
  require_discount: true, require_rejection: false, require_sweep: false, break_types: ["BOS", "CHOCH"],
  higher_timeframe: null, min_confluence: 0, cost_pct: 0.05, max_cost_r: 0.2, valid_bars: 30,
};

export interface SMCSetup {
  direction: "LONG" | "SHORT";
  signal_index: number;
  time: number;
  entry: number;
  stop: number;
  tp1: number;
  tp2: number;
  risk: number;
  reward_risk: number;
  atr: number;
  ob_type: Dir;
  ob_top: number;
  ob_bottom: number;
  ob_index: number;
  ob_time: number;
  ob_confirmed_index: number;
  break_type: string;
  break_level: number;
  leg_extreme: number;
  equilibrium: number | null;
  confluences: string[];
  reasons: string[];
}

/** Structure direction after each bar's close (a bar that breaks both ways ends bearish). */
function trendByBar(breaks: StructureBreak[], n: number): (Dir | null)[] {
  const perBar = new Map<number, Set<Dir>>();
  for (const b of breaks) {
    if (!perBar.has(b.candle_index)) perBar.set(b.candle_index, new Set());
    perBar.get(b.candle_index)!.add(b.direction);
  }
  const out: (Dir | null)[] = new Array(n).fill(null);
  let state: Dir | null = null;
  for (let t = 0; t < n; t++) {
    const dirs = perBar.get(t);
    if (dirs) state = dirs.has("BEARISH") ? "BEARISH" : "BULLISH";
    out[t] = state;
  }
  return out;
}

/** Higher-timeframe structure per base bar, from higher bars closed when the base bar opened. */
export function htfTrend(bars: Bar[], timeframe: string | null, swingLookback = 5, higherTimeframe: string | null = null): (Dir | null)[] | null {
  const higherTf = higherTimeframe || HIGHER_TIMEFRAME[String(timeframe || "")];
  if (!higherTf) return null;
  const higher = resample(bars, higherTf);
  const n = bars.length;
  if (higher.length < swingLookback * 2 + 2) return new Array(n).fill(null);
  const [bos, choch] = detectStructureBreaks(higher, swingLookback);
  const trendH = trendByBar([...bos, ...choch], higher.length);
  const map = alignClosed(higher.map((b) => b.time), bars.map((b) => b.time), higherTf);
  return map.map((i) => (i >= 0 ? trendH[i] : null));
}

/** The latest confirmed swing high and low as known at each bar's close (NaN before). */
function swingRangeByBar(highs: number[], lows: number[], L: number): [number[], number[]] {
  const n = highs.length;
  const hi = new Array<number>(n).fill(NaN);
  const lo = new Array<number>(n).fill(NaN);
  for (const [confirmed, kind, , price] of causalSwings(highs, lows, L)) {
    if (confirmed < n) (kind === 1 ? hi : lo)[confirmed] = price;
  }
  for (let i = 1; i < n; i++) {
    if (Number.isNaN(hi[i])) hi[i] = hi[i - 1];
    if (Number.isNaN(lo[i])) lo[i] = lo[i - 1];
  }
  return [hi, lo];
}

function inSpan(indices: number[], lo: number, hi: number): boolean {
  for (const i of indices) if (i >= lo) return i <= hi;
  return false;
}

function setupsFrom(
  bars: Bar[], obs: OrderBlock[], breaks: StructureBreak[], sweeps: LiquiditySweep[], fvgs: FairValueGap[],
  timeframe: string | null, params: SetupParams,
): SMCSetup[] {
  const n = bars.length;
  const c = cols(bars);
  const atr = atrSeries(c.high, c.low, c.close, params.atr_period);
  const trend = trendByBar(breaks, n);
  const htf = htfTrend(bars, timeframe, params.swing_lookback, params.higher_timeframe);
  const higherTf = params.higher_timeframe || HIGHER_TIMEFRAME[String(timeframe || "")] || "";
  const [rangeHigh, rangeLow] = swingRangeByBar(c.high, c.low, params.swing_lookback);
  const breakAt = new Map<string, StructureBreak>();
  for (const b of breaks) breakAt.set(`${b.candle_index}|${b.direction}`, b);
  const sweepIdx: Record<Dir, number[]> = { BULLISH: [], BEARISH: [] };
  for (const s of sweeps) sweepIdx[s.direction].push(s.candle_index);
  const fvgIdx: Record<Dir, number[]> = { BULLISH: [], BEARISH: [] };
  for (const f of fvgs) fvgIdx[f.type].push(f.candle_index);
  for (const d of ["BULLISH", "BEARISH"] as Dir[]) {
    sweepIdx[d].sort((a, b) => a - b);
    fvgIdx[d].sort((a, b) => a - b);
  }
  const L = params.swing_lookback;

  const setups: SMCSetup[] = [];
  for (const ob of obs) {
    const t = ob.mitigated_index;
    if (t === null || t >= n || t - ob.confirmed_index > params.max_retest_bars) continue;
    const d = ob.type;
    const bull = d === "BULLISH";
    const sign = bull ? 1 : -1;
    const trendOk = trend[t] === d;
    const htfOk = htf !== null && htf[t] === d;
    if ((params.require_trend && !trendOk) || (params.require_htf && !htfOk)) continue;
    const brk = breakAt.get(`${ob.confirmed_index}|${d}`);
    if (!params.break_types.includes(brk ? brk.type : "BOS")) continue;
    const hiR = rangeHigh[t];
    const loR = rangeLow[t];
    const equilibrium = Number.isFinite(hiR) && Number.isFinite(loR) && hiR > loR ? (hiR + loR) / 2 : NaN;
    let extreme: number;
    let discountOk: boolean;
    let rejectionOk: boolean;
    if (bull) {
      extreme = Math.max(...c.high.slice(ob.candle_index, t + 1));
      discountOk = Number.isFinite(equilibrium) && c.close[t] <= equilibrium;
      rejectionOk = c.close[t] > ob.top;
    } else {
      extreme = Math.min(...c.low.slice(ob.candle_index, t + 1));
      discountOk = Number.isFinite(equilibrium) && c.close[t] >= equilibrium;
      rejectionOk = c.close[t] < ob.bottom;
    }
    if ((params.require_discount && !discountOk) || (params.require_rejection && !rejectionOk)) continue;
    const a = atr[t];
    if (!Number.isFinite(a) || a <= 0) continue;
    const entry = c.close[t];
    let stop = bull ? ob.bottom - params.stop_buffer_atr * a : ob.top + params.stop_buffer_atr * a;
    let risk = (entry - stop) * sign;
    if (risk < params.min_risk_atr * a) {
      risk = params.min_risk_atr * a;
      stop = entry - sign * risk;
    }
    if (risk > params.max_risk_atr * a) continue;
    const costR = (((2 * params.cost_pct) / 100) * entry) / risk;
    if (params.max_cost_r !== null && costR > params.max_cost_r) continue;
    let tp1: number;
    let rr: number;
    if (params.target === "liquidity") {
      tp1 = extreme;
      rr = ((tp1 - entry) * sign) / risk;
      if (rr < params.min_reward_risk) continue;
    } else {
      rr = params.reward_risk;
      tp1 = entry + sign * rr * risk;
    }
    const tp2 = entry + sign * Math.max(rr + 1, 3) * risk;
    if (!bull && tp2 <= 0) continue;
    const sweepOk = inSpan(sweepIdx[d], ob.candle_index - L, ob.confirmed_index);
    if (params.require_sweep && !sweepOk) continue;
    const fvgOk = inSpan(fvgIdx[d], ob.candle_index, ob.confirmed_index);
    const flags: Record<string, boolean> = { trend: trendOk, htf: htfOk, discount: discountOk, sweep: sweepOk, fvg: fvgOk, rejection: rejectionOk };
    const confluences = CONFLUENCES.filter((k) => flags[k]);
    if (confluences.length < params.min_confluence) continue;

    const word = bull ? "bullish" : "bearish";
    const kind = (brk ? brk.type : "BOS").replace("CHOCH", "CHoCH");
    const level = brk ? brk.level : bull ? ob.top : ob.bottom;
    const reasons = [
      `${word[0].toUpperCase()}${word.slice(1)} ${kind} through ${pyStr(roundPx(level))} left an order block ` +
        `${pyStr(roundPx(ob.bottom))}-${pyStr(roundPx(ob.top))}; retested ${t - ob.confirmed_index} bar(s) later`,
    ];
    if (htfOk) reasons.push(`${higherTf} structure is ${word}`);
    if (discountOk) reasons.push(`Entry ${bull ? "below" : "above"} the swing range's 50% (${pyStr(roundPx(equilibrium))}): ${bull ? "discount" : "premium"}`);
    if (sweepOk) reasons.push(`${bull ? "Sell" : "Buy"}-side liquidity swept before the break`);
    if (fvgOk) reasons.push("The impulse left a fair value gap");
    if (params.target === "liquidity") reasons.push(`Target: the leg's ${bull ? "high" : "low"} ${pyStr(roundPx(extreme))} (${bull ? "buy" : "sell"}-side liquidity)`);
    setups.push({
      direction: bull ? "LONG" : "SHORT", signal_index: t, time: c.times[t], entry, stop, tp1, tp2, risk, reward_risk: rr,
      atr: a, ob_type: d, ob_top: ob.top, ob_bottom: ob.bottom, ob_index: ob.candle_index, ob_time: ob.time,
      ob_confirmed_index: ob.confirmed_index, break_type: kind, break_level: level, leg_extreme: extreme,
      equilibrium: Number.isFinite(equilibrium) ? equilibrium : null, confluences: [...confluences], reasons,
    });
  }

  // One setup per bar and direction: more confluences, then the newer block
  const best = new Map<string, SMCSetup>();
  for (const s of setups) {
    const key = `${s.signal_index}|${s.direction}`;
    const cur = best.get(key);
    if (!cur || s.confluences.length > cur.confluences.length || (s.confluences.length === cur.confluences.length && s.ob_index > cur.ob_index)) best.set(key, s);
  }
  return [...best.values()].sort((a, b) => a.signal_index - b.signal_index || (a.direction < b.direction ? -1 : a.direction > b.direction ? 1 : 0));
}

/** Order-block retest setups, causally. */
export function detectSmcSetups(bars: Bar[], timeframe: string | null = null, params: SetupParams = DEFAULT_SETUP_PARAMS): SMCSetup[] {
  const L = params.swing_lookback;
  if (bars.length < L * 2 + 3) return [];
  const obs = detectOrderBlocks(bars, null, L);
  const [bos, choch] = detectStructureBreaks(bars, L);
  const sweeps = detectLiquiditySweeps(bars, Math.max(2, L - 1));
  const fvgs = detectFairValueGaps(bars);
  return setupsFrom(bars, obs, [...bos, ...choch], sweeps, fvgs, timeframe, params);
}

// Trade simulation -------------------------------------------------------------------------

export interface SimSignal {
  signal_index: number;
  direction: string;
  entry: number;
  stop: number;
  tp1: number;
}

/** Gap opens fill at the open. If both levels are touched inside the bar, the stop takes precedence. */
export function bracketExit(bar: Bar, long: boolean, stop: number, target: number): [number, "STOP" | "TP1"] | null {
  if (long ? bar.open <= stop : bar.open >= stop) return [bar.open, "STOP"];
  if (long ? bar.open >= target : bar.open <= target) return [bar.open, "TP1"];
  if (long ? bar.low <= stop : bar.high >= stop) return [stop, "STOP"];
  if (long ? bar.high >= target : bar.low <= target) return [target, "TP1"];
  return null;
}

/**
 * Trade each signal from the next bar's open: a bar touching both levels is a stop, an open beyond
 * either fills there, after `maxHold` bars it closes at that bar's close; a trade the data ends
 * inside is 'OPEN'. With `oneAtATime`, signals while a trade is open are skipped.
 */
export function simulateSignals(bars: Bar[], signals: SimSignal[], maxHold = 100, feePct = 0, oneAtATime = true): Record<string, any>[] {
  const n = bars.length;
  const trades: Record<string, any>[] = [];
  let busyUntil = -1;
  for (const sig of [...signals].sort((a, b) => a.signal_index - b.signal_index)) {
    const t = Math.trunc(sig.signal_index);
    if (oneAtATime && t < busyUntil) continue;
    const long = ["LONG", "BUY"].includes(String(sig.direction).toUpperCase());
    const stop = sig.stop;
    const tp = sig.tp1;
    const planned = sig.entry;
    const risk = Math.abs(planned - stop);
    const k = t + 1;
    const base = { signal_index: t, direction: long ? "LONG" : "SHORT", entry: planned, stop, tp1: tp };
    if (risk <= 0) continue;
    if (k >= n) {
      trades.push({ ...base, outcome: "OPEN" });
      continue;
    }
    const fill = bars[k].open;
    let exit: [number, number, string] | null = null;
    const last = k + maxHold - 1;
    for (let j = k; j <= Math.min(n - 1, last); j++) {
      const hit = bracketExit(bars[j], long, stop, tp);
      if (hit) {
        exit = [j, ...hit];
        break;
      }
    }
    if (exit === null) {
      if (last > n - 1) {
        trades.push({ ...base, outcome: "OPEN", fill });
        busyUntil = n;
        continue;
      }
      exit = [last, bars[last].close, "TIMEOUT"];
    }
    const [j, px, outcome] = exit;
    const sign = long ? 1 : -1;
    const grossR = (sign * (px - fill)) / risk;
    const feeR = ((feePct / 100) * (fill + px)) / risk;
    trades.push({
      ...base, outcome, fill, exit_index: j, exit_price: px, bars_held: j - k + 1, gross_r: grossR, r: grossR - feeR,
      return_pct: ((sign * (px - fill)) / fill) * 100 - (feePct * (fill + px)) / fill,
    });
    busyUntil = j;
  }
  return trades;
}

/** numpy's pairwise sum (what ndarray.sum / mean use), so totals match edge to the last bit. */
export function npSum(values: number[]): number {
  const pairwise = (lo: number, n: number): number => {
    if (n < 8) {
      let s = 0;
      for (let i = lo; i < lo + n; i++) s += values[i];
      return s;
    }
    if (n <= 128) {
      const r = [values[lo], values[lo + 1], values[lo + 2], values[lo + 3], values[lo + 4], values[lo + 5], values[lo + 6], values[lo + 7]];
      let i = 8;
      for (; i < n - (n % 8); i += 8) for (let k = 0; k < 8; k++) r[k] += values[lo + i + k];
      let res = r[0] + r[1] + (r[2] + r[3]) + (r[4] + r[5] + (r[6] + r[7]));
      for (; i < n; i++) res += values[lo + i];
      return res;
    }
    let n2 = Math.floor(n / 2);
    n2 -= n2 % 8;
    return pairwise(lo, n2) + pairwise(lo + n2, n - n2);
  };
  return pairwise(0, values.length);
}

/** Win rate, expectancy, profit factor and drawdown of closed trades (outcome != 'OPEN'). */
export function signalStats(trades: Record<string, any>[], riskPerTradePct = 1.0): Record<string, any> {
  const closed = trades.filter((t) => t.outcome !== "OPEN");
  const r = closed.map((t) => Number(t.r));
  if (!r.length) {
    return { trades: 0, wins: 0, losses: 0, win_rate: null, expectancy_r: null, profit_factor: null, total_r: 0.0, max_drawdown_r: 0.0,
      return_pct: 0.0, max_drawdown_pct: 0.0, tp1: 0, stops: 0, timeouts: 0, avg_bars_held: null };
  }
  let cum = 0;
  let peak = 0;
  let maxDd = 0;
  let equity = 1;
  let eqPeak = 1;
  let maxDdPct = 0;
  for (const x of r) {
    cum += x;
    peak = Math.max(peak, cum);
    maxDd = Math.max(maxDd, peak - cum);
    equity *= 1 + (riskPerTradePct / 100) * x;
    eqPeak = Math.max(eqPeak, equity);
    maxDdPct = Math.max(maxDdPct, (eqPeak - equity) / eqPeak);
  }
  const gains = npSum(r.filter((x) => x > 0));
  const losses = -npSum(r.filter((x) => x < 0));
  const wins = r.filter((x) => x > 0).length;
  return {
    trades: r.length,
    wins,
    losses: r.length - wins,
    win_rate: pyRound((wins / r.length) * 100, 1),
    expectancy_r: pyRound(npSum(r) / r.length, 3),
    profit_factor: losses > 0 ? pyRound(gains / losses, 2) : null,
    total_r: pyRound(npSum(r), 2),
    max_drawdown_r: pyRound(maxDd, 2),
    return_pct: pyRound((equity - 1) * 100, 2),
    max_drawdown_pct: pyRound(maxDdPct * 100, 2),
    tp1: closed.filter((t) => t.outcome === "TP1").length,
    stops: closed.filter((t) => t.outcome === "STOP").length,
    timeouts: closed.filter((t) => t.outcome === "TIMEOUT").length,
    avg_bars_held: pyRound(npSum(closed.map((t) => t.bars_held)) / closed.length, 1),
  };
}

const setupSignal = (s: SMCSetup): SimSignal => ({ signal_index: s.signal_index, direction: s.direction, entry: s.entry, stop: s.stop, tp1: s.tp1 });

// Chart overlay ---------------------------------------------------------------------------

export const SMC_DISPLAY_BARS = 150;
const ZONES_PER_SIDE = 3;
export const TRACK_RECORD_MAX_HOLD = 100;
const BULL = "#10b981";
const BEAR = "#f43f5e";

function nearest<T>(items: T[], price: number, key: (z: T) => number, limit: number): T[] {
  return items
    .map((z, i) => [z, i] as const)
    .sort((a, b) => Math.abs(key(a[0]) - price) - Math.abs(key(b[0]) - price) || a[1] - b[1])
    .slice(0, limit)
    .map(([z]) => z);
}

function obBox(ob: OrderBlock, endTime: number | null): Record<string, any> {
  const bull = ob.type === "BULLISH";
  return {
    type: "ORDER_BLOCK", direction: ob.type, top: roundPx(ob.top), bottom: roundPx(ob.bottom), mean_threshold: roundPx(ob.mean_threshold),
    start_time: ob.time, end_time: endTime, bg_color: bull ? "rgba(16, 185, 129, 0.16)" : "rgba(244, 63, 94, 0.16)",
    border_color: bull ? BULL : BEAR, mitigated: endTime !== null, label: `${bull ? "Bull" : "Bear"} OB`,
  };
}

function obBoxSetup(s: SMCSetup): Record<string, any> {
  const bull = s.ob_type === "BULLISH";
  return {
    type: "ORDER_BLOCK", direction: s.ob_type, top: roundPx(s.ob_top), bottom: roundPx(s.ob_bottom), mean_threshold: roundPx((s.ob_top + s.ob_bottom) / 2),
    start_time: s.ob_time, end_time: s.time, bg_color: bull ? "rgba(16, 185, 129, 0.24)" : "rgba(244, 63, 94, 0.24)",
    border_color: bull ? BULL : BEAR, mitigated: true, setup: true, label: `${bull ? "Bull" : "Bear"} OB (retest)`,
  };
}

function signalPayload(s: SMCSetup, canonicalId: string, price: number, rrNow: number, trackRecord: Record<string, any>) {
  const entry = roundPx(price);
  const stop = roundPx(s.stop);
  const tp1 = roundPx(s.tp1);
  const tp2 = roundPx(s.tp2);
  const rrText = `1:${pyFixed(rrNow, 1)}`;
  const action = s.direction === "LONG" ? "BUY" : "SELL";
  const signal = {
    id: `smc_${s.time}_${s.direction}`, symbol: canonicalId, action, direction: s.direction,
    setup: ["OB_RETEST", "FVG"].includes(s.break_type) ? s.break_type : "OB_RETEST",
    entry_price: entry, signal_price: roundPx(s.entry), price: entry, stop_loss: stop, tp1, tp2, risk_reward: rrText,
    reward_risk: pyRound(rrNow, 2), confluences: [...s.confluences], confluence_score: s.confluences.length, confluence_max: CONFLUENCES.length,
    reasoning: [...s.reasons], primary_reason: s.reasons[0] || "", track_record: trackRecord, time: String(s.time), signal_time: s.time,
    status: "ACTIVE", source: "SMC", zone_top: roundPx(s.ob_top), zone_bottom: roundPx(s.ob_bottom),
  } as Record<string, any>;
  const hud = {
    symbol: canonicalId, action, direction: s.direction, entry: pyStr(entry), entry_price: pyStr(entry), stop_loss: pyStr(stop),
    target_1: pyStr(tp1), tp1: pyStr(tp1), target_2: pyStr(tp2), tp2: pyStr(tp2), risk_reward: rrText, rr: rrText,
    confluences: [...s.confluences], confluence_score: s.confluences.length, confluence_max: CONFLUENCES.length,
    track_record: trackRecord, primary_reason: s.reasons[0] || "",
  } as Record<string, any>;
  return [signal, hud] as const;
}

export interface OverlayOptions {
  timeframe?: string | null;
  lastBarClosed?: boolean;
  displayBars?: number;
  costPct?: number;
  maxCostR?: number | null;
  params?: SetupParams;
  latestSignalsOnly?: boolean;
}

const toDict = <T extends object>(x: T): Record<string, any> => ({ ...x });

/**
 * The chart's SMC overlay and its current setup, from closed bars only (edge's
 * build_smc_overlay_payload). `lastBarClosed: false`: the last bar is forming and used only as
 * the current price, so nothing repaints inside a bar.
 */
export function buildSmcOverlayPayload(bars: Bar[], canonicalId = "", opts: OverlayOptions = {}): Record<string, any> {
  const timeframe = opts.timeframe ?? null;
  const lastBarClosed = opts.lastBarClosed ?? true;
  const displayBars = opts.displayBars ?? SMC_DISPLAY_BARS;
  let params = opts.params ?? { ...DEFAULT_SETUP_PARAMS };
  if (!opts.params) {
    if (opts.costPct !== undefined) params = { ...params, cost_pct: opts.costPct };
    if (opts.maxCostR !== undefined && opts.maxCostR !== null) params = { ...params, max_cost_r: opts.maxCostR };
  }
  const empty: Record<string, any> = {
    canonical_id: canonicalId, symbol: canonicalId, boxes: [], rays: [], lines: [], markers: [], hud_card: null, signal: null, setups: [],
    track_record: null, dealing_range: null, order_blocks: [], fair_value_gaps: [], bos: [], choch: [], structure_breaks: [], liquidity_sweeps: [],
  };
  const closed = lastBarClosed ? bars : bars.slice(0, -1);
  if (closed.length < Math.max(5, params.swing_lookback * 2 + 3)) return empty;

  const c = cols(closed);
  const times = c.times;
  const L = params.swing_lookback;
  const obs = detectOrderBlocks(closed, null, L);
  const fvgs = detectFairValueGaps(closed);
  const [bos, choch] = detectStructureBreaks(closed, L);
  const sweeps = detectLiquiditySweeps(closed, Math.max(2, L - 1));
  const setups = setupsFrom(closed, obs, [...bos, ...choch], sweeps, fvgs, timeframe, params);
  const bosD = bos.map(toDict);
  const chochD = choch.map(toDict);
  const analysis = {
    order_blocks: obs.slice(-20).map(toDict), fair_value_gaps: fvgs.map(toDict), bos: bosD, choch: chochD,
    structure_breaks: [...bosD, ...chochD], liquidity_sweeps: sweeps.map(toDict),
  };

  const price = bars[bars.length - 1].close;
  const n = closed.length;
  const last = n - 1;
  const windowStart = Math.max(0, n - Math.trunc(displayBars));
  const boxes: Record<string, any>[] = [];
  const rays: Record<string, any>[] = [];
  const lines: Record<string, any>[] = [];
  let markers: Record<string, any>[] = [];

  // Zones still in play: unmitigated, not closed through, nearest the price
  const liveObs = obs.filter((ob) => ob.mitigated_index === null && ob.invalidated_index === null);
  for (const side of ["BULLISH", "BEARISH"] as Dir[]) {
    for (const ob of nearest(liveObs.filter((o) => o.type === side), price, (o) => o.mean_threshold, ZONES_PER_SIDE)) boxes.push(obBox(ob, null));
  }
  const liveFvgs = fvgs.filter((f) => f.filled_index === null);
  for (const side of ["BULLISH", "BEARISH"] as Dir[]) {
    for (const f of nearest(liveFvgs.filter((g) => g.type === side), price, (g) => (g.top + g.bottom) / 2, ZONES_PER_SIDE)) {
      const bull = f.type === "BULLISH";
      boxes.push({
        type: "FVG", direction: f.type, top: roundPx(f.top), bottom: roundPx(f.bottom), start_time: f.time, end_time: null, mitigated: false,
        bg_color: bull ? "rgba(6, 182, 212, 0.12)" : "rgba(249, 115, 22, 0.12)", border_color: bull ? "#06b6d4" : "#f97316",
        label: `${bull ? "Bull" : "Bear"} FVG`,
      });
    }
  }

  for (const sb of [...bos, ...choch].map((b, i) => [b, i] as const).sort((a, b) => a[0].candle_index - b[0].candle_index || a[1] - b[1]).map(([b]) => b)) {
    if (sb.candle_index < windowStart) continue;
    const bull = sb.direction === "BULLISH";
    rays.push({
      type: "STRUCTURE", kind: sb.type, direction: sb.direction, price: roundPx(sb.level),
      start_time: sb.swing_time !== null ? sb.swing_time : sb.time, end_time: sb.time, color: bull ? BULL : BEAR,
      style: sb.type === "BOS" ? "dashed" : "solid", label: sb.type === "BOS" ? "BOS" : "CHoCH",
    });
  }
  for (const sw of sweeps) {
    if (sw.candle_index < windowStart) continue;
    const bsl = sw.type === "BSL_SWEEP";
    rays.push({
      type: "LIQUIDITY", kind: sw.type, direction: sw.direction, price: roundPx(sw.level), start_time: sw.swing_time, end_time: sw.time,
      color: bsl ? "#f59e0b" : "#06b6d4", style: "dotted", label: bsl ? "BSL" : "SSL",
    });
  }

  // Premium / discount of the latest confirmed swing range
  let dealingRange: Record<string, any> | null = null;
  let swingHigh: [number, number] | null = null;
  let swingLow: [number, number] | null = null;
  for (const [, kind, idx, lvl] of causalSwings(c.high, c.low, L)) {
    if (kind === 1) swingHigh = [idx, lvl];
    else swingLow = [idx, lvl];
  }
  if (swingHigh && swingLow && swingHigh[1] > swingLow[1]) {
    const eq = (swingHigh[1] + swingLow[1]) / 2;
    dealingRange = {
      high: roundPx(swingHigh[1]), low: roundPx(swingLow[1]), equilibrium: roundPx(eq), start_time: times[Math.min(swingHigh[0], swingLow[0])],
      zone: price > eq ? "PREMIUM" : "DISCOUNT",
    };
  }

  // Past setups and how they went (each on its own, before costs)
  const outcomes = new Map<number, Record<string, any>>();
  for (const tr of simulateSignals(closed, setups.map(setupSignal), TRACK_RECORD_MAX_HOLD, 0, false)) outcomes.set(tr.signal_index, tr);
  const setupDicts: Record<string, any>[] = [];
  const outcomeText: Record<string, string> = { TP1: "TP", STOP: "SL", TIMEOUT: "T/O" };
  for (const s of setups) {
    const tr = outcomes.get(s.signal_index) || {};
    setupDicts.push({ ...s, confluences: [...s.confluences], reasons: [...s.reasons], outcome: tr.outcome ?? null, r: tr.r ?? null });
    if (s.signal_index >= windowStart && s.signal_index < last - params.valid_bars + 1) {
      const long = s.direction === "LONG";
      markers.push({ time: s.time, position: long ? "belowBar" : "aboveBar", color: long ? BULL : BEAR, shape: long ? "arrowUp" : "arrowDown",
        text: `${long ? "L" : "S"} ${outcomeText[tr.outcome] || "open"}` });
    }
  }
  const resolved = setups.filter((s) => outcomes.has(s.signal_index) && outcomes.get(s.signal_index)!.outcome !== "OPEN").map((s) => outcomes.get(s.signal_index)!);
  const trackRecord = { ...signalStats(resolved), bars: n, max_hold: TRACK_RECORD_MAX_HOLD, basis: "before costs" };

  // The current setup: signalled on the latest closed bar(s), stop and target not reached since
  let signal: Record<string, any> | null = null;
  let hud: Record<string, any> | null = null;
  let current: SMCSetup | null = null;
  for (let k = setups.length - 1; k >= 0; k--) {
    const s = setups[k];
    if (s.signal_index <= last - params.valid_bars) break;
    const sign = s.direction === "LONG" ? 1 : -1;
    const after = bars.slice(s.signal_index + 1);
    let touched = false;
    if (after.length) {
      const lo = Math.min(...after.map((b) => b.low));
      const hi = Math.max(...after.map((b) => b.high));
      touched = sign > 0 ? lo <= s.stop || hi >= s.tp1 : hi >= s.stop || lo <= s.tp1;
    }
    const riskNow = (roundPx(price) - roundPx(s.stop)) * sign;
    const rrNow = riskNow > 0 ? ((roundPx(s.tp1) - roundPx(price)) * sign) / riskNow : 0;
    if (!touched && rrNow >= 1) {
      current = s;
      break;
    }
  }

  // No fresh setup: a retest of a recent order block (or else an unfilled fair value gap) on the
  // latest closed bar, held to the setups' own discipline
  if (current === null && closed.length >= 20) {
    const atr = atrSeries(c.high, c.low, c.close, params.atr_period);
    const trend = trendByBar([...bos, ...choch], n);
    const [rangeHigh, rangeLow] = swingRangeByBar(c.high, c.low, L);
    const hiR = rangeHigh[n - 1];
    const loR = rangeLow[n - 1];
    const eq = Number.isFinite(hiR) && Number.isFinite(loR) && hiR > loR ? (hiR + loR) / 2 : dealingRange ? dealingRange.equilibrium : NaN;
    const curTrend = trend[n - 1];
    let curAtr = Number.isFinite(atr[n - 1]) && atr[n - 1] > 0 ? atr[n - 1] : c.high[n - 1] - c.low[n - 1];
    curAtr = Math.max(curAtr, 0.01);
    const barHigh = c.high[n - 1];
    const barLow = c.low[n - 1];
    const barClose = c.close[n - 1];

    const zoneOk = (bull: boolean) => {
      if (curTrend && curTrend !== (bull ? "BULLISH" : "BEARISH")) return false;
      return !(Number.isFinite(eq) && ((bull && price > eq * 1.01) || (!bull && price < eq * 0.99)));
    };
    const retestLevels = (bull: boolean, top: number, bottom: number): [number, number] | null => {
      if (!(barLow <= top && barHigh >= bottom)) return null;
      if ((bull && barClose <= top) || (!bull && barClose >= bottom)) return null;
      let stop = bull ? bottom - params.stop_buffer_atr * curAtr : top + params.stop_buffer_atr * curAtr;
      let risk = bull ? price - stop : stop - price;
      if (risk <= 0) return null;
      if (risk < params.min_risk_atr * curAtr) {
        risk = params.min_risk_atr * curAtr;
        stop = bull ? price - risk : price + risk;
      }
      if (risk > params.max_risk_atr * curAtr) return null;
      if (params.max_cost_r !== null && ((2 * params.cost_pct) / 100) * price / risk > params.max_cost_r) return null;
      return [stop, risk];
    };
    const confFor = (bull: boolean, ...extra: string[]) => {
      const conf = curTrend === (bull ? "BULLISH" : "BEARISH") ? ["trend"] : [];
      if (Number.isFinite(eq) && ((bull && price <= eq) || (!bull && price >= eq))) conf.push(bull ? "discount" : "premium");
      return [...conf, ...extra, "rejection"];
    };

    let bestLive: SMCSetup | null = null;
    // 1. A recent order block, still valid, retested on the latest bar
    const recentObs = obs.filter((o) => o.invalidated_index === null && last - o.confirmed_index <= 40);
    for (let k = recentObs.length - 1; k >= 0; k--) {
      const ob = recentObs[k];
      const bull = ob.type === "BULLISH";
      const levels = zoneOk(bull) ? retestLevels(bull, ob.top, ob.bottom) : null;
      if (levels === null) continue;
      const [stop, risk] = levels;
      const extreme = bull ? Math.max(...c.high.slice(ob.candle_index)) : Math.min(...c.low.slice(ob.candle_index));
      const tp1 = params.target === "liquidity" && (bull ? extreme - price : price - extreme) >= 1.5 * risk ? extreme : bull ? price + 2 * risk : price - 2 * risk;
      const tp2 = bull ? Math.max(price + 3 * risk, tp1 + risk) : Math.min(price - 3 * risk, tp1 - risk);
      if (Math.min(tp1, tp2) <= 0) continue;
      const rrVal = (bull ? tp1 - price : price - tp1) / risk;
      if (rrVal < 1) continue;
      const word = bull ? "Bullish" : "Bearish";
      bestLive = {
        direction: bull ? "LONG" : "SHORT", signal_index: last, time: times[n - 1], entry: price, stop, tp1, tp2, risk, reward_risk: rrVal,
        atr: curAtr, ob_type: ob.type, ob_top: ob.top, ob_bottom: ob.bottom, ob_index: ob.candle_index, ob_time: ob.time,
        ob_confirmed_index: ob.confirmed_index, break_type: "BOS", break_level: bull ? ob.top : ob.bottom, leg_extreme: tp1,
        equilibrium: Number.isFinite(eq) ? eq : null, confluences: confFor(bull),
        reasons: [
          `${word} order block ${pyStr(roundPx(ob.bottom))}-${pyStr(roundPx(ob.top))} retested on this bar; it closed back ${bull ? "above" : "below"} the block`,
          `Stop ${pyStr(roundPx(stop))} beyond the block's far edge (${pyFixed(risk / curAtr, 1)} ATR)`,
          `Target ${pyStr(roundPx(tp1))} (R:R 1:${pyFixed(rrVal, 1)})`,
        ],
      };
      break;
    }
    // 2. Else a recent unfilled fair value gap, retested on the latest bar
    if (bestLive === null) {
      const recentFvgs = fvgs.filter((f) => f.filled_index === null && last - f.confirmed_index <= 25);
      for (let k = recentFvgs.length - 1; k >= 0; k--) {
        const f = recentFvgs[k];
        const bull = f.type === "BULLISH";
        const levels = zoneOk(bull) ? retestLevels(bull, f.top, f.bottom) : null;
        if (levels === null) continue;
        const [stop, risk] = levels;
        const tp1 = bull ? price + 2 * risk : price - 2 * risk;
        const tp2 = bull ? price + 3 * risk : price - 3 * risk;
        if (Math.min(tp1, tp2) <= 0) continue;
        const word = bull ? "Bullish" : "Bearish";
        bestLive = {
          direction: bull ? "LONG" : "SHORT", signal_index: last, time: times[n - 1], entry: price, stop, tp1, tp2, risk, reward_risk: 2.0,
          atr: curAtr, ob_type: f.type, ob_top: f.top, ob_bottom: f.bottom, ob_index: f.confirmed_index, ob_time: f.time,
          ob_confirmed_index: f.confirmed_index, break_type: "FVG", break_level: bull ? f.top : f.bottom, leg_extreme: tp1,
          equilibrium: Number.isFinite(eq) ? eq : null, confluences: confFor(bull, "fvg"),
          reasons: [
            `${word} fair value gap ${pyStr(roundPx(f.bottom))}-${pyStr(roundPx(f.top))} retested on this bar; it closed back ${bull ? "above" : "below"} the gap`,
            `Stop ${pyStr(roundPx(stop))} beyond the gap's far edge (${pyFixed(risk / curAtr, 1)} ATR)`,
            `Target ${pyStr(roundPx(tp1))} at 2R`,
          ],
        };
        break;
      }
    }
    if (bestLive !== null) current = bestLive;
  }

  // Never a target below zero or a TP2 short of TP1, whichever path built the setup
  if (current !== null && (Math.min(current.tp1, current.tp2) <= 0 || (current.tp2 - current.tp1) * (current.direction === "LONG" ? 1 : -1) <= 0)) current = null;
  if (current !== null) {
    const sign = current.direction === "LONG" ? 1 : -1;
    const riskNow = (roundPx(price) - roundPx(current.stop)) * sign;
    const rrNow = riskNow > 0 ? ((roundPx(current.tp1) - roundPx(price)) * sign) / riskNow : 0;
    if (rrNow >= 1) {
      [signal, hud] = signalPayload(current, canonicalId, price, rrNow, trackRecord);
      boxes.push(obBoxSetup(current));
      for (const [kind, px, color, style, label] of [
        ["STOP_LOSS", current.stop, "#ef4444", "dashed", "SL"],
        ["TAKE_PROFIT_1", current.tp1, BULL, "dashed", `TP1 1:${pyFixed(rrNow, 1)}`],
        ["TAKE_PROFIT_2", current.tp2, "#059669", "dotted", "TP2"],
      ] as const) {
        lines.push({ type: kind, price: roundPx(px), color, style, label: `${label}: ${pyStr(roundPx(px))}` });
      }
      const long = current.direction === "LONG";
      markers.push({ time: current.time, position: long ? "belowBar" : "aboveBar", color: long ? BULL : BEAR, shape: long ? "arrowUp" : "arrowDown", text: `SMC ${current.direction}` });
    }
  }
  markers = markers.map((m, i) => [m, i] as const).sort((a, b) => a[0].time - b[0].time || a[1] - b[1]).map(([m]) => m);

  const smcSignals: Record<string, any>[] = [];
  const latestOnly = opts.latestSignalsOnly === true;
  if (signal !== null && (!latestOnly || signal.signal_time === times[last])) smcSignals.push(signal);
  const statusOf: Record<string, string> = { TP1: "TARGET_HIT", STOP: "STOPPED", TIMEOUT: "EXPIRED" };
  for (let k = setupDicts.length - 1; k >= 0; k--) {
    const d = setupDicts[k];
    if ((d.signal_index ?? 0) < last - (latestOnly ? 0 : 150)) break;
    if (signal !== null && d.time === signal.signal_time && (!latestOnly || (d.direction === signal.direction && signal.setup === "OB_RETEST"))) continue;
    const dir = d.direction || "LONG";
    const entry = Number(d.entry ?? 0);
    const stop = Number(d.stop ?? 0);
    const tp1 = Number(d.tp1 ?? 0);
    const tp2 = Number(d.tp2 ?? 0);
    const risk = Math.abs(entry - stop);
    const reward = Math.abs(tp1 - entry);
    const rr = risk > 0 ? reward / risk : Number(d.reward_risk ?? 2.0);
    const reasons: string[] = d.reasons || [];
    smcSignals.push({
      id: `smc_${d.time}_${dir}`, symbol: canonicalId, action: dir === "LONG" ? "BUY" : "SELL", direction: dir, setup: latestOnly ? "OB_RETEST" : d.break_type || "OB_RETEST",
      entry_price: roundPx(entry), signal_price: roundPx(entry), price: roundPx(entry), stop_loss: roundPx(stop), tp1: roundPx(tp1), tp2: roundPx(tp2),
      risk_reward: `1:${pyFixed(rr, 1)}`, confluences: [...(d.confluences || [])], confluence_score: (d.confluences || []).length, confluence_max: CONFLUENCES.length,
      reasoning: [...reasons], primary_reason: reasons.length ? reasons[0] : `SMC ${dir} ${d.break_type || "OB_RETEST"}`, track_record: trackRecord,
      time: String(d.time), signal_time: Math.trunc(d.time), status: latestOnly ? "ACTIVE" : statusOf[d.outcome] || "DETECTED", source: "SMC",
    });
    if (!latestOnly && smcSignals.length >= 10) break;
  }
  if (latestOnly) return { signals: smcSignals };

  return {
    ...empty,
    ...analysis,
    boxes, rays, lines, markers, hud_card: hud, signal, signals: smcSignals,
    latest_signal: signal || (smcSignals.length ? smcSignals[0] : null),
    dealing_range: dealingRange,
    setups: setupDicts.filter((d) => d.signal_index >= windowStart),
    track_record: trackRecord, price: roundPx(price), last_bar_closed: lastBarClosed,
  };
}

/** The setups of a frame with how each went (for the backtested win rates). */
export function smcSetupOutcomes(bars: Bar[], timeframe: string | null, params: SetupParams): { setup: SMCSetup; outcome: string }[] {
  const setups = detectSmcSetups(bars, timeframe, params);
  const outcomes = new Map<number, Record<string, any>>();
  for (const tr of simulateSignals(bars, setups.map(setupSignal), TRACK_RECORD_MAX_HOLD, 0, false)) outcomes.set(tr.signal_index, tr);
  return setups.map((setup) => ({ setup, outcome: String(outcomes.get(setup.signal_index)?.outcome ?? "OPEN") }));
}
