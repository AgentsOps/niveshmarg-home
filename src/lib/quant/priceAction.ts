/**
 * Price action setups and gaps (Phase C3 of docs/plans/gochart-trader-tools.md): the catalogue's
 * "Gap patterns" and "Additional price-action setups" that no engine detected, for the Price
 * action & gaps drawer.
 *
 * The detectors run on patternScan.ts's causal engine: each is written for its bearish form and
 * the bullish one is the same rule on the mirrored chart. Every detection is known at the close
 * of its bar and never changes after. The hits become studyEvents.ts events (what the drawer
 * draws) and, for the setups that trade, trades: entry at the signal bar's close, stop beyond the
 * setup's invalidation (0.1 ATR buffer, at least 0.3 ATR of risk, at most 3 ATR), target the
 * setup's own when it is at least 1R away, else 2R.
 *
 * Gaps (a bar's range clear of the bar before's) need a market that gaps: metals over the
 * weekend and the daily break. Binance spot opens each candle at the last close, so crypto has
 * none. Opening range and initial balance use the UTC day (crypto has no session open) and need
 * intraday bars. Bull and bear traps are edge's failed-breakout detector, which the port had left
 * out: a breakout of a recent swing (or a triangle, rectangle, wedge or double) that closes back
 * inside within 1–3 bars on 1.2 times the 20-bar average volume.
 */
import { detectChartPatternEvents, type PatternEvent } from "./chartPatterns";
import { atr as atrSeries, relativeVolume, type Bar } from "./core";
import {
  atrAt, fireNow, lineBreak, tail, runDetectors,
  type Ctx, type Detector, type Hit, type Pending, type Pivot,
} from "./patternScan";
import { roundPx } from "./smc";
import { buildStudyPayload, latestStudySignals, studyWinRates, type StudyConfig, type StudyEvent, type StudyTrade } from "./studyEvents";
import type { WinRate } from "./winRates";

export const PA_KEYS = [
  "gap", "common_gap", "breakaway_gap", "runaway_gap", "exhaustion_gap", "gap_fill", "gap_and_go", "gap_fade",
  "orb", "ib", "darvas", "compression", "inside_inside", "outside_inside", "vcp",
  "bull_trap", "bear_trap", "break_retest", "sr_flip", "trendline_break",
  "ross_hook", "first_pullback", "second_entry", "three_pushes", "wolfe",
  "nr4", "nr7", "inside_bar", "outside_bar", "hhhl",
] as const;
export type PaKey = (typeof PA_KEYS)[number];

/** The keys that give a trade; the rest are drawn as context. */
export const PA_TRADES: ReadonlySet<PaKey> = new Set<PaKey>([
  "gap_and_go", "gap_fade", "orb", "ib", "darvas", "compression", "inside_inside", "outside_inside", "vcp", "bull_trap", "bear_trap",
  "break_retest", "sr_flip", "trendline_break", "ross_hook", "first_pullback", "second_entry", "three_pushes", "wolfe",
]);

export const PA_LABELS: Record<PaKey, string> = {
  gap: "Gap", common_gap: "Common gap", breakaway_gap: "Breakaway gap", runaway_gap: "Runaway gap", exhaustion_gap: "Exhaustion gap",
  gap_fill: "Gap fill", gap_and_go: "Gap and go", gap_fade: "Gap fade",
  orb: "Opening range breakout", ib: "Initial balance breakout", darvas: "Darvas box", compression: "Compression breakout",
  inside_inside: "Inside-inside breakout", outside_inside: "Outside-inside breakout", vcp: "Volatility contraction (VCP)",
  bull_trap: "Bull trap", bear_trap: "Bear trap", break_retest: "Break and retest", sr_flip: "Support / resistance flip",
  trendline_break: "Trendline break", ross_hook: "Ross hook", first_pullback: "First pullback", second_entry: "Second entry",
  three_pushes: "Three pushes", wolfe: "Wolfe wave", nr4: "NR4", nr7: "NR7", inside_bar: "Inside bar", outside_bar: "Outside bar",
  hhhl: "Swing structure",
};

/** Context marks without a direction (no ↑ / ↓) */
export const PA_NEUTRAL: ReadonlySet<PaKey> = new Set<PaKey>(["nr4", "nr7", "inside_bar", "outside_bar"]);
/** Drawn with the swings they are made of */
const PATH_KEYS: ReadonlySet<PaKey> = new Set<PaKey>(["three_pushes", "wolfe", "vcp", "trendline_break"]);
/** Gap zones are drawn until filled */
const GAP_FILL_BARS = 200;

