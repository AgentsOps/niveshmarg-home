/**
 * ICT concepts beyond the ported SMC engine (docs/plans/gochart-trader-tools.md, Phase C1): the 26
 * SMC / ICT catalogue entries smc.ts doesn't detect, as 23 detectors. They read smc.ts's swings,
 * order blocks, fair value gaps, structure breaks and sweeps and never change them, so the parity
 * tests against edge still hold.
 *
 * Every detection is causal: `index` is the bar at whose close it is known, and nothing about it
 * changes when later bars arrive. `end_index` (where a zone was filled or traded through, a line
 * taken) is status, read from later bars, and is not part of the detection. Trades signal on a
 * bar's close and are simulated from the next bar's open by smc.ts's simulateSignals: stop beyond
 * the zone or the swept extreme (0.1 ATR buffer, at least 0.3 ATR of risk, at most 3 ATR),
 * target 2R unless the setup names its own.
 *
 * Several of these are rules of thumb written down, not exact definitions (ICT teaches them by
 * example): Market Maker models, Power of Three and inducement are labelled "possible". Session
 * concepts (Judas swing, Silver Bullet, Power of Three) use New York time, as ICT does: the day
 * starts at midnight, Asia is 20:00–00:00, the London killzone 02:00–05:00 and New York's
 * 07:00–10:00; the Silver Bullet hours are 03–04, 10–11 and 14–15. They need intraday bars.
 */
import { atr as atrSeries, timeframeSeconds, type Bar } from "./core";
import {
  causalSwings, detectFairValueGaps, detectLiquiditySweeps, detectOrderBlocks, detectStructureBreaks, roundPx, simulateSignals,
  type FairValueGap, type OrderBlock, type StructureBreak, type SwingEvent,
} from "./smc";
import { rateEntry, type WinRate } from "./winRates";

export const ICT_KEYS = [
  "mss", "displacement", "cisd", "inducement",
  "ifvg", "bpr", "breaker", "mitigation", "rejection", "propulsion", "unicorn", "vi", "void",
  "eqh", "eql", "irl", "erl",
  "ote", "judas", "turtle", "silver_bullet", "po3", "mmm",
] as const;
export type IctKey = (typeof ICT_KEYS)[number];

/** The keys that give a trade (entry, stop, target); the rest are drawn as context. */
export const ICT_TRADES: ReadonlySet<IctKey> = new Set<IctKey>(["ifvg", "bpr", "breaker", "mitigation", "rejection", "propulsion", "unicorn", "ote", "judas", "turtle", "silver_bullet"]);

export const ICT_LABELS: Record<IctKey, string> = {
  mss: "Market structure shift", displacement: "Displacement", cisd: "Change in state of delivery", inducement: "Inducement",
  ifvg: "Inverse FVG", bpr: "Balanced price range", breaker: "Breaker block", mitigation: "Mitigation block", rejection: "Rejection block",
  propulsion: "Propulsion block", unicorn: "Unicorn", vi: "Volume imbalance", void: "Liquidity void",
  eqh: "Equal highs", eql: "Equal lows", irl: "Internal range liquidity", erl: "External range liquidity",
  ote: "Optimal trade entry", judas: "Judas swing", turtle: "Turtle soup", silver_bullet: "Silver Bullet", po3: "Power of Three", mmm: "Market maker model",
};

export type Side = "bull" | "bear";

export interface IctEvent {
  key: IctKey;
  side: Side;
  /** The bar at whose close it is known. */
  index: number;
  /** Where it is drawn from (a bar index at or before `index`). */
  from: number;
  /** A zone (top above bottom) or a level (top equals bottom). */
  shape: "zone" | "level";
  top: number;
  bottom: number;
  label: string;
  note: string;
  /** Fixed width in bars (a candle's box); else drawn to `end_index`, or the chart's edge. */
  bars?: number;
  /** 0–100 for the heuristic models. */
  quality?: number;
  /** Status: the bar it was filled, taken or traded through (read from later bars). */
  end_index: number | null;
}

export interface IctTrade {
  key: IctKey;
  side: Side;
  /** The bar whose close signals it (at or after its zone's `index`). */
  signal_index: number;
  entry: number;
  stop: number;
  target: number;
  reason: string;
}

interface Ctx {
  bars: Bar[];
  n: number;
  o: number[];
  h: number[];
  l: number[];
  c: number[];
  t: number[];
  atr: number[];
  tf: string;
  swings: SwingEvent[];
  obs: OrderBlock[];
  fvgs: FairValueGap[];
  breaks: StructureBreak[];
  disp: Set<number>;
}

const SWING = 5;
const RETEST_BARS = 60;
const STOP_BUFFER_ATR = 0.1;
const MIN_RISK_ATR = 0.3;
const MAX_RISK_ATR = 3;
const TARGET_R = 2;

const atrAt = (x: Ctx, i: number) => {
  const a = x.atr[Math.min(Math.max(i, 0), x.n - 1)];
  return Number.isFinite(a) && a > 0 ? a : Math.max(x.h[i] - x.l[i], Math.abs(x.c[i]) * 1e-4, 1e-9);
};
const isBull = (x: Ctx, i: number) => x.c[i] > x.o[i];
const isBear = (x: Ctx, i: number) => x.c[i] < x.o[i];
const body = (x: Ctx, i: number) => Math.abs(x.c[i] - x.o[i]);

/** A trade at bar i's close with its stop beyond `invalidation`; null when the risk is out of bounds. */
function tradeAt(x: Ctx, key: IctKey, side: Side, i: number, invalidation: number, reason: string, target?: number, maxRiskAtr = MAX_RISK_ATR): IctTrade | null {
  const a = atrAt(x, i);
  const entry = x.c[i];
  let stop = side === "bull" ? invalidation - STOP_BUFFER_ATR * a : invalidation + STOP_BUFFER_ATR * a;
  let risk = side === "bull" ? entry - stop : stop - entry;
  if (!(risk > 0)) return null;
  if (risk < MIN_RISK_ATR * a) {
    risk = MIN_RISK_ATR * a;
    stop = side === "bull" ? entry - risk : entry + risk;
  }
  if (risk > maxRiskAtr * a) return null;
  let tp = side === "bull" ? entry + TARGET_R * risk : entry - TARGET_R * risk;
  if (target !== undefined && (side === "bull" ? target - entry : entry - target) >= risk) tp = target;
  return { key, side, signal_index: i, entry, stop, target: tp, reason };
}

