/**
 * A small causal engine for the chart patterns Phase C2 added (classical.ts, harmonics.ts), beside
 * chartPatterns.ts, which stays as ported from edge so its parity tests hold.
 *
 * As in chartPatterns.ts, every pattern is written once in its bearish orientation and the bullish
 * twin is the same rule on the mirrored chart (prices negated, highs and lows swapped). The swing
 * pivots come from smc.causalSwings and are only seen from the bar that confirms them. A detector
 * arms a pending setup when a pivot is confirmed (or on any bar), and the setup fires on a later
 * bar: so a pattern found at bar t uses bars 0..t only.
 */
import { atr as atrSeries, type Bar } from "./core";
import { causalSwings } from "./smc";

/** (kind: 1 high / -1 low, bar index, price) */
export type Pivot = [1 | -1, number, number];
/** (from bar, from price, to bar, to price) */
export type Seg = [number, number, number, number];
export type Side = "bull" | "bear";

export interface Ctx {
  open: number[];
  high: number[];
  low: number[];
  close: number[];
  atr: number[];
  /** Bar open times (s) and volumes: the same on both orientations */
  time: number[];
  volume: number[];
  n: number;
  L: number;
  mirrored: boolean;
}

/** What a pending setup gives when it fires: its levels in the scanned (bearish) orientation. */
export interface Fire {
  level: number;
  stop: number;
  target: number;
  breakout?: Seg | null;
  anchors?: [number, number][];
  /** A box to draw: (one edge, the other, from bar) */
  zone?: [number, number, number];
}

export interface Pending {
  /** One pending setup per pattern and id: arming the same id again replaces it */
  id: string;
  pattern: string;
  shape: string;
  quality: number;
  /** The last bar it may fire on */
  expires: number;
  anchors: [number, number][];
  lines: Seg[];
  /** At bar t: fire, drop the setup, or keep waiting (null) */
  check: (t: number) => Fire | "drop" | null;
}

type Armed = Pending | Pending[] | null;

export interface Detector {
  key: string;
  /** The sides it reports (both unless set) */
  sides?: readonly Side[];
  onPivot?: (zz: Pivot[], t: number, ctx: Ctx) => Armed;
  onBar?: (t: number, zz: Pivot[], ctx: Ctx) => Armed;
}

/** A pattern found at `bar`, in real prices. */
export interface Hit {
  bar: number;
  pattern: string;
  shape: string;
  side: Side;
  quality: number;
  level: number;
  stop: number;
  target: number;
  anchors: [number, number][];
  lines: Seg[];
  breakout_line: Seg | null;
  /** (top, bottom, from bar), in real prices */
  zone?: [number, number, number];
}

const HISTORY = 16; // zigzag pivots kept

/** The last pivots if their kinds read `kinds` ("1,-1,1"), else null. */
export function tail(zz: Pivot[], kinds: string): Pivot[] | null {
  const k = kinds.split(",").length;
  if (zz.length < k) return null;
  const s = zz.slice(-k);
  return s.map((q) => q[0]).join(",") === kinds ? s : null;
}

export function atrAt(ctx: Ctx, i: number): number {
  const a = ctx.atr[Math.max(0, Math.min(ctx.n - 1, i))];
  return Number.isFinite(a) && a > 0 ? a : NaN;
}

/** Price came up into `ref` (the scanned orientation's top): a low `need` below it in the `width` bars before `firstI`. */
export function cameFromBelow(ctx: Ctx, firstI: number, width: number, ref: number, need: number): boolean {
  const start = Math.max(0, firstI - Math.max(1, width));
  let lo = Infinity;
  for (let i = start; i < firstI; i++) lo = Math.min(lo, ctx.low[i]);
  return lo <= ref - need;
}

/** No close beyond `upper` / `lower` by more than `tol` between bars a and b. */
export function closesInside(ctx: Ctx, a: number, b: number, upper: (x: number) => number, lower: (x: number) => number, tol: number): boolean {
  for (let x = a; x <= b; x++) {
    if (ctx.close[x] > upper(x) + tol || ctx.close[x] < lower(x) - tol) return false;
  }
  return true;
}

export const pct = (q: number) => Math.round(100 * Math.min(1, Math.max(0, q)) * 100) / 100;

/** 1 at the middle of a band, 0 at its edges. */
export function centred(x: number, [lo, hi]: readonly [number, number]): number {
  const half = (hi - lo) / 2;
  return half > 0 ? Math.max(0, 1 - Math.abs(x - (lo + hi) / 2) / half) : 1;
}

/**
 * A setup that fires on the first close below a line (lineP at lineI, `slope` a bar). It is
 * dropped on a close above `invalid` or when that first close is already more than `maxExt`
 * heights past the line (too late to chase). The target is `height` beyond the line unless given.
 */