const range = (x: Ctx, i: number) => x.high[i] - x.low[i];
/** Within the bar before and narrower than it (a bar the same as the one before is not inside). */
const isInside = (x: Ctx, i: number) => x.high[i] <= x.high[i - 1] && x.low[i] >= x.low[i - 1] && (x.high[i] < x.high[i - 1] || x.low[i] > x.low[i - 1]);
const isOutside = (x: Ctx, i: number) => x.high[i] > x.high[i - 1] && x.low[i] < x.low[i - 1];
const hiOf = (x: Ctx, a: number, b: number) => { let v = -Infinity; for (let i = Math.max(0, a); i <= b; i++) v = Math.max(v, x.high[i]); return v; };
const loOf = (x: Ctx, a: number, b: number) => { let v = Infinity; for (let i = Math.max(0, a); i <= b; i++) v = Math.min(v, x.low[i]); return v; };
const mark = (t: number, pattern: string, shape: string, fire: Omit<Parameters<typeof fireNow>[2], "stop" | "target"> & { stop?: number; target?: number }, anchors: [number, number][] = []): Pending =>
  fireNow(t, { id: `${t}|${shape}`, pattern, shape, quality: 50, anchors, lines: [] }, { stop: fire.level, target: NaN, ...fire });

// ---------------------------------------------------------------- gaps

/**
 * A gap down: the bar's high below the bar before's low. Classified when it opens: breakaway
 * when it leaves a 20-bar range no wider than 4 ATR below its low; runaway when the 20 bars
 * before already fell 3 ATR; common otherwise. Gap and go: a close below the gap bar's low within
 * 3 bars, the gap still open (stop at the highest high since).
 */
const gapsDown: Detector = {
  key: "gap",
  onBar: (t, _zz, x) => {
    if (t < 21 || !(x.high[t] < x.low[t - 1])) return null;
    const a = atrAt(x, t - 1);
    const top = x.low[t - 1];
    const bottom = x.high[t];
    const out: Pending[] = [mark(t, "gap", "GAP", { level: bottom, zone: [top, bottom, t - 1] })];
    const hiW = hiOf(x, t - 20, t - 1);
    const loW = loOf(x, t - 20, t - 1);
    const breakaway = bottom < loW && hiW - loW <= 4 * a;
    const runaway = !breakaway && x.close[t - 20] - x.close[t - 1] >= 3 * a;
    const kind = breakaway ? "breakaway_gap" : runaway ? "runaway_gap" : "common_gap";
    out.push(mark(t, kind, kind.toUpperCase(), { level: top }, [[t - 1, top]]));
    out.push({
      id: `${t}`, pattern: "gap_and_go", shape: "GO", quality: 50, expires: t + 3, anchors: [[t, x.low[t]]], lines: [],
      check: (u) => {
        if (u <= t) return null;
        if (hiOf(x, t, u) >= top) return "drop"; // filled
        if (x.close[u] < x.low[t]) return { level: x.low[t], stop: hiOf(x, t, u), target: NaN, breakout: [t, x.low[t], u, x.low[t]] };
        return null;
      },
    });
    return out;
  },
};

/**
 * A gap up seen as a short (its bearish uses): gap fill when price trades back to the bar
 * before's high (within 200 bars); exhaustion when that fill comes within 5 bars of a gap that
 * followed a rise of 6 ATR in 30 bars; gap fade when a bar within 3 bars closes below the gap
 * bar's low (stop at the highest high since, target the fill).
 */
const gapsUpFailing: Detector = {
  key: "gap_fade",
  onBar: (t, _zz, x) => {
    if (t < 31 || !(x.low[t] > x.high[t - 1])) return null;
    const a = atrAt(x, t - 1);
    const fillAt = x.high[t - 1];
    const rally = x.close[t - 1] - loOf(x, t - 30, t - 1) >= 6 * a;
    const filled = (pattern: string, shape: string, within: number): Pending => ({
      id: `${t}`, pattern, shape, quality: 50, expires: t + within, anchors: [[t - 1, fillAt]], lines: [],
      check: (u) => (u > t && x.low[u] <= fillAt ? { level: fillAt, stop: fillAt, target: NaN, zone: [x.low[t], fillAt, t - 1] } : null),
    });
    const out: Pending[] = [filled("gap_fill", "FILL", GAP_FILL_BARS)];
    if (rally) out.push(filled("exhaustion_gap", "EXHAUSTION", 5));
    out.push({
      id: `${t}`, pattern: "gap_fade", shape: "FADE", quality: 50, expires: t + 3, anchors: [[t, x.low[t]]], lines: [],
      check: (u) => (u > t && x.close[u] < x.low[t] ? { level: x.low[t], stop: hiOf(x, t, u), target: fillAt, breakout: [t, x.low[t], u, x.low[t]] } : null),
    });
    return out;
  },
};

// ---------------------------------------------------------------- ranges and boxes