/**
 * The first bar after `from` that retests a zone and closes on the trade's side ('outside': back
 * out of the zone; 'inside': at least not through it), or null. Stops looking when a bar closes
 * through the zone's far side or after RETEST_BARS bars. Also returns where the zone was traded
 * through (its end), when that happened first.
 */
function retest(x: Ctx, side: Side, top: number, bottom: number, from: number, mode: "outside" | "inside" = "outside"): { at: number | null; end: number | null } {
  for (let j = from + 1; j < Math.min(x.n, from + 1 + RETEST_BARS); j++) {
    if (side === "bull" ? x.c[j] < bottom : x.c[j] > top) return { at: null, end: j };
    const touched = side === "bull" ? x.l[j] <= top : x.h[j] >= bottom;
    if (!touched) continue;
    const ok = mode === "outside" ? (side === "bull" ? x.c[j] > top : x.c[j] < bottom) : side === "bull" ? x.c[j] >= bottom : x.c[j] <= top;
    if (ok) return { at: j, end: null };
  }
  return { at: null, end: null };
}

/** First bar after `from` closing through the zone's far side (its end as a support / resistance). */
function closedThrough(x: Ctx, side: Side, top: number, bottom: number, from: number): number | null {
  for (let j = from + 1; j < x.n; j++) if (side === "bull" ? x.c[j] < bottom : x.c[j] > top) return j;
  return null;
}

function zoneEvent(key: IctKey, side: Side, index: number, from: number, top: number, bottom: number, label: string, note: string, end: number | null, extra: Partial<IctEvent> = {}): IctEvent {
  return { key, side, index, from, shape: "zone", top, bottom, label, note, end_index: end, ...extra };
}

function levelEvent(key: IctKey, side: Side, index: number, from: number, price: number, label: string, note: string, end: number | null, extra: Partial<IctEvent> = {}): IctEvent {
  return { key, side, index, from, shape: "level", top: price, bottom: price, label, note, end_index: end, ...extra };
}

/** A tradeable zone: its event, and its first retest as a trade. */
function zoneWithTrade(x: Ctx, out: Out, key: IctKey, side: Side, index: number, from: number, top: number, bottom: number, label: string, note: string, mode: "outside" | "inside" = "outside", invalidation?: number): void {
  if (!(top > bottom) || index >= x.n) return;
  const r = retest(x, side, top, bottom, index, mode);
  out.events.push(zoneEvent(key, side, index, from, top, bottom, label, note, r.end ?? closedThrough(x, side, top, bottom, r.at ?? index)));
  if (r.at !== null) {
    const trade = tradeAt(x, key, side, r.at, invalidation ?? (side === "bull" ? bottom : top), `${ICT_LABELS[key]} retest: ${note}`);
    if (trade) out.trades.push(trade);
  }
}

interface Out {
  events: IctEvent[];
  trades: IctTrade[];
}

// ---------------------------------------------------------------- New York time

const nyFmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
const nyCache = new Map<number, { day: string; hour: number }>();

/** New York's calendar day and hour of an epoch second (DST included). */
export function nyTime(sec: number): { day: string; hour: number } {
  const bucket = Math.floor(sec / 900);
  const hit = nyCache.get(bucket);
  if (hit) return hit;
  const parts = Object.fromEntries(nyFmt.formatToParts(new Date(bucket * 900 * 1000)).map((p) => [p.type, p.value]));
  const v = { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) % 24 };
  if (nyCache.size > 20000) nyCache.clear();
  nyCache.set(bucket, v);
  return v;
}

const intraday = (tf: string, maxSec: number) => {
  const s = timeframeSeconds(tf);
  return s > 0 && s <= maxSec;
};

// ---------------------------------------------------------------- Structure

/** A candle with a body at least 1.5 ATR and 65% of its range: a forceful, one-sided move. */
function displacement(x: Ctx, out: Out): void {
  for (let i = 15; i < x.n; i++) {
    const range = x.h[i] - x.l[i];
    if (!(body(x, i) >= 1.5 * atrAt(x, i - 1) && body(x, i) >= 0.65 * range)) continue;
    x.disp.add(i);
    const side: Side = isBull(x, i) ? "bull" : "bear";
    out.events.push(zoneEvent("displacement", side, i, i, x.h[i], x.l[i], "Disp", `${side === "bull" ? "Up" : "Down"} candle with a body of ${(body(x, i) / atrAt(x, i - 1)).toFixed(1)} ATR`, null, { bars: 1 }));
  }
}

/** A CHoCH whose leg holds a displacement candle (in its last 5 bars). */
function mss(x: Ctx, out: Out): void {
  for (const b of x.breaks) {
    if (b.type !== "CHOCH") continue;
    const bull = b.direction === "BULLISH";
    let found = false;
    for (let k = Math.max(0, b.candle_index - 4); k <= b.candle_index && !found; k++) found = x.disp.has(k) && (bull ? isBull(x, k) : isBear(x, k));
    if (!found) continue;
    out.events.push(levelEvent("mss", bull ? "bull" : "bear", b.candle_index, b.swing_index ?? b.candle_index, b.level, "MSS",
      `Change of character with displacement through ${roundPx(b.level)}`, null, { bars: Math.max(1, b.candle_index - (b.swing_index ?? b.candle_index)) }));
  }
}

/**
 * A close beyond the open of the run of candles that delivered the last move: after two or more
 * down candles into a 20-bar low, a close above the first one's open (bullish), within 10 bars.
 */