export function lineBreak(ctx: Ctx, o: {
  id: string; pattern: string; shape: string; quality: number; lineI: number; lineP: number; slope: number; height: number;
  invalid: number; stop: number; expires: number; anchors: [number, number][]; lines?: Seg[]; startI: number;
  target?: (line: number) => number; maxExt?: number;
}): Pending {
  const at = (x: number) => o.lineP + o.slope * (x - o.lineI);
  return {
    id: o.id, pattern: o.pattern, shape: o.shape, quality: o.quality, expires: o.expires, anchors: o.anchors, lines: o.lines ?? [],
    check: (t) => {
      const c = ctx.close[t];
      if (!Number.isFinite(c)) return null;
      if (c > o.invalid) return "drop";
      const ln = at(t);
      if (c >= ln) return null;
      if (c < ln - (o.maxExt ?? 0.5) * o.height) return "drop";
      return { level: ln, stop: o.stop, target: o.target ? o.target(ln) : ln - o.height, breakout: [o.startI, at(o.startI), t, ln] };
    },
  };
}

/** A setup that fires on bar t itself. */
export function fireNow(t: number, p: Omit<Pending, "check" | "expires">, fire: Fire): Pending {
  return { ...p, expires: t, check: (u) => (u === t ? fire : "drop") };
}

/**
 * Run the detectors over both orientations of `bars`: every hit, oldest first. Hits of one pattern
 * on one side at one bar are kept once (the best quality).
 */
export function runDetectors(bars: Bar[], detectors: Detector[], swingLength = 5): Hit[] {
  const n = bars.length;
  const L = Math.max(1, Math.trunc(swingLength));
  if (n < 4 * L + 5 || !detectors.length) return [];
  const high = bars.map((b) => b.high);
  const low = bars.map((b) => b.low);
  const close = bars.map((b) => b.close);
  const open = bars.map((b) => b.open);
  const atr = atrSeries(high, low, close, 14);
  const time = bars.map((b) => b.time);
  const volume = bars.map((b) => b.volume);
  const best = new Map<string, Hit>();

  for (const [side, sign] of [["bear", 1], ["bull", -1]] as const) {
    const active = detectors.filter((d) => !d.sides || d.sides.includes(side));
    if (!active.length) continue;
    const ctx: Ctx = sign > 0
      ? { open, high, low, close, atr, time, volume, n, L, mirrored: false }
      : { open: open.map((v) => -v), high: low.map((v) => -v), low: high.map((v) => -v), close: close.map((v) => -v), atr, time, volume, n, L, mirrored: true };
    const byBar = new Map<number, Pivot[]>();
    for (const [confirmed, kind, idx, price] of causalSwings(ctx.high, ctx.low, L)) {
      if (!byBar.has(confirmed)) byBar.set(confirmed, []);
      byBar.get(confirmed)!.push([kind as 1 | -1, idx, price]);
    }
    const zz: Pivot[] = [];
    const pending = new Map<string, Pending>();
    const arm = (got: Armed) => {
      for (const p of got === null ? [] : Array.isArray(got) ? got : [got]) pending.set(`${p.pattern}|${p.id}`, p);
    };

    for (let t = 0; t < n; t++) {
      const pivots = [...(byBar.get(t) || [])].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
      for (const [kind, idx, price] of pivots) {
        const last = zz[zz.length - 1];
        if (last && last[1] === idx) continue; // an outside bar both high and low: keep the first
        if (last && last[0] === kind) {
          if ((kind === 1 && price > last[2]) || (kind === -1 && price < last[2])) zz[zz.length - 1] = [kind, idx, price];
          else continue;
        } else {
          zz.push([kind, idx, price]);
        }
        if (zz.length > HISTORY) zz.shift();
        for (const d of active) if (d.onPivot) arm(d.onPivot(zz, t, ctx));
      }
      for (const d of active) if (d.onBar) arm(d.onBar(t, zz, ctx));

      for (const [id, p] of [...pending]) {
        if (t > p.expires) {
          pending.delete(id);
          continue;
        }
        const r = p.check(t);
        if (r === null) continue;
        pending.delete(id);
        if (r === "drop") continue;
        const hit: Hit = {
          bar: t, pattern: p.pattern, shape: p.shape, side, quality: p.quality,
          level: sign * r.level, stop: sign * r.stop, target: sign * r.target,
          anchors: (r.anchors ?? p.anchors).map(([i, v]) => [i, sign * v] as [number, number]),
          lines: p.lines.map(([a, pa, b, pb]) => [a, sign * pa, b, sign * pb] as Seg),
          breakout_line: r.breakout ? [r.breakout[0], sign * r.breakout[1], r.breakout[2], sign * r.breakout[3]] : null,
          ...(r.zone ? { zone: [Math.max(sign * r.zone[0], sign * r.zone[1]), Math.min(sign * r.zone[0], sign * r.zone[1]), r.zone[2]] as [number, number, number] } : {}),
        };
        const key = `${hit.pattern}|${side}|${t}`;
        const seen = best.get(key);
        if (!seen || hit.quality > seen.quality) best.set(key, hit);
      }
    }
  }
  return [...best.values()].sort((a, b) => a.bar - b.bar || a.pattern.localeCompare(b.pattern) || a.side.localeCompare(b.side));
}