/** The bar's range against the 3 (NR4) or 6 (NR7) before: strictly the narrowest. Inside and outside bars. */
const barShapes: Detector = {
  key: "nr7",
  sides: ["bear"],
  onBar: (t, _zz, x) => {
    if (t < 7) return null;
    const out: Pending[] = [];
    const r = range(x, t);
    const narrowest = (k: number) => { for (let i = t - k; i < t; i++) if (range(x, i) <= r) return false; return true; };
    const box = { level: x.low[t], zone: [x.high[t], x.low[t], t] as [number, number, number] };
    if (narrowest(6)) out.push(mark(t, "nr7", "NR7", box));
    else if (narrowest(3)) out.push(mark(t, "nr4", "NR4", box));
    if (isInside(x, t)) out.push(mark(t, "inside_bar", "INSIDE", { level: x.low[t - 1], zone: [x.high[t - 1], x.low[t - 1], t - 1] }));
    if (isOutside(x, t)) out.push(mark(t, "outside_bar", "OUTSIDE", box));
    return out;
  },
};

/**
 * Inside-inside (two inside bars in a row) and outside-inside (an inside bar after an outside
 * bar): sells the first close below the last inside bar's low within 5 bars, stop at its high.
 * A close above its high first cancels the short (the long is the mirrored rule).
 */
const insideBreaks: Detector = {
  key: "inside_inside",
  onBar: (t, _zz, x) => {
    if (t < 3) return null;
    if (!isInside(x, t)) return null;
    const pattern = isInside(x, t - 1) ? "inside_inside" : isOutside(x, t - 1) ? "outside_inside" : null;
    if (!pattern) return null;
    const [hi, lo] = [x.high[t], x.low[t]];
    return {
      id: `${t}`, pattern, shape: pattern.toUpperCase(), quality: 50, expires: t + 5, anchors: [[t, lo]], lines: [],
      check: (u) => {
        if (u <= t) return null;
        if (x.close[u] > hi) return "drop";
        return x.close[u] < lo ? { level: lo, stop: hi, target: NaN, zone: [x.high[t - 2], x.low[t - 2], t - 2], breakout: [t, lo, u, lo] } : null;
      },
    };
  },
};

/**
 * Darvas box (inverted for the short): a new 50-bar low that holds for 3 bars is the floor; the
 * highest high after it is the ceiling once 3 bars stay below it. Sells the first close below
 * the floor after that (box at most 4 ATR tall, within 40 bars); stop at the ceiling, target the
 * box's height below.
 */
const darvas: Detector = {
  key: "darvas",
  onBar: (t, _zz, x) => {
    const m = t - 3;
    if (m < 51) return null;
    const floor = x.low[m];
    if (!(floor < loOf(x, m - 50, m - 1)) || loOf(x, m + 1, t) < floor) return null;
    let ceil = -Infinity;
    let ceilAt = -1;
    let fixed = false;
    return {
      id: `${m}`, pattern: "darvas", shape: "BOX", quality: 50, expires: m + 40, anchors: [[m, floor]], lines: [],
      check: (u) => {
        if (u <= t) {
          ceil = hiOf(x, m + 1, u);
          ceilAt = u;
          return null;
        }
        if (!fixed) {
          if (x.high[u] > ceil) [ceil, ceilAt] = [x.high[u], u];
          else if (u - ceilAt >= 3) fixed = true;
          if (x.close[u] < floor) return "drop"; // broke before the box was set
          return null;
        }
        if (x.high[u] > ceil) return "drop";
        if (ceil - floor > 4 * atrAt(x, m)) return "drop";
        return x.close[u] < floor ? { level: floor, stop: ceil, target: floor - (ceil - floor), zone: [ceil, floor, m] } : null;
      },
    };
  },
};

/**
 * Compression breakout: 12 bars whose whole range is at most 1.5 ATR (the ATR before them). Sells
 * the first close below the box within 30 bars while the box holds; stop at its top, target 2R.
 */
const compression: Detector = {
  key: "compression",
  onBar: (t, _zz, x) => {
    if (t < 26) return null;
    const tight = (end: number) => hiOf(x, end - 11, end) - loOf(x, end - 11, end) <= 1.5 * atrAt(x, end - 12);
    if (!tight(t) || tight(t - 1)) return null; // the first bar the box is tight
    const top = hiOf(x, t - 11, t);
    const bottom = loOf(x, t - 11, t);
    return {
      id: `${t}`, pattern: "compression", shape: "BOX", quality: 50, expires: t + 30, anchors: [[t - 11, bottom]], lines: [],
      check: (u) => {
        if (u <= t) return null;
        if (x.close[u] > top) return "drop";
        if (x.close[u] >= bottom) return null;
        return x.close[u] < bottom - 0.5 * (top - bottom) ? "drop" : { level: bottom, stop: top, target: NaN, zone: [top, bottom, t - 11] };
      },
    };
  },
};