function cisd(x: Ctx, out: Out): void {
  for (const side of ["bull", "bear"] as Side[]) {
    const against = side === "bull" ? isBear : isBull;
    let a = -1;
    let b = -1;
    let armed = false;
    for (let i = 1; i < x.n; i++) {
      if (against(x, i)) {
        if (b === i - 1 && a >= 0 && against(x, a)) b = i;
        else {
          a = i;
          b = i;
          armed = false;
        }
        if (b > a) {
          const lo = Math.max(0, b - 19);
          const extreme = side === "bull" ? Math.min(...x.l.slice(a, b + 1)) : Math.max(...x.h.slice(a, b + 1));
          const window = side === "bull" ? Math.min(...x.l.slice(lo, b + 1)) : Math.max(...x.h.slice(lo, b + 1));
          armed = extreme === window;
        }
        continue;
      }
      if (!armed || i - b > 10) continue;
      const through = side === "bull" ? x.c[i] > x.o[a] : x.c[i] < x.o[a];
      if (through) {
        out.events.push(levelEvent("cisd", side, i, a, x.o[a], "CISD", `Closed ${side === "bull" ? "above" : "below"} the open of the ${b - a + 1} candles that delivered the move`, null, { bars: i - a }));
        armed = false;
      }
    }
  }
}

/**
 * The first minor (2-bar) swing of a new leg after a structure break, taken out before the leg
 * goes on: early traders' stops collected (a possible inducement).
 */
function inducement(x: Ctx, out: Out): void {
  const minor = causalSwings(x.h, x.l, 2);
  for (const b of x.breaks) {
    const bull = b.direction === "BULLISH";
    const t = b.candle_index;
    const next = x.breaks.find((o) => o.candle_index > t && o.direction !== b.direction)?.candle_index ?? x.n;
    const sw = minor.find(([conf, kind, idx]) => conf > t && conf <= t + 30 && idx > t && kind === (bull ? -1 : 1));
    if (!sw) continue;
    const [conf, , idx, price] = sw;
    for (let k = conf + 1; k < Math.min(x.n, next, conf + 40); k++) {
      if (bull ? x.l[k] < price : x.h[k] > price) {
        out.events.push(levelEvent("inducement", bull ? "bull" : "bear", k, idx, price, "IDM",
          `Possible inducement: the first ${bull ? "pullback low" : "pullback high"} after the ${b.type === "CHOCH" ? "CHoCH" : "BOS"}, swept`, null, { bars: k - idx }));
        break;
      }
    }
  }
}

// ---------------------------------------------------------------- Zones

/** A fair value gap (at least 0.3 ATR tall) closed through within 30 bars: it now acts the other way. */
function ifvg(x: Ctx, out: Out): void {
  for (const f of x.fvgs) {
    if (f.top - f.bottom < 0.3 * atrAt(x, f.candle_index)) continue;
    const wasBull = f.type === "BULLISH";
    let k = -1;
    for (let j = f.confirmed_index + 1; j < Math.min(x.n, f.confirmed_index + 31); j++) {
      if (wasBull ? x.c[j] < f.bottom : x.c[j] > f.top) {
        k = j;
        break;
      }
    }
    if (k < 0) continue;
    const side: Side = wasBull ? "bear" : "bull";
    zoneWithTrade(x, out, "ifvg", side, k, f.candle_index, f.top, f.bottom, "IFVG", `${wasBull ? "Bullish" : "Bearish"} gap closed through, now ${side === "bull" ? "support" : "resistance"}`);
  }
}

/** A bullish and a bearish gap within 20 bars that overlap by 0.2 ATR or more: the overlap, traded the later one's way. */
function bpr(x: Ctx, out: Out): void {
  const used = new Set<FairValueGap>();
  for (const later of x.fvgs) {
    let best: FairValueGap | null = null;
    for (const early of x.fvgs) {
      if (early === later || early.type === later.type || used.has(early)) continue;
      if (early.candle_index >= later.candle_index || later.candle_index - early.candle_index > 20) continue;
      if (Math.min(early.top, later.top) - Math.max(early.bottom, later.bottom) >= 0.2 * atrAt(x, later.candle_index)) best = early;
    }
    if (!best) continue;
    used.add(best);
    const side: Side = later.type === "BULLISH" ? "bull" : "bear";
    zoneWithTrade(x, out, "bpr", side, later.confirmed_index, best.candle_index, Math.min(best.top, later.top), Math.max(best.bottom, later.bottom), "BPR",
      "Overlap of a bullish and a bearish fair value gap");
  }
}

/**
 * An order block closed through becomes a block of the other side: a breaker when its candle had
 * swept the swing before it (took liquidity, then failed), a mitigation block when it hadn't.
 */
function breakersAndMitigation(x: Ctx, out: Out): IctEvent[] {
  const breakers: IctEvent[] = [];
  for (const ob of x.obs) {
    if (ob.invalidated_index === null) continue;
    const wasBull = ob.type === "BULLISH";
    // the swing before the block's candle, known by then
    let prior: number | null = null;
    for (const [conf, kind, , price] of x.swings) {
      if (conf > ob.candle_index) break;
      if (kind === (wasBull ? -1 : 1)) prior = price;
    }
    const swept = prior !== null && (wasBull ? x.l[ob.candle_index] < prior : x.h[ob.candle_index] > prior);
    const key: IctKey = swept ? "breaker" : "mitigation";
    const side: Side = wasBull ? "bear" : "bull";
    const before = out.events.length;
    zoneWithTrade(x, out, key, side, ob.invalidated_index, ob.candle_index, ob.top, ob.bottom, swept ? "Breaker" : "Mitigation",
      swept ? `${wasBull ? "Bullish" : "Bearish"} order block that swept liquidity, then failed` : `${wasBull ? "Bullish" : "Bearish"} order block that failed without a sweep`);
    if (swept && out.events.length > before) breakers.push(out.events[out.events.length - 1]);
  }
  return breakers;
}

/** A swing high / low whose wick is at least twice its body and 0.5 ATR: the wick is the zone. */
function rejection(x: Ctx, out: Out): void {
  for (const [conf, kind, idx] of x.swings) {
    const a = atrAt(x, idx);
    const hi = Math.max(x.o[idx], x.c[idx]);
    const lo = Math.min(x.o[idx], x.c[idx]);
    const wick = kind === 1 ? x.h[idx] - hi : lo - x.l[idx];
    if (!(wick >= 2 * body(x, idx) && wick >= 0.5 * a)) continue;
    if (kind === 1) zoneWithTrade(x, out, "rejection", "bear", conf, idx, x.h[idx], hi, "Rejection", "Long upper wick at a swing high", "outside", x.h[idx]);
    else zoneWithTrade(x, out, "rejection", "bull", conf, idx, lo, x.l[idx], "Rejection", "Long lower wick at a swing low", "outside", x.l[idx]);
  }
}

/** The candle that traded into an order block right before a displacement away from it. */
function propulsion(x: Ctx, out: Out): void {
  for (const ob of x.obs) {
    const m = ob.mitigated_index;
    if (m === null) continue;
    const bull = ob.type === "BULLISH";
    let d = -1;
    for (let k = m + 1; k <= Math.min(x.n - 1, m + 3); k++) {
      if (x.disp.has(k) && (bull ? isBull(x, k) : isBear(x, k))) {
        d = k;
        break;
      }
    }
    if (d < 0) continue;
    if (ob.invalidated_index !== null && ob.invalidated_index <= d) continue; // broken by then
    let top = Math.max(x.o[m], x.c[m]);
    let bottom = Math.min(x.o[m], x.c[m]);
    if (top - bottom < 0.1 * atrAt(x, m)) {
      top = x.h[m];
      bottom = x.l[m];
    }
    zoneWithTrade(x, out, "propulsion", bull ? "bull" : "bear", d, m, top, bottom, "Propulsion", `Candle that retested a ${bull ? "bullish" : "bearish"} order block before a displacement`);
  }
}

/** A breaker block overlapping a fair value gap of its side: the overlap. */
function unicorn(x: Ctx, out: Out, breakers: IctEvent[]): void {
  for (const b of breakers) {
    const want = b.side === "bull" ? "BULLISH" : "BEARISH";
    const f = x.fvgs.find((g) => g.type === want && g.candle_index >= b.index - 5 && g.candle_index <= b.index + 3 && Math.min(g.top, b.top) > Math.max(g.bottom, b.bottom));
    if (!f) continue;
    const top = Math.min(f.top, b.top);
    const bottom = Math.max(f.bottom, b.bottom);
    zoneWithTrade(x, out, "unicorn", b.side, Math.max(b.index, f.confirmed_index), Math.min(b.from, f.candle_index), top, bottom, "Unicorn", "Breaker block overlapping a fair value gap");
  }
}

/** Two candles of one colour whose bodies don't overlap while their wicks do: the body gap. */
function volumeImbalance(x: Ctx, out: Out): void {
  for (let i = 1; i < x.n; i++) {
    const min = Math.max(0.05 * atrAt(x, i), Math.abs(x.c[i]) * 0.0002);
    const up = isBull(x, i - 1) && isBull(x, i) && x.o[i] - x.c[i - 1] >= min && x.l[i] <= x.h[i - 1];
    const down = isBear(x, i - 1) && isBear(x, i) && x.c[i - 1] - x.o[i] >= min && x.h[i] >= x.l[i - 1];
    if (!up && !down) continue;
    const side: Side = up ? "bull" : "bear";
    const top = up ? x.o[i] : x.c[i - 1];
    const bottom = up ? x.c[i - 1] : x.o[i];
    let end: number | null = null;
    for (let k = i + 1; k < x.n; k++) {
      if (up ? x.l[k] <= bottom : x.h[k] >= top) {
        end = k;
        break;
      }
    }
    out.events.push(zoneEvent("vi", side, i, i - 1, top, bottom, "VI", "Gap between two candle bodies (wicks overlap)", end));
  }
}

/** Three or more strong candles one way, together at least 3 ATR: a thinly traded area. */
function liquidityVoid(x: Ctx, out: Out): void {
  let a = -1;
  let dir = 0;
  const strong = (i: number) => body(x, i) >= 0.6 * (x.h[i] - x.l[i]) && body(x, i) > 0;
  for (let i = 0; i <= x.n; i++) {
    const d = i < x.n && strong(i) ? (isBull(x, i) ? 1 : -1) : 0;
    if (d !== 0 && d === dir) continue;
    if (dir !== 0 && a >= 0 && i < x.n) {
      const b = i - 1;
      const move = Math.abs(x.c[b] - x.o[a]);
      if (b - a + 1 >= 3 && move >= 3 * atrAt(x, a)) {
        const bull = dir > 0;
        const top = bull ? x.c[b] : x.o[a];
        const bottom = bull ? x.o[a] : x.c[b];
        let end: number | null = null;
        for (let k = i; k < x.n; k++) {
          if (bull ? x.l[k] <= bottom : x.h[k] >= top) {
            end = k;
            break;
          }
        }
        out.events.push(zoneEvent("void", bull ? "bull" : "bear", i, a, top, bottom, "Void", `${b - a + 1} strong ${bull ? "up" : "down"} candles, ${(move / atrAt(x, a)).toFixed(1)} ATR, little trading inside`, end));
      }
    }
    dir = d;
    a = d !== 0 ? i : -1;
  }
}

// ---------------------------------------------------------------- Liquidity