/**
 * Opening range (first 30 minutes of the UTC day) and initial balance (first hour) breakouts, on
 * bars of 15 minutes or less (ORB) and 30 or less (IB). Sells the day's first close below the
 * range, unless it closed above it first; stop at the range's middle, target 2R.
 */
function openingRange(pattern: "orb" | "ib", seconds: number): Detector {
  return {
    key: pattern,
    onBar: (t, _zz, x) => {
      if (t < 1) return null;
      const step = x.time[t] - x.time[t - 1];
      if (!(step > 0) || step > seconds / 2) return null;
      const dayStart = Math.floor(x.time[t] / 86400) * 86400;
      if (!(x.time[t] + step === dayStart + seconds)) return null; // the window's last bar
      let first = t;
      while (first > 0 && x.time[first - 1] >= dayStart) first -= 1;
      if (x.time[first] !== dayStart) return null; // the day's first bars are missing
      const top = hiOf(x, first, t);
      const bottom = loOf(x, first, t);
      const mid = (top + bottom) / 2;
      return {
        id: `${t}`, pattern, shape: pattern.toUpperCase(), quality: 50, expires: t + Math.round((86400 - seconds) / step), anchors: [[first, bottom]], lines: [],
        check: (u) => {
          if (u <= t) return null;
          if (x.close[u] > top) return "drop";
          return x.close[u] < bottom ? { level: bottom, stop: mid, target: NaN, zone: [top, bottom, first] } : null;
        },
      };
    },
  };
}

// ---------------------------------------------------------------- breaks, retests and traps

/** Recent swing lows known by bar t (the zigzag's lows). */
const lowsOf = (zz: Pivot[], t: number, k = 3) => zz.filter((q) => q[0] === -1 && q[1] < t).slice(-k);

/**
 * Breakdown and retest: a close below a recent swing low, then within 15 bars a bar that has
 * left the level (0.25 ATR below) comes back up to it (within 0.1 ATR) and closes below it, a down
 * bar. Stop at the highest high since the break. A close 0.5 ATR above the level cancels it.
 * When the level was a swing low twice (within 0.25 ATR, 5 bars or more apart), it is a support /
 * resistance flip instead.
 */
const breakRetest: Detector = {
  key: "break_retest",
  onBar: (t, zz, x) => {
    if (t < 1) return null;
    const a = atrAt(x, t);
    const out: Pending[] = [];
    for (const [, li, level] of lowsOf(zz, t)) {
      if (!(x.close[t] < level && x.close[t - 1] >= level)) continue;
      const touches = zz.filter((q) => q[0] === -1 && q[1] < li - 4 && Math.abs(q[2] - level) <= 0.25 * a);
      const pattern = touches.length ? "sr_flip" : "break_retest";
      let left = false;
      out.push({
        id: `${li}`, pattern, shape: pattern.toUpperCase(), quality: 50, expires: t + 15, anchors: [...touches.map((q) => [q[1], q[2]] as [number, number]), [li, level]], lines: [],
        check: (u) => {
          if (u <= t) return null;
          if (x.close[u] > level + 0.5 * a) return "drop";
          if (x.high[u] < level - 0.25 * a) {
            left = true;
            return null;
          }
          if (left && x.high[u] >= level - 0.1 * a && x.close[u] < level && x.close[u] < x.open[u]) {
            return { level, stop: hiOf(x, t, u), target: NaN, breakout: [li, level, u, level] };
          }
          return null;
        },
      });
    }
    return out;
  },
};

/** The 1–3 bar reclaim of edge's trap detector, from a break at bar b of `level` (bearish: a failed breakout up). */
function trapPending(x: Ctx, rvol: number[], b: number, level: number, source: string): Pending {
  return {
    id: `${b}|${level}`, pattern: "trap", shape: source, quality: 50, expires: b + 3, anchors: [[b, x.high[b]]], lines: [],
    check: (u) => {
      if (u <= b) return null;
      if (!(x.close[u] < level)) return null;
      const a = atrAt(x, u);
      const volOk = rvol.length ? Number.isFinite(rvol[u]) && rvol[u] >= 1.2 : range(x, u) >= a;
      if (!volOk) return "drop";
      const sweep = hiOf(x, b, u);
      const stop = sweep + 0.25 * a;
      const risk = Math.max(stop - x.close[u], a);
      const span = Math.max(sweep - level, a);
      return { level, stop, target: x.close[u] - Math.max(1.8 * risk, 1.5 * span), breakout: [b, level, u, level] };
    },
  };
}

/**
 * Bull trap (upthrust): a close above a swing high confirmed by the bar before (the highest such,
 * of the last 10), or a triangle, rectangle, wedge or double top breakout, that closes back below
 * the level within 1–3 bars on 1.2 times the 20-bar volume (a bar of 1 ATR or more without volume
 * data). Stop 0.25 ATR above the sweep; target the larger of 1.8R and 1.5 times the sweep.
 * Mirrored, the bear trap (spring).
 */