/** Two swing highs (lows) within 0.1 ATR, 5+ bars apart, with no trading beyond them in between. */
function equalHighsLows(x: Ctx, out: Out): void {
  const sw = causalSwings(x.h, x.l, 3);
  for (const kind of [1, -1] as const) {
    const list = sw.filter((s) => s[1] === kind);
    for (let j = 1; j < list.length; j++) {
      const [conf, , idx, p] = list[j];
      const tol = 0.1 * atrAt(x, conf);
      for (let k = j - 1; k >= 0; k--) {
        const [, , qIdx, q] = list[k];
        if (idx - qIdx > 60) break;
        if (idx - qIdx < 5 || Math.abs(p - q) > tol) continue;
        const level = kind === 1 ? Math.max(p, q) : Math.min(p, q);
        let clean = true;
        for (let m = qIdx + 1; m < idx && clean; m++) clean = kind === 1 ? x.h[m] <= level + tol : x.l[m] >= level - tol;
        if (!clean) continue;
        let end: number | null = null;
        for (let m = conf + 1; m < x.n; m++) {
          if (kind === 1 ? x.h[m] > level : x.l[m] < level) {
            end = m;
            break;
          }
        }
        const high = kind === 1;
        out.events.push(levelEvent(high ? "eqh" : "eql", high ? "bear" : "bull", conf, qIdx, level, high ? "EQH" : "EQL",
          `${high ? "Equal highs" : "Equal lows"}: resting ${high ? "buy-side" : "sell-side"} liquidity`, end));
        break;
      }
    }
  }
}

/**
 * The dealing range now: its edges (the latest 10-bar swing high and low: external liquidity) and
 * what rests inside it (unfilled gaps and unbroken 2-bar swings nearest the price: internal).
 */
function rangeLiquidity(x: Ctx, out: Out): void {
  const last = x.n - 1;
  let hi: [number, number] | null = null;
  let lo: [number, number] | null = null;
  for (const [, kind, idx, price] of causalSwings(x.h, x.l, 10)) {
    if (kind === 1) hi = [idx, price];
    else lo = [idx, price];
  }
  if (!hi || !lo || hi[1] <= lo[1]) return;
  const price = x.c[last];
  out.events.push(levelEvent("erl", "bear", last, hi[0], hi[1], "ERL", "External range liquidity: the dealing range's high", null));
  out.events.push(levelEvent("erl", "bull", last, lo[0], lo[1], "ERL", "External range liquidity: the dealing range's low", null));
  const inside = (p: number) => p < hi![1] && p > lo![1];
  const start = Math.min(hi[0], lo[0]);
  const gaps = x.fvgs.filter((f) => f.candle_index >= start && !f.is_filled && inside(f.top) && inside(f.bottom));
  const minor = causalSwings(x.h, x.l, 2).filter(([, , idx, p]) => {
    if (idx < start || !inside(p)) return false;
    for (let k = idx + 1; k <= last; k++) if (p > price ? x.h[k] > p : x.l[k] < p) return false;
    return true;
  });
  const near = <T>(items: T[], at: (v: T) => number) => {
    const above = items.filter((v) => at(v) > price).sort((a, b) => at(a) - at(b)).slice(0, 2);
    const below = items.filter((v) => at(v) <= price).sort((a, b) => at(b) - at(a)).slice(0, 2);
    return [...above, ...below];
  };
  for (const f of near(gaps, (g) => (g.top + g.bottom) / 2)) {
    out.events.push(zoneEvent("irl", (f.top + f.bottom) / 2 > price ? "bear" : "bull", last, f.candle_index, f.top, f.bottom, "IRL", "Internal range liquidity: an unfilled gap inside the range", null));
  }
  for (const [, , idx, p] of near(minor, (s) => s[3])) {
    out.events.push(levelEvent("irl", p > price ? "bear" : "bull", last, idx, p, "IRL", "Internal range liquidity: an untaken pullback swing inside the range", null));
  }
}

// ---------------------------------------------------------------- Setups and models

/**
 * After a structure break, the 62–79% retracement of the leg that broke it (from its origin to the
 * next swing): bought (sold) when price trades into it and closes inside, stop beyond the origin,
 * target the leg's end.
 */
function ote(x: Ctx, out: Out): void {
  for (const b of x.breaks) {
    if (b.swing_index === null) continue;
    const bull = b.direction === "BULLISH";
    const t = b.candle_index;
    let origin = b.swing_index;
    for (let k = b.swing_index; k <= t; k++) if (bull ? x.l[k] < x.l[origin] : x.h[k] > x.h[origin]) origin = k;
    const end = x.swings.find(([conf, kind, idx, p]) => idx >= t && conf > t && kind === (bull ? 1 : -1) && (bull ? p > b.level : p < b.level));
    if (!end) continue;
    const [conf, , endIdx, extreme] = end;
    const base = bull ? x.l[origin] : x.h[origin];
    const range = Math.abs(extreme - base);
    if (!(range > 0)) continue;
    const at62 = bull ? extreme - 0.62 * range : extreme + 0.62 * range;
    const at79 = bull ? extreme - 0.79 * range : extreme + 0.79 * range;
    const top = Math.max(at62, at79);
    const bottom = Math.min(at62, at79);
    let endBar: number | null = null;
    let trade: IctTrade | null = null;
    for (let j = conf + 1; j < Math.min(x.n, conf + 1 + RETEST_BARS); j++) {
      if (bull ? x.h[j] > extreme : x.l[j] < extreme) {
        endBar = j; // a new extreme before the pullback: the leg goes on
        break;
      }
      const touched = bull ? x.l[j] <= top : x.h[j] >= bottom;
      if (!touched) continue;
      if (bull ? x.c[j] < base : x.c[j] > base) {
        endBar = j;
        break;
      }
      if (bull ? x.c[j] >= bottom && x.c[j] <= top : x.c[j] <= top && x.c[j] >= bottom) {
        trade = tradeAt(x, "ote", bull ? "bull" : "bear", j, base, `Optimal trade entry: 62–79% pullback of the leg after the ${b.type === "CHOCH" ? "CHoCH" : "BOS"}`, extreme, 4);
        endBar = j;
        break;
      }
    }
    out.events.push(zoneEvent("ote", bull ? "bull" : "bear", conf, endIdx, top, bottom, "OTE", `62–79% retracement of the leg from ${roundPx(base)} to ${roundPx(extreme)}`, endBar));
    if (trade) out.trades.push(trade);
  }
}