function traps(bars: Bar[]): Detector {
  const vols = bars.map((b) => b.volume);
  const rvol = vols.some((v) => v > 0) ? relativeVolume(vols, 20) : [];
  const patternBreaks: { bull: PatternEvent[]; bear: PatternEvent[] } = { bull: [], bear: [] };
  for (const pat of ["triangle", "rectangle", "wedge", "double"]) {
    const ev = detectChartPatternEvents(bars, pat);
    patternBreaks.bull.push(...ev.bull.filter((e) => e.kind === "breakout"));
    patternBreaks.bear.push(...ev.bear.filter((e) => e.kind === "breakout"));
  }
  const byBar = { bull: new Map<number, PatternEvent[]>(), bear: new Map<number, PatternEvent[]>() };
  for (const side of ["bull", "bear"] as const) {
    for (const e of patternBreaks[side]) byBar[side].set(e.bar, [...(byBar[side].get(e.bar) || []), e]);
  }
  return {
    key: "trap",
    onBar: (t, zz, x) => {
      if (t < 1) return null;
      // the newest 10 swing highs known by now (edge's active list)
      const known = zz.filter((q) => q[0] === 1).map((q) => q[2]);
      const out: Pending[] = [];
      const crossed = known.slice(-10).filter((p) => x.close[t - 1] <= p && p < x.close[t]);
      if (crossed.length) out.push(trapPending(x, rvol, t, Math.max(...crossed), "SWING"));
      // a classic pattern's breakout up (bullish on the real chart; on the mirrored one, its breakdown)
      const sign = x.mirrored ? -1 : 1;
      for (const e of byBar[x.mirrored ? "bear" : "bull"].get(t) || []) out.push(trapPending(x, rvol, t, sign * e.level, e.pattern.toUpperCase()));
      return out;
    },
  };
}

/**
 * Trendline break (down): the line through the last two swing lows, rising, at least 10 bars
 * apart, with no close below it since the first. Sells the first close below it within 40 bars,
 * at most 1 ATR beyond; stop at the highest high since the second low, target 2R.
 */
const trendlineBreak: Detector = {
  key: "trendline_break",
  onPivot: (zz, t, x) => {
    const lows = zz.filter((q) => q[0] === -1);
    if (lows.length < 2 || zz[zz.length - 1][0] !== -1) return null;
    const [[, aI, a], [, bI, b]] = lows.slice(-2);
    if (!(b > a) || bI - aI < 10) return null;
    const slope = (b - a) / (bI - aI);
    for (let i = aI; i <= t; i++) if (x.close[i] < a + slope * (i - aI)) return null;
    const at = atrAt(x, bI);
    const p = lineBreak(x, {
      id: "tl", pattern: "trendline_break", shape: "TRENDLINE", quality: 50, lineI: aI, lineP: a, slope, height: 2 * at, invalid: Infinity,
      stop: hiOf(x, bI, t), expires: t + 40, anchors: [[aI, a], [bI, b]], startI: aI, target: () => NaN,
    });
    const check = p.check;
    return { ...p, check: (u) => { const r = check(u); return r && r !== "drop" ? { ...r, stop: hiOf(x, bI, u) } : r; } };
  },
};

// ---------------------------------------------------------------- trend setups

/** A new 20-bar low after a fall of 3 ATR or more in the 10 bars before (an impulse down), or null. */
const impulseLow = (x: Ctx, t: number) => t >= 21 && x.low[t] < loOf(x, t - 20, t - 1) && hiOf(x, t - 10, t) - x.low[t] >= 3 * atrAt(x, t);

/**
 * First pullback (short): after an impulse down to a new 20-bar low, the first rally of 2 bars
 * or more retracing 25–62% of it, then a bar closing below the bar before's low. Stop at the
 * rally's high, target 2R. A new low first, or a rally past 62%, cancels it.
 */
const firstPullback: Detector = {
  key: "first_pullback",
  onBar: (t, _zz, x) => {
    if (!impulseLow(x, t)) return null;
    const m = t;
    const top = hiOf(x, m - 10, m);
    const leg = top - x.low[m];
    return {
      id: "imp", pattern: "first_pullback", shape: "PULLBACK", quality: 50, expires: m + 15, anchors: [[m - 10, top], [m, x.low[m]]], lines: [],
      check: (u) => {
        if (u <= m) return null;
        if (x.low[u] < x.low[m]) return "drop";
        const peak = hiOf(x, m + 1, u);
        const r = (peak - x.low[m]) / leg;
        if (r > 0.62) return "drop";
        if (u - m >= 3 && r >= 0.25 && x.close[u] < x.low[u - 1]) return { level: x.low[u - 1], stop: peak, target: NaN, anchors: [[m, x.low[m]], [u - 1, peak]] };
        return null;
      },
    };
  },
};

/**
 * Second entry (Brooks's L2): after an impulse down to a new 20-bar low, the rally's second leg
 * up that fails: a bar whose low drops below the bar before's (an "L"), twice, with a higher high
 * between them; sold on the second if it is a down bar. Stop at the rally's high, target 2R. A new
 * low, a rally past 80% or 20 bars cancel it.
 */
const secondEntry: Detector = {
  key: "second_entry",
  onBar: (t, _zz, x) => {
    if (!impulseLow(x, t)) return null;
    const m = t;
    const leg = hiOf(x, m - 10, m) - x.low[m];
    let count = 0;
    let firstAt = -1;
    let higherSince = false;
    return {
      id: "imp", pattern: "second_entry", shape: "L2", quality: 50, expires: m + 20, anchors: [[m, x.low[m]]], lines: [],
      check: (u) => {
        if (u <= m + 1) return null;
        if (x.low[u] < x.low[m]) return "drop";
        const peak = hiOf(x, m + 1, u);
        if ((peak - x.low[m]) / leg > 0.8) return "drop";
        if (count === 1 && x.high[u] > x.high[firstAt]) higherSince = true;
        if (x.low[u] < x.low[u - 1] && x.high[u - 1] > x.high[u - 2]) {
          if (count === 0) {
            count = 1;
            firstAt = u;
          } else if (higherSince) {
            if (!(x.close[u] < x.open[u])) return "drop";
            return { level: x.low[u - 1], stop: peak, target: NaN, anchors: [[m, x.low[m]], [firstAt, x.high[firstAt]], [u, x.high[u]]] };
          }
        }
        return null;
      },
    };
  },
};

/**
 * Ross hook (short): in a fall (the close 2 ATR below the close 20 bars before), the bar after a
 * new 20-bar low that fails to make a lower low marks the hook. Sells the first close below the
 * hook's low within 10 bars; stop at the highest high since. A rally of 2 ATR above it cancels it.
 */
const rossHook: Detector = {
  key: "ross_hook",
  onBar: (t, _zz, x) => {
    if (t < 22) return null;
    const h = t - 1;
    if (!(x.low[h] < loOf(x, h - 20, h - 1)) || !(x.low[t] >= x.low[h])) return null;
    const a = atrAt(x, t);
    if (!(x.close[h - 20] - x.close[h] >= 2 * a)) return null;
    const hook = x.low[h];
    return {
      id: `${h}`, pattern: "ross_hook", shape: "HOOK", quality: 50, expires: t + 10, anchors: [[h, hook]], lines: [],
      check: (u) => {
        if (u <= t) return null;
        if (x.close[u] > hook + 2 * a) return "drop";
        return x.close[u] < hook ? { level: hook, stop: hiOf(x, h, u), target: NaN, breakout: [h, hook, u, hook] } : null;
      },
    };
  },
};

/**
 * Three pushes up: three rising swing highs with rising lows between, the pushes within 2 times
 * of each other in size and time, the whole run 3 ATR or more. Sold when the third high is
 * confirmed; stop above it, target the last pullback low (or 2R).
 */
const threePushes: Detector = {
  key: "three_pushes",
  onPivot: (zz, t, x) => {
    const s = tail(zz, "1,-1,1,-1,1");
    if (!s) return null;
    const [[, h1I, h1], [, , l1], [, h2I, h2], [, , l2], [, h3I, h3]] = s;
    if (!(h1 < h2 && h2 < h3 && l1 < l2) || !(h3 - l1 >= 3 * atrAt(x, h3I))) return null;
    const size = (h3 - h2) / (h2 - h1);
    const time = (h3I - h2I) / Math.max(1, h2I - h1I);
    if (size < 0.5 || size > 2 || time < 0.5 || time > 2) return null;
    const q = 0.5 * (1 - Math.abs(Math.log(size)) / Math.log(2)) + 0.5 * (1 - Math.abs(Math.log(time)) / Math.log(2));
    return { ...mark(t, "three_pushes", "PUSHES", { level: h3, stop: h3, target: l2 }, s.map((q2) => [q2[1], q2[2]])), quality: Math.round(100 * q) };
  },
};

/**
 * Wolfe wave (bearish): highs 1, 3, 5 and lows 2, 4 in a rising wedge (the 2–4 line steeper than
 * the 1–3 line, 4 below 1), point 5 at or above the 1–3 line (by at most a quarter of the 1–3
 * rise). Sold when 5 is confirmed; stop above 5, target the 1–4 line as far ahead as 1 was behind
 * 4.
 */