/** Bars of each New York day, in order. */
function nyDays(x: Ctx): { day: string; bars: number[] }[] {
  const days: { day: string; bars: number[] }[] = [];
  for (let i = 0; i < x.n; i++) {
    const d = nyTime(x.t[i]).day;
    if (!days.length || days[days.length - 1].day !== d) days.push({ day: d, bars: [] });
    days[days.length - 1].bars.push(i);
  }
  return days;
}

/**
 * A killzone (London 02–05, New York 07–10 New York time) trades through the Asian range's high
 * (low), then closes back inside it and beyond the killzone's open: faded, stop beyond the sweep.
 */
function judas(x: Ctx, out: Out): void {
  if (!intraday(x.tf, 1800)) return;
  let asia: { hi: number; lo: number; from: number } | null = null;
  let building: { hi: number; lo: number; from: number } | null = null;
  const windows: [number, number][] = [[2, 5], [7, 10]];
  let active: { w: number; open: number; sweptHi: number | null; sweptLo: number | null; done: Set<Side> } | null = null;
  for (let i = 0; i < x.n; i++) {
    const { hour } = nyTime(x.t[i]);
    if (hour >= 20) {
      if (!building) building = { hi: x.h[i], lo: x.l[i], from: i };
      else {
        building.hi = Math.max(building.hi, x.h[i]);
        building.lo = Math.min(building.lo, x.l[i]);
      }
      continue;
    }
    if (building) {
      asia = building;
      building = null;
    }
    const w = windows.findIndex(([a, b]) => hour >= a && hour < b);
    if (w < 0 || !asia) {
      active = null;
      continue;
    }
    if (!active || active.w !== w) active = { w, open: x.o[i], sweptHi: null, sweptLo: null, done: new Set() };
    if (x.h[i] > asia.hi) active.sweptHi = Math.max(active.sweptHi ?? -Infinity, x.h[i]);
    if (x.l[i] < asia.lo) active.sweptLo = Math.min(active.sweptLo ?? Infinity, x.l[i]);
    const name = w === 0 ? "London" : "New York";
    if (active.sweptHi !== null && !active.done.has("bear") && x.c[i] < asia.hi && x.c[i] < active.open) {
      active.done.add("bear");
      out.events.push(levelEvent("judas", "bear", i, asia.from, asia.hi, "Judas", `${name} open ran the Asian high, then closed back below it`, null, { bars: i - asia.from }));
      const tr = tradeAt(x, "judas", "bear", i, active.sweptHi, `Judas swing: ${name} open swept the Asian high and reversed`);
      if (tr) out.trades.push(tr);
    }
    if (active.sweptLo !== null && !active.done.has("bull") && x.c[i] > asia.lo && x.c[i] > active.open) {
      active.done.add("bull");
      out.events.push(levelEvent("judas", "bull", i, asia.from, asia.lo, "Judas", `${name} open ran the Asian low, then closed back above it`, null, { bars: i - asia.from }));
      const tr = tradeAt(x, "judas", "bull", i, active.sweptLo, `Judas swing: ${name} open swept the Asian low and reversed`);
      if (tr) out.trades.push(tr);
    }
  }
}

/**
 * The first trade beyond a 20-bar high (low) set at least 4 bars earlier that closes back inside:
 * the breakout traders' stops are the fuel for a fade.
 */
function turtleSoup(x: Ctx, out: Out): void {
  const extreme = (i: number, high: boolean): [number, number] => {
    let idx = i - 20;
    for (let k = i - 20; k < i; k++) if (high ? x.h[k] > x.h[idx] : x.l[k] < x.l[idx]) idx = k;
    return [idx, high ? x.h[idx] : x.l[idx]];
  };
  for (let i = 21; i < x.n; i++) {
    for (const high of [true, false]) {
      const [idx, level] = extreme(i, high);
      if (i - idx < 4) continue;
      const pierced = high ? x.h[i] > level && x.c[i] < level : x.l[i] < level && x.c[i] > level;
      if (!pierced) continue;
      const [, before] = extreme(i - 1, high);
      if (high ? x.h[i - 1] > before : x.l[i - 1] < before) continue; // not the first break
      const side: Side = high ? "bear" : "bull";
      out.events.push(levelEvent("turtle", side, i, idx, level, "Turtle soup", `Traded beyond the 20-bar ${high ? "high" : "low"} and closed back inside`, null, { bars: i - idx }));
      const tr = tradeAt(x, "turtle", side, i, high ? x.h[i] : x.l[i], `Turtle soup: failed break of the 20-bar ${high ? "high" : "low"}`);
      if (tr) out.trades.push(tr);
    }
  }
}

/**
 * In the Silver Bullet hours (03–04, 10–11, 14–15 New York time), the first fair value gap of the
 * hour in the direction of the latest structure break, entered on its retest.
 */
function silverBullet(x: Ctx, out: Out): void {
  if (!intraday(x.tf, 900)) return;
  const hours = new Set([3, 10, 14]);
  const taken = new Set<string>();
  for (const f of x.fvgs) {
    const c = f.confirmed_index;
    if (c >= x.n) continue;
    const { day, hour } = nyTime(x.t[c]);
    if (!hours.has(hour)) continue;
    const brk = [...x.breaks].reverse().find((b) => b.candle_index <= c);
    if (!brk || brk.direction !== f.type) continue;
    const key = `${day}|${hour}`;
    if (taken.has(key)) continue;
    taken.add(key);
    const bull = f.type === "BULLISH";
    const anchor = f.candle_index - 1;
    const stopAt = bull ? Math.min(x.l[anchor], x.l[f.candle_index]) : Math.max(x.h[anchor], x.h[f.candle_index]);
    zoneWithTrade(x, out, "silver_bullet", bull ? "bull" : "bear", c, f.candle_index, f.top, f.bottom, "SB", `Silver Bullet: first ${bull ? "bullish" : "bearish"} gap of the ${hour}:00 hour, with the structure`, "inside", stopAt);
  }
}

/**
 * Each finished New York day whose open was faked one way (at least 20% of the day's range, in its
 * first half) before it closed in the top (bottom) 30% the other way: accumulation,
 * manipulation, distribution.
 */