const wolfe: Detector = {
  key: "wolfe",
  onPivot: (zz, t, x) => {
    const s = tail(zz, "1,-1,1,-1,1");
    if (!s) return null;
    const [[, p1I, p1], [, p2I, p2], [, p3I, p3], [, p4I, p4], [, p5I, p5]] = s;
    if (!(p3 > p1 && p4 > p2 && p4 < p1 && p5 > p3)) return null;
    const s13 = (p3 - p1) / (p3I - p1I);
    const s24 = (p4 - p2) / (p4I - p2I);
    if (!(s24 > s13 && s13 > 0)) return null;
    const line13 = p1 + s13 * (p5I - p1I);
    if (p5 < line13 || p5 > line13 + 0.25 * (p3 - p1) || !(p3 - p2 >= 2 * atrAt(x, p3I))) return null;
    const s14 = (p4 - p1) / (p4I - p1I);
    const target = p1 + s14 * (t + (p4I - p1I) - p1I);
    return mark(t, "wolfe", "WOLFE", { level: line13, stop: p5, target }, s.map((q) => [q[1], q[2]]));
  },
};

/**
 * Volatility contraction (bullish only; written on the mirrored chart): three highs within half
 * the first pullback of each other, each pullback at most 75% of the one before, the first 2 ATR
 * or more. Buys the first close above the highest of them; stop at the last pullback's low.
 */
const vcp: Detector = {
  key: "vcp",
  sides: ["bull"],
  onPivot: (zz, t, x) => {
    const s = tail(zz, "-1,1,-1,1,-1,1");
    if (!s) return null;
    const [L1, H1, L2, H2, L3, H3] = s.map((q) => q[2]);
    const [d1, d2, d3] = [H1 - L1, H2 - L2, H3 - L3];
    if (!(d1 >= 2 * atrAt(x, s[1][1])) || d2 > 0.75 * d1 || d3 > 0.75 * d2 || d3 <= 0) return null;
    if (Math.abs(L2 - L1) > 0.5 * d1 || Math.abs(L3 - L1) > 0.5 * d1) return null;
    const line = Math.min(L1, L2, L3);
    return lineBreak(x, {
      id: `${s[0][1]}`, pattern: "vcp", shape: "VCP", quality: Math.round(100 * (1 - d3 / d1)), lineI: s[5][1], lineP: line, slope: 0,
      height: d1, invalid: H3, stop: H3, expires: s[5][1] + 20, anchors: s.map((q) => [q[1], q[2]]), startI: s[0][1], target: () => NaN,
    });
  },
};

/** Swing structure: each confirmed swing labelled LH / LL (bearish) or, mirrored, HH / HL. */
const swingLabels: Detector = {
  key: "hhhl",
  onPivot: (zz, t, x) => {
    if (zz.length < 3) return null;
    const [kind, idx, price] = zz[zz.length - 1];
    const prev = zz[zz.length - 3];
    if (!(price < prev[2])) return null;
    const label = kind === 1 ? (x.mirrored ? "HL" : "LH") : x.mirrored ? "HH" : "LL";
    return { ...mark(t, "hhhl", label, { level: price }, [[idx, price]]), id: `${idx}` };
  },
};

function detectors(bars: Bar[]): Detector[] {
  return [
    gapsDown, gapsUpFailing, barShapes, insideBreaks, darvas, compression, openingRange("orb", 1800), openingRange("ib", 3600),
    breakRetest, traps(bars), trendlineBreak, firstPullback, secondEntry, rossHook, threePushes, wolfe, vcp, swingLabels,
  ];
}

// ---------------------------------------------------------------- events and trades

export type PaEvent = StudyEvent<PaKey> & { path?: [number, number][] };
export type PaTrade = StudyTrade<PaKey>;

const STOP_BUFFER_ATR = 0.1;
const MIN_RISK_ATR = 0.3;
const MAX_RISK_ATR = 3;
const TARGET_R = 2;

const keyOf = (h: Hit): PaKey => (h.pattern === "trap" ? (h.side === "bear" ? "bull_trap" : "bear_trap") : (h.pattern as PaKey));

function labelOf(key: PaKey, h: Hit): string {
  if (key === "hhhl") return h.shape;
  if (key === "gap") return h.side === "bull" ? "Gap up" : "Gap down";
  if (key === "bull_trap" || key === "bear_trap") return `${PA_LABELS[key]}${h.shape === "SWING" ? "" : ` (${h.shape.toLowerCase()})`}`;
  return PA_LABELS[key];
}