function powerOfThree(x: Ctx, out: Out): void {
  if (!intraday(x.tf, 3600)) return;
  const days = nyDays(x);
  for (let d = 0; d < days.length - 1; d++) {
    const bars = days[d].bars;
    if (bars.length < 6) continue;
    const first = bars[0];
    const lastBar = bars[bars.length - 1];
    let hiI = first;
    let loI = first;
    for (const i of bars) {
      if (x.h[i] > x.h[hiI]) hiI = i;
      if (x.l[i] < x.l[loI]) loI = i;
    }
    const open = x.o[first];
    const close = x.c[lastBar];
    const range = x.h[hiI] - x.l[loI];
    if (!(range > 0)) continue;
    const half = first + (lastBar - first) / 2;
    const bull = loI < hiI && loI <= half && open - x.l[loI] >= 0.2 * range && close > open && close - x.l[loI] >= 0.7 * range;
    const bear = hiI < loI && hiI <= half && x.h[hiI] - open >= 0.2 * range && close < open && x.h[hiI] - close >= 0.7 * range;
    if (!bull && !bear) continue;
    const quality = Math.round(Math.min(100, (100 * (bull ? open - x.l[loI] : x.h[hiI] - open)) / range + 50 * (Math.abs(close - open) / range)));
    // known once the next day's first bar has closed (the day is finished)
    out.events.push(zoneEvent("po3", bull ? "bull" : "bear", days[d + 1].bars[0], first, x.h[hiI], x.l[loI], bull ? "PO3 ↑" : "PO3 ↓",
      `Possible Power of Three: opened ${roundPx(open)}, faked ${bull ? "down" : "up"} to ${roundPx(bull ? x.l[loI] : x.h[hiI])}, closed ${roundPx(close)}`, null,
      { bars: bars.length, quality }));
  }
}

/**
 * A possible Market Maker buy model: two or more bearish breaks (the sell program), a sell-side
 * sweep in the last 30 bars, then a bullish CHoCH (the smart money reversal). The level is where
 * the sell program began: the model's target. The sell model is the mirror.
 */
function marketMakerModels(x: Ctx, out: Out, sweeps: { candle_index: number; type: string }[]): void {
  for (let k = 0; k < x.breaks.length; k++) {
    const b = x.breaks[k];
    if (b.type !== "CHOCH") continue;
    const bull = b.direction === "BULLISH";
    const t = b.candle_index;
    const program: StructureBreak[] = [];
    for (let j = k - 1; j >= 0; j--) {
      const p = x.breaks[j];
      if (t - p.candle_index > 120) break;
      if (p.direction === b.direction) break;
      program.unshift(p);
    }
    if (program.length < 2) continue;
    const swept = sweeps.some((s) => s.type === (bull ? "SSL_SWEEP" : "BSL_SWEEP") && s.candle_index <= t && t - s.candle_index <= 30);
    if (!swept) continue;
    const startAt = program[0].candle_index;
    let origin = Math.max(0, startAt - 30);
    for (let m = origin; m <= startAt; m++) if (bull ? x.h[m] > x.h[origin] : x.l[m] < x.l[origin]) origin = m;
    const level = bull ? x.h[origin] : x.l[origin];
    const quality = Math.min(100, 40 + 15 * program.length);
    out.events.push(levelEvent("mmm", bull ? "bull" : "bear", t, origin, level, bull ? "MMBM" : "MMSM",
      `Possible Market Maker ${bull ? "buy" : "sell"} model: ${program.length} ${bull ? "bearish" : "bullish"} breaks, a ${bull ? "sell" : "buy"}-side sweep, then a CHoCH. Target: where the ${bull ? "sell" : "buy"} program began`, null,
      { bars: t - origin, quality }));
  }
}

// ---------------------------------------------------------------- Engine

/** Every ICT detection and trade on `bars` (closed bars only), causal. */
export function detectIct(bars: Bar[], timeframe: string): Out {
  const out: Out = { events: [], trades: [] };
  const n = bars.length;
  if (n < SWING * 2 + 5) return out;
  const h = bars.map((b) => b.high);
  const l = bars.map((b) => b.low);
  const c = bars.map((b) => b.close);
  const [bos, choch] = detectStructureBreaks(bars, SWING);
  const x: Ctx = {
    bars, n, o: bars.map((b) => b.open), h, l, c, t: bars.map((b) => b.time), atr: atrSeries(h, l, c, 14), tf: timeframe,
    swings: causalSwings(h, l, SWING), obs: detectOrderBlocks(bars, null, SWING), fvgs: detectFairValueGaps(bars),
    breaks: [...bos, ...choch].sort((a, b) => a.candle_index - b.candle_index), disp: new Set(),
  };
  displacement(x, out); // first: MSS and propulsion read its candles
  mss(x, out);
  cisd(x, out);
  inducement(x, out);
  ifvg(x, out);
  bpr(x, out);
  const breakers = breakersAndMitigation(x, out);
  rejection(x, out);
  propulsion(x, out);
  unicorn(x, out, breakers);
  volumeImbalance(x, out);
  liquidityVoid(x, out);
  equalHighsLows(x, out);
  rangeLiquidity(x, out);
  ote(x, out);
  judas(x, out);
  turtleSoup(x, out);
  silverBullet(x, out);
  powerOfThree(x, out);
  marketMakerModels(x, out, detectLiquiditySweeps(bars, SWING - 1));
  out.events.sort((a, b) => a.index - b.index || ICT_KEYS.indexOf(a.key) - ICT_KEYS.indexOf(b.key));
  out.trades.sort((a, b) => a.signal_index - b.signal_index);
  return out;
}

// ---------------------------------------------------------------- Payload

export const ICT_DISPLAY_BARS = 150;
/** Older zones and lines still in play shown per key and side (nearest the price). */
const LIVE_PER_SIDE = 3;
/** Recent detections shown per key. */
const RECENT_PER_KEY = 8;
const MAX_HOLD = 100;
const STATUS: Record<string, string> = { TP1: "TARGET_HIT", STOP: "STOPPED", TIMEOUT: "EXPIRED" };
/** ICT trades listed in Live signals: the latest few, from the last 50 bars. */
const SIGNAL_BARS = 50;
const MAX_SIGNALS = 6;