/** Every price action and gap detection of `bars` (events) and the trades of those that trade. */
export function detectPriceAction(bars: Bar[]): { events: PaEvent[]; trades: PaTrade[] } {
  const hits = runDetectors(bars, detectors(bars));
  const n = bars.length;
  const events: PaEvent[] = [];
  const trades: PaTrade[] = [];
  const atr = hits.length ? atrSeries(bars.map((b) => b.high), bars.map((b) => b.low), bars.map((b) => b.close), 14) : [];
  for (const h of hits) {
    const key = keyOf(h);
    const label = labelOf(key, h);
    const first = h.anchors.length ? h.anchors[0][0] : h.bar;
    let e: PaEvent;
    if (h.zone) {
      const [top, bottom, from] = h.zone;
      let end: number | null = null;
      if (key === "gap") {
        for (let j = h.bar + 1; j < Math.min(n, h.bar + GAP_FILL_BARS); j++) {
          if (h.side === "bear" ? bars[j].high >= top : bars[j].low <= bottom) {
            end = j;
            break;
          }
        }
      }
      e = { key, side: h.side, index: h.bar, from, shape: "zone", top, bottom, label, note: label, end_index: end, ...(key === "gap" ? {} : { bars: Math.max(1, h.bar - from + 1) }) };
    } else {
      e = { key, side: h.side, index: h.bar, from: Math.min(first, h.bar), shape: "level", top: h.level, bottom: h.level, label, note: label, end_index: null, bars: Math.max(3, h.bar - first + 3) };
    }
    if (h.quality !== 50) e.quality = h.quality;
    if (PATH_KEYS.has(key) && h.anchors.length >= 2) e.path = h.anchors;
    events.push(e);
    if (!PA_TRADES.has(key)) continue;
    const trade = tradeOf(key, h, bars[h.bar].close, atr[h.bar]);
    if (trade) trades.push(trade);
  }
  return { events, trades };
}

function tradeOf(key: PaKey, h: Hit, entry: number, a: number): PaTrade | null {
  if (!(Number.isFinite(a) && a > 0 && Number.isFinite(entry) && Number.isFinite(h.stop))) return null;
  const bull = h.side === "bull";
  let stop = bull ? h.stop - STOP_BUFFER_ATR * a : h.stop + STOP_BUFFER_ATR * a;
  let risk = bull ? entry - stop : stop - entry;
  if (!(risk > 0)) return null;
  if (risk < MIN_RISK_ATR * a) {
    risk = MIN_RISK_ATR * a;
    stop = bull ? entry - risk : entry + risk;
  }
  if (risk > MAX_RISK_ATR * a) return null;
  let target = bull ? entry + TARGET_R * risk : entry - TARGET_R * risk;
  if (Number.isFinite(h.target) && (bull ? h.target - entry : entry - h.target) >= risk) target = h.target;
  return { key, side: h.side, signal_index: h.bar, entry, stop, target, reason: `${labelOf(key, h)} at ${round(h.level)}` };
}

const round = (v: number) => Math.round(v * 100) / 100;

// ---------------------------------------------------------------- payload

export const PA_DISPLAY_BARS = 150;

const PA_STUDY: StudyConfig<PaKey> = {
  keys: PA_KEYS, trades: PA_TRADES, labels: PA_LABELS, prefix: "PA",
  signal: (tr) => ({ setup: tr.key.toUpperCase(), pa_key: tr.key, source: "PRICE_ACTION" }),
};

export function priceActionWinRates(bars: Bar[], trades: PaTrade[], basis: string): Record<string, WinRate> {
  return studyWinRates(bars, trades, basis, PA_STUDY);
}

export function latestPriceActionSignals(bars: Bar[], timeframe: string, canonicalId: string): Record<string, unknown>[] {
  return latestStudySignals(bars, detectPriceAction(bars).trades, timeframe, canonicalId, PA_STUDY);
}

/**
 * The Price action & gaps drawer's payload from closed bars (studyEvents.ts buildStudyPayload):
 * events to draw (with the swings of the setups drawn as paths), counts, the latest trades as
 * signals (source PRICE_ACTION, `pa_key`) and win rates by `PA:<key>`.
 */
export function buildPriceActionPayload(bars: Bar[], timeframe: string, canonicalId: string, opts: { lastBarClosed?: boolean; displayBars?: number } = {}): Record<string, any> {
  const closed = opts.lastBarClosed === false ? bars.slice(0, -1) : bars;
  const found = detectPriceAction(closed);
  const payload = buildStudyPayload(closed, timeframe, canonicalId, found, opts.displayBars ?? PA_DISPLAY_BARS, PA_STUDY);
  // the swings of a drawn path, as chart points
  const paths = new Map(found.events.filter((e) => e.path).map((e) => [`${e.key}|${closed[e.index]?.time}|${e.side}`, e.path!]));
  for (const ev of payload.events) {
    const path = paths.get(`${ev.key}|${ev.time}|${ev.side}`);
    if (path) ev.path = path.map(([i, p]) => ({ time: closed[Math.min(Math.max(i, 0), closed.length - 1)].time, price: roundPx(p) }));
    ev.neutral = PA_NEUTRAL.has(ev.key);
  }
  return payload;
}