/** Each trading key's win rate (target before stop) from replaying all its trades on `bars`. */
export function ictWinRates(bars: Bar[], trades: IctTrade[], basis: string): Record<string, WinRate> {
  const tally = new Map<IctKey, [number, number]>();
  const sims = simulateSignals(bars, trades.map((tr) => ({ signal_index: tr.signal_index, direction: tr.side === "bull" ? "LONG" : "SHORT", entry: tr.entry, stop: tr.stop, tp1: tr.target })), MAX_HOLD, 0, false);
  sims.forEach((s, i) => {
    const key = trades[i].key;
    const t = tally.get(key) || [0, 0];
    if (s.outcome === "TP1") t[0] += 1;
    else if (s.outcome === "STOP") t[1] += 1;
    tally.set(key, t);
  });
  const out: Record<string, WinRate> = {};
  for (const key of ICT_KEYS) {
    if (!ICT_TRADES.has(key)) continue;
    const [w, l] = tally.get(key) || [0, 0];
    out[`ICT:${key}`] = { ...rateEntry(`ICT:${key}`, w, l, basis), label: `${ICT_LABELS[key]}, ${basis}` };
  }
  return out;
}

/**
 * The SMC drawer's ICT section and the ICT signals for Live signals, from closed bars only:
 * - events: what to draw (recent detections, plus older zones and lines still in play);
 * - counts: detections of each key on the chart's window;
 * - signals: the latest trades, in the SMC signals' shape (source "SMC", `ict_key`);
 * - win_rates: by `ICT:<key>`, backtested on `bars`.
 */
export function buildIctPayload(bars: Bar[], timeframe: string, canonicalId: string, opts: { lastBarClosed?: boolean; displayBars?: number } = {}): Record<string, any> {
  const closed = opts.lastBarClosed === false ? bars.slice(0, -1) : bars;
  const displayBars = opts.displayBars ?? ICT_DISPLAY_BARS;
  const basis = `backtest of the last ${closed.length} ${timeframe} bars`;
  const { events, trades } = detectIct(closed, timeframe);
  const n = closed.length;
  const last = n - 1;
  const windowStart = Math.max(0, n - displayBars);
  const price = n ? closed[last].close : 0;
  const t = (i: number) => closed[Math.min(Math.max(i, 0), last)].time;
  const step = timeframeSeconds(timeframe) || (n > 1 ? closed[last].time - closed[last - 1].time : 60);

  const shown: IctEvent[] = [];
  const counts: Record<string, number> = {};
  for (const key of ICT_KEYS) {
    const mine = events.filter((e) => e.key === key);
    counts[key] = mine.filter((e) => e.index >= windowStart).length;
    const recent = mine.filter((e) => e.index >= windowStart).slice(-RECENT_PER_KEY);
    const older = mine.filter((e) => e.index < windowStart && e.end_index === null && e.bars === undefined);
    const live: IctEvent[] = [];
    for (const side of ["bull", "bear"] as Side[]) {
      live.push(...older.filter((e) => e.side === side).sort((a, b) => Math.abs((a.top + a.bottom) / 2 - price) - Math.abs((b.top + b.bottom) / 2 - price)).slice(0, LIVE_PER_SIDE));
    }
    shown.push(...live, ...recent);
  }
  const draw = shown.map((e) => ({
    key: e.key, side: e.side, shape: e.shape, top: roundPx(e.top), bottom: roundPx(e.bottom), label: e.label, note: e.note,
    from_time: t(e.from), to_time: e.bars !== undefined ? t(e.from) + Math.max(1, e.bars) * step : e.end_index !== null ? t(e.end_index) : null,
    time: t(e.index), live: e.end_index === null, quality: e.quality ?? null,
  }));

  const winRates = ictWinRates(closed, trades, basis);
  const sims = simulateSignals(closed, trades.map((tr) => ({ signal_index: tr.signal_index, direction: tr.side === "bull" ? "LONG" : "SHORT", entry: tr.entry, stop: tr.stop, tp1: tr.target })), MAX_HOLD, 0, false);
  const signals: Record<string, any>[] = [];
  for (let k = trades.length - 1; k >= 0 && signals.length < MAX_SIGNALS; k--) {
    const tr = trades[k];
    if (tr.signal_index < last - SIGNAL_BARS) break;
    const sim = sims[k];
    const barsAgo = last - tr.signal_index;
    const long = tr.side === "bull";
    const risk = Math.abs(tr.entry - tr.stop);
    const rr = risk > 0 ? Math.abs(tr.target - tr.entry) / risk : 0;
    const status = STATUS[String(sim?.outcome)] || (barsAgo <= 15 ? "ACTIVE" : "DETECTED");
    signals.push({
      id: `ict_${tr.key}_${t(tr.signal_index)}_${long ? "LONG" : "SHORT"}`, symbol: canonicalId, action: long ? "BUY" : "SELL", direction: long ? "LONG" : "SHORT",
      setup: tr.key.toUpperCase(), setup_label: ICT_LABELS[tr.key], ict_key: tr.key, source: "SMC",
      entry_price: roundPx(tr.entry), signal_price: roundPx(tr.entry), price: roundPx(tr.entry), stop_loss: roundPx(tr.stop), tp1: roundPx(tr.target), tp2: null,
      risk_reward: `1:${rr.toFixed(1)}`, reward_risk: Math.round(rr * 100) / 100, primary_reason: tr.reason, reasoning: [tr.reason],
      time: String(t(tr.signal_index)), signal_time: t(tr.signal_index), bars_ago: barsAgo, status, timeframe,
      win_rate: winRates[`ICT:${tr.key}`] ?? null,
    });
  }
  return { events: draw, counts, signals, win_rates: winRates, basis, bars: n };
}
