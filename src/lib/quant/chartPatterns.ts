/**
 * Causal chart patterns, ported from niveshmarg-edge's apps/quant/chart_patterns.py: one breakout
 * engine, one matcher per pattern (head and shoulders, double / triple tops, rectangle, triangle,
 * wedge, channel, flag, cup and handle), and the chart overlay payload with its signals.
 *
 * Every pattern is scanned in its breakdown orientation; the bullish twin is the same scan on the
 * mirrored chart (prices negated, highs and lows swapped), so both sides share one geometry.
 * Pivots come from smc.causalSwings: a pattern is armed only once its last pivot is confirmed,
 * and output at bar t uses bars 0..t only.
 *
 * Left out: edge's failed-breakout trap detector, which the chart page never calls.
 * tests/gochart/parity.test.ts checks this against edge's own output on recorded candles.
 */
import { atr as atrSeries, pyFixed, pyG, pyRound, relativeVolume, type Bar } from "./core";
import { causalSwings } from "./smc";

export const STOP_MODES = ["STRUCTURE", "EXTREME", "HALF"] as const;

type Pivot = [1 | -1, number, number]; // (kind, bar index, price)

interface Candidate {
  key: string;
  line_i: number;
  line_p: number;
  slope: number;
  invalid: number;
  structure_i: number;
  structure: number;
  extreme: number;
  height: number;
  quality: number;
  end_i: number;
  window: number;
  expires_cap: number | null;
  shape: string;
  anchors: [number, number][];
  lines: [number, number, number, number][];
}

const lineAt = (c: Candidate, x: number) => c.line_p + c.slope * (x - c.line_i);

interface MatchContext {
  high: number[];
  low: number[];
  close: number[];
  atr: number[];
  swingLength: number;
  mirrored: boolean;
  params: Record<string, any>;
}

const p = (ctx: MatchContext, name: string, dflt?: any) => (name in ctx.params ? ctx.params[name] : dflt);

type Matcher = (zz: Pivot[], t: number, ctx: MatchContext) => Candidate | null;

function candidate(c: Partial<Candidate> & Omit<Candidate, "expires_cap" | "shape" | "anchors" | "lines">): Candidate {
  return { expires_cap: null, shape: "", anchors: [], lines: [], ...c };
}

// Geometry ----------------------------------------------------------------------------------

function lineThrough(i0: number, p0: number, i1: number, p1: number): [number, number] {
  const slope = (p1 - p0) / Math.max(1, i1 - i0);
  return [slope, p0 - slope * i0];
}

/** Least-squares (slope, intercept); the two-point line for two points. */
export function fitLine(points: [number, number][]): [number, number] {
  if (points.length === 2) return lineThrough(points[0][0], points[0][1], points[1][0], points[1][1]);
  const n = points.length;
  const mx = points.reduce((a, q) => a + q[0], 0) / n;
  const my = points.reduce((a, q) => a + q[1], 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (const [x, y] of points) {
    sxy += (x - mx) * (y - my);
    sxx += (x - mx) * (x - mx);
  }
  const slope = sxy / sxx;
  return [slope, my - slope * mx];
}

function trendInto(ctx: MatchContext, firstI: number, width: number, ref: number, height: number, fromBelow: boolean): boolean {
  const need = Number(p(ctx, "prior_trend", 0) || 0);
  if (need <= 0) return true;
  const start = Math.max(0, firstI - width);
  if (start >= firstI) return false;
  if (fromBelow) return ref - Math.min(...ctx.low.slice(start, firstI).filter(Number.isFinite)) >= need * height;
  return Math.max(...ctx.high.slice(start, firstI).filter(Number.isFinite)) - ref >= need * height;
}

function atrOk(ctx: MatchContext, i: number, height: number): boolean {
  const a = i >= 0 && i < ctx.atr.length ? ctx.atr[i] : NaN;
  return height > 0 && Number.isFinite(a) && a > 0 && height >= Number(p(ctx, "min_height_atr", 0)) * a;
}

const defaultWindow = (ctx: MatchContext, span: number) => Math.max(2 * Math.max(1, ctx.swingLength), Math.trunc(span));

// The engine --------------------------------------------------------------------------------

interface Armed {
  c: Candidate;
  armed_at: number;
  expires: number;
  broke_at?: number;
  left?: boolean;
}

export interface ScanEvent {
  bar: number;
  kind: "breakout" | "retest";
  c: Candidate;
  levels: [number, number, number];
}

function scan(
  high: number[], low: number[], close: number[], open: number[], atr: number[], volOk: boolean[], matcher: Matcher,
  opts: { swingLength: number; mirrored: boolean; history: number; events: ScanEvent[] | null; params: Record<string, any> },
): void {
  const params = opts.params;
  const n = close.length;
  const L = Math.max(1, Math.trunc(opts.swingLength));
  const stopMode = String(params.stop_at ?? "STRUCTURE").toUpperCase();
  const targetMult = Number(params.target_mult ?? 1);
  const breakoutBufferAtr = Number(params.breakout_buffer_atr ?? 0);
  const maxBreakoutBars = Number(params.max_breakout_bars ?? 0);
  const maxExtension = Number(params.max_extension ?? 0.5);
  const retestBars = Number(params.retest_bars ?? 10);
  const retestTolerance = Number(params.retest_tolerance ?? 0.25);
  if (!(STOP_MODES as readonly string[]).includes(stopMode)) throw new Error(`stop_at must be one of ${STOP_MODES.join(", ")}.`);

  const ctx: MatchContext = { high, low, close, atr, swingLength: L, mirrored: opts.mirrored, params };
  const byBar = new Map<number, Pivot[]>();
  for (const [confirmed, kind, idx, price] of causalSwings(high, low, L)) {
    if (!byBar.has(confirmed)) byBar.set(confirmed, []);
    byBar.get(confirmed)!.push([kind, idx, price]);
  }
  const zz: Pivot[] = [];
  const armed = new Map<string, Armed>();
  let broken: Armed[] = [];

  const levels = (a: Armed, t: number): [number, number, number] => {
    const c = a.c;
    const ln = lineAt(c, t);
    const sl = stopMode === "EXTREME" ? c.extreme : stopMode === "HALF" ? ln + 0.5 * (c.structure - lineAt(c, c.structure_i)) : c.structure;
    return [ln, sl, ln - targetMult * c.height];
  };

  for (let t = 0; t < n; t++) {
    const pivots = [...(byBar.get(t) || [])].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    for (const [kind, idx, price] of pivots) {
      const lastPivot = zz[zz.length - 1];
      if (lastPivot && lastPivot[1] === idx) continue; // an outside bar both high and low: keep the first
      if (lastPivot && lastPivot[0] === kind) {
        if ((kind === 1 && price > lastPivot[2]) || (kind === -1 && price < lastPivot[2])) zz[zz.length - 1] = [kind, idx, price];
        else continue;
      } else {
        zz.push([kind, idx, price]);
      }
      if (zz.length > opts.history) zz.shift();
      const cand = matcher(zz, t, ctx);
      if (cand !== null) {
        const window = maxBreakoutBars > 0 ? Math.trunc(maxBreakoutBars) : Math.trunc(cand.window);
        let expires = cand.end_i + window;
        if (cand.expires_cap !== null) expires = Math.min(expires, Math.trunc(cand.expires_cap));
        armed.set(cand.key, { c: cand, armed_at: t, expires });
      }
    }

    const c = close[t];
    if (!Number.isFinite(c)) continue;
    let fired: Armed | null = null;
    let firedQ = -1;
    for (const [key, a] of [...armed]) {
      const cand = a.c;
      if (t > a.expires || c > cand.invalid) {
        armed.delete(key);
        continue;
      }
      const ln = lineAt(cand, t);
      const buffer = breakoutBufferAtr * (Number.isFinite(atr[t]) ? atr[t] : 0);
      if (c < ln - buffer) {
        armed.delete(key);
        if (c >= ln - maxExtension * cand.height && volOk[t] && cand.quality > firedQ) {
          fired = a;
          firedQ = cand.quality;
        }
      }
    }
    if (fired !== null) {
      broken.push({ ...fired, broke_at: t });
      opts.events?.push({ bar: t, kind: "breakout", c: fired.c, levels: levels(fired, t) });
    }

    let retested: Armed | null = null;
    for (const a of [...broken]) {
      if (t === a.broke_at) continue;
      const cand = a.c;
      const ln = lineAt(cand, t);
      if (t - (a.broke_at as number) > retestBars || c > ln || c > cand.invalid) {
        broken = broken.filter((x) => x !== a);
        continue;
      }
      const zone = ln - retestTolerance * cand.height;
      if (high[t] < zone) {
        a.left = true;
        continue;
      }
      if (a.left && c < open[t]) {
        broken = broken.filter((x) => x !== a);
        if (retested === null || cand.quality > retested.c.quality) retested = a;
      }
    }
    if (retested !== null && fired === null) opts.events?.push({ bar: t, kind: "retest", c: retested.c, levels: levels(retested, t) });
  }
}

// Matchers (breakdown orientation) ----------------------------------------------------------

const matchHeadShoulders: Matcher = (zz, _t, ctx) => {
  if (zz.length < 5 || zz[zz.length - 1][0] !== 1) return null;
  const [[k1, lsI, ls], [k2, n1I, n1], [k3, hdI, hd], [k4, n2I, n2], [k5, rsI, rs]] = zz.slice(-5);
  if (`${k1},${k2},${k3},${k4},${k5}` !== "1,-1,1,-1,1") return null;
  if (!(hd > ls && hd > rs) || rsI - lsI > p(ctx, "max_pattern_bars")) return null;
  const slope = (n2 - n1) / Math.max(1, n2I - n1I);
  const neckHd = n1 + slope * (hdI - n1I);
  const height = hd - neckHd;
  if (!atrOk(ctx, hdI, height)) return null;
  if (ls - (n1 + slope * (lsI - n1I)) < 0.15 * height || rs - (n1 + slope * (rsI - n1I)) < 0.15 * height) return null;
  const headExcess = (hd - Math.max(ls, rs)) / height;
  if (headExcess < p(ctx, "min_head_excess")) return null;
  const shoulderTolerance = p(ctx, "shoulder_tolerance");
  const sym = Math.abs(ls - rs) / height;
  if (sym > shoulderTolerance) return null;
  const timeSymmetry = p(ctx, "time_symmetry");
  const left = hdI - lsI;
  const right = rsI - hdI;
  const ratio = Math.max(left, right) / Math.max(1, Math.min(left, right));
  if (timeSymmetry > 1 && ratio > timeSymmetry) return null;
  const maxNeckSlope = p(ctx, "max_neck_slope");
  const neckDrop = Math.abs(n2 - n1) / height;
  if (neckDrop > maxNeckSlope) return null;
  if (p(ctx, "prior_trend", 0) > 0 && !trendInto(ctx, lsI, rsI - lsI, n1 + slope * (lsI - n1I), height, true)) return null;
  const logSym = timeSymmetry > 1 ? Math.log(timeSymmetry) : 0;
  const sSym = 1 - Math.min(1, sym / Math.max(1e-9, shoulderTolerance));
  const sTime = logSym > 0 ? 1 - Math.min(1, Math.log(ratio) / logSym) : 1;
  const sHead = Math.min(1, headExcess / 0.5);
  const sNeck = 1 - Math.min(1, neckDrop / Math.max(1e-9, maxNeckSlope));
  return candidate({
    key: JSON.stringify([lsI, hdI]), line_i: n1I, line_p: n1, slope, invalid: rs, structure_i: rsI, structure: rs, extreme: hd, height,
    end_i: rsI, window: defaultWindow(ctx, right), quality: pyRound(100 * (0.3 * sSym + 0.25 * sTime + 0.25 * sHead + 0.2 * sNeck), 2),
    anchors: [[lsI, ls], [n1I, n1], [hdI, hd], [n2I, n2], [rsI, rs]],
  });
};

function peaksMatch(zz: Pivot[], ctx: MatchContext, count: 2 | 3): Candidate | null {
  const need = 2 * count - 1;
  if (zz.length < need || zz[zz.length - 1][0] !== 1) return null;
  const pts = zz.slice(-need);
  const want = count === 2 ? "1,-1,1" : "1,-1,1,-1,1";
  if (pts.map((q) => q[0]).join(",") !== want) return null;
  const peaks = pts.filter((q) => q[0] === 1).map((q) => [q[1], q[2]] as [number, number]);
  const troughs = pts.filter((q) => q[0] === -1).map((q) => [q[1], q[2]] as [number, number]);
  const firstI = peaks[0][0];
  const lastI = peaks[peaks.length - 1][0];
  if (lastI - firstI > p(ctx, "max_pattern_bars")) return null;
  let slope: number;
  let lineI: number;
  let lineP: number;
  if (count === 2) {
    [slope, lineI, lineP] = [0, troughs[0][0], troughs[0][1]];
  } else {
    const [[i0, p0], [i1, p1]] = troughs;
    [slope, lineI, lineP] = [(p1 - p0) / Math.max(1, i1 - i0), i0, p0];
  }
  let [topI, top] = peaks[0];
  for (const [i, v] of peaks) if (v > top) [topI, top] = [i, v];
  const height = top - (lineP + slope * (topI - lineI));
  if (!atrOk(ctx, topI, height)) return null;
  if (peaks.some(([i, v]) => v - (lineP + slope * (i - lineI)) < 0.5 * height)) return null;
  const spread = (Math.max(...peaks.map((q) => q[1])) - Math.min(...peaks.map((q) => q[1]))) / height;
  const peakTolerance = Number(p(ctx, "peak_tolerance"));
  if (spread > peakTolerance) return null;
  let neckDrift = 0;
  if (count === 3) {
    neckDrift = Math.abs(troughs[1][1] - troughs[0][1]) / height;
    if (neckDrift > p(ctx, "max_neck_slope")) return null;
  }
  const spans = count === 3 ? peaks.slice(1).map((b, k) => b[0] - peaks[k][0]) : [troughs[0][0] - firstI, lastI - troughs[0][0]];
  const ratio = Math.max(...spans) / Math.max(1, Math.min(...spans));
  const timeSymmetry = Number(p(ctx, "time_symmetry"));
  if (timeSymmetry > 1 && ratio > timeSymmetry) return null;
  if (!trendInto(ctx, firstI, lastI - firstI, lineP + slope * (firstI - lineI), height, true)) return null;
  const sSym = 1 - Math.min(1, spread / Math.max(1e-9, peakTolerance));
  const sTime = timeSymmetry > 1 ? 1 - Math.min(1, Math.log(ratio) / Math.log(timeSymmetry)) : 1;
  const sSize = Math.min(1, height / (ctx.atr[topI] * 2 * Math.max(0.5, Number(p(ctx, "min_height_atr")))));
  const sNeck = count === 3 ? 1 - Math.min(1, neckDrift / Math.max(1e-9, Number(p(ctx, "max_neck_slope", 1)))) : 1;
  const q = 0.4 * sSym + 0.25 * sTime + 0.2 * sSize + 0.15 * sNeck;
  const last = peaks[peaks.length - 1];
  return candidate({
    key: JSON.stringify([peaks[0][0], troughs[0][0]]), line_i: lineI, line_p: lineP, slope, invalid: last[1], structure_i: last[0],
    structure: last[1], extreme: top, height, end_i: lastI, window: defaultWindow(ctx, lastI - troughs[troughs.length - 1][0]),
    quality: pyRound(100 * q, 2), anchors: pts.map((q2) => [q2[1], q2[2]]),
  });
}

function twoLine(zz: Pivot[], ctx: MatchContext, family: "RECTANGLE" | "TRIANGLE" | "WEDGE" | "CHANNEL" | "FLAG"): Candidate | null {
  const touches = Math.max(2, Math.trunc(Number(p(ctx, "touches", 2))));
  const need = 2 * touches;
  if (zz.length < need) return null;
  const pts = zz.slice(-need);
  const highs = pts.filter((q) => q[0] === 1).map((q) => [q[1], q[2]] as [number, number]);
  const lows = pts.filter((q) => q[0] === -1).map((q) => [q[1], q[2]] as [number, number]);
  if (highs.length !== touches || lows.length !== touches) return null;
  const firstI = pts[0][1];
  const lastI = pts[pts.length - 1][1];
  const span = lastI - firstI;
  if (span <= 0 || span > p(ctx, "max_pattern_bars")) return null;
  const [su, bu] = fitLine(highs);
  const [sl, bl] = fitLine(lows);
  const upper = (x: number) => su * x + bu;
  const lower = (x: number) => sl * x + bl;
  const h0 = upper(firstI) - lower(firstI);
  const h1 = upper(lastI) - lower(lastI);
  if (h0 <= 0 || h1 <= 0) return null;
  const height = Math.max(h0, h1);
  if (!atrOk(ctx, lastI, height)) return null;
  const tol = Number(p(ctx, "line_tolerance")) * height;
  const resid = Math.max(...highs.map(([i, v]) => Math.abs(v - upper(i))), ...lows.map(([i, v]) => Math.abs(v - lower(i))));
  if (resid > tol) return null;
  for (let x = firstI; x <= lastI; x++) {
    if (ctx.close[x] > upper(x) + tol || ctx.close[x] < lower(x) - tol) return null; // broke out while forming
  }

  const flat = Number(p(ctx, "flat_tolerance"));
  const nu = (su * span) / height;
  const nl = (sl * span) / height;
  const upFlat = Math.abs(nu) <= flat;
  const lowFlat = Math.abs(nl) <= flat;
  const converge = h0 > 0 ? 1 - h1 / h0 : 0;
  const minConv = Number(p(ctx, "min_convergence", 0.3));
  let apex: number | null = null;
  if (su !== sl) {
    const x = (bl - bu) / (su - sl);
    apex = x > lastI ? Math.floor(x) : null;
  }

  let shape: string;
  let sShape: number;
  let reversal: boolean;
  if (family === "RECTANGLE") {
    if (!(upFlat && lowFlat)) return null;
    shape = "RECTANGLE";
    sShape = 1 - Math.min(1, Math.max(Math.abs(nu), Math.abs(nl)) / Math.max(1e-9, flat));
    reversal = false;
  } else if (family === "TRIANGLE") {
    if (converge < minConv || (upFlat && lowFlat)) return null;
    if (upFlat && nl > flat) shape = ctx.mirrored ? "DESCENDING" : "ASCENDING";
    else if (lowFlat && nu < -flat) shape = ctx.mirrored ? "ASCENDING" : "DESCENDING";
    else if (nu < -flat && nl > flat) shape = "SYMMETRIC";
    else return null;
    const want = String(p(ctx, "shape", "ANY")).toUpperCase();
    if (want !== "ANY" && want !== shape) return null;
    sShape = Math.min(1, converge / Math.max(1e-9, 2 * minConv));
    reversal = false;
  } else if (family === "WEDGE") {
    if (!(nu > flat && nl > flat && converge >= minConv)) return null;
    shape = ctx.mirrored ? "FALLING" : "RISING";
    sShape = Math.min(1, converge / Math.max(1e-9, 2 * minConv));
    reversal = true;
  } else if (family === "CHANNEL") {
    const maxDiv = Number(p(ctx, "max_divergence", 0.4));
    if (!(nu > flat && nl > flat)) return null;
    const slopeDiff = Math.abs(nu - nl);
    if (slopeDiff > maxDiv || converge >= minConv) return null;
    shape = ctx.mirrored ? "DESCENDING" : "ASCENDING";
    sShape = 1 - Math.min(1, slopeDiff / Math.max(1e-9, maxDiv));
    reversal = true;
  } else {
    const flagMax = Math.trunc(Number(p(ctx, "flag_max_bars", 35)));
    if (span > flagMax) return null;
    if (!(nu >= -flat && nl >= -flat)) return null;
    shape = ctx.mirrored ? "BULL" : "BEAR";
    sShape = 1 - Math.min(1, span / Math.max(1, flagMax));
    reversal = false;
  }

  const ref = reversal ? lower(firstI) : upper(firstI);
  if (!trendInto(ctx, firstI, span, ref, height, reversal)) return null;
  const sFit = touches > 2 ? 1 - Math.min(1, resid / Math.max(1e-9, tol)) : 1;
  const sSize = Math.min(1, height / (ctx.atr[lastI] * 2 * Math.max(0.5, Number(p(ctx, "min_height_atr")))));
  const q = 0.4 * sShape + 0.3 * sFit + 0.3 * sSize;
  const [hiI, hiP] = highs[highs.length - 1];
  return candidate({
    key: JSON.stringify([family, firstI, touches]), line_i: lastI, line_p: lower(lastI), slope: sl, invalid: hiP, structure_i: hiI,
    structure: hiP, extreme: Math.max(...highs.map((h) => h[1])), height, end_i: lastI, window: defaultWindow(ctx, Math.floor(span / 2)),
    expires_cap: family !== "RECTANGLE" ? apex : null, quality: pyRound(100 * q, 2), shape, anchors: pts.map((q2) => [q2[1], q2[2]]),
    lines: [[firstI, upper(firstI), lastI, upper(lastI)]],
  });
}

const matchCupHandle: Matcher = (zz, _t, ctx) => {
  if (zz.length < 4 || zz[zz.length - 1][0] !== 1) return null;
  const [[k1, aI, a], [k2, cI, c], [k3, bI, b], [k4, dI, d]] = zz.slice(-4);
  if (`${k1},${k2},${k3},${k4}` !== "-1,1,-1,1") return null;
  const width = bI - aI;
  if (width < Math.trunc(Number(p(ctx, "min_cup_bars"))) || dI - aI > p(ctx, "max_pattern_bars")) return null;
  const depth = c - Math.max(a, b);
  if (!atrOk(ctx, cI, depth)) return null;
  const lipTolerance = Number(p(ctx, "lip_tolerance"));
  const lips = Math.abs(a - b) / depth;
  if (lips > lipTolerance) return null;
  const handle = (d - b) / depth;
  const maxHandle = Number(p(ctx, "max_handle_retrace"));
  if (handle <= 0 || handle > maxHandle || dI - bI > Number(p(ctx, "max_handle_ratio")) * width) return null;
  // A rounded cup spends time near its extreme; a V does not
  const seg = ctx.high.slice(aI, bI + 1);
  const roundFrac = seg.length ? seg.filter((v) => v >= c - depth / 3).length / seg.length : 0;
  const minRound = Number(p(ctx, "min_roundness"));
  if (roundFrac < minRound) return null;
  if (!trendInto(ctx, aI, width, a, depth, false)) return null;
  const sLips = 1 - Math.min(1, lips / Math.max(1e-9, lipTolerance));
  const sRound = Math.min(1, roundFrac / Math.max(1e-9, 2 * minRound));
  const sHandle = 1 - Math.min(1, handle / Math.max(1e-9, maxHandle));
  const q = 0.35 * sRound + 0.35 * sLips + 0.3 * sHandle;
  return candidate({
    key: JSON.stringify([aI, cI]), line_i: bI, line_p: b, slope: 0, invalid: d, structure_i: dI, structure: d, extreme: c, height: depth,
    end_i: dI, window: defaultWindow(ctx, Math.max(dI - bI, Math.floor(width / 4))), quality: pyRound(100 * q, 2), shape: "CUP",
    anchors: [[aI, a], [cI, c], [bI, b], [dI, d]],
  });
};

export const MATCHERS: Record<string, Matcher> = {
  head_shoulders: matchHeadShoulders,
  double: (zz, _t, ctx) => peaksMatch(zz, ctx, 2),
  triple: (zz, _t, ctx) => peaksMatch(zz, ctx, 3),
  rectangle: (zz, _t, ctx) => twoLine(zz, ctx, "RECTANGLE"),
  triangle: (zz, _t, ctx) => twoLine(zz, ctx, "TRIANGLE"),
  wedge: (zz, _t, ctx) => twoLine(zz, ctx, "WEDGE"),
  channel: (zz, _t, ctx) => twoLine(zz, ctx, "CHANNEL"),
  flag: (zz, _t, ctx) => twoLine(zz, ctx, "FLAG"),
  cup_handle: matchCupHandle,
};
export const PATTERN_KEYS = Object.keys(MATCHERS);

const COMMON_DEFAULTS: Record<string, any> = {
  max_pattern_bars: 120, min_height_atr: 2.0, prior_trend: 0.0, breakout_buffer_atr: 0.0, max_breakout_bars: 0, max_extension: 0.5,
  retest_bars: 10, retest_tolerance: 0.25, stop_at: "STRUCTURE", target_mult: 1.0,
};
const PATTERN_DEFAULTS: Record<string, Record<string, any>> = {
  head_shoulders: { shoulder_tolerance: 0.35, time_symmetry: 2.5, min_head_excess: 0.15, max_neck_slope: 0.5 },
  double: { peak_tolerance: 0.15, time_symmetry: 3.0 },
  triple: { peak_tolerance: 0.2, time_symmetry: 2.5, max_neck_slope: 0.5 },
  rectangle: { touches: 2, line_tolerance: 0.15, flat_tolerance: 0.2, min_height_atr: 1.5 },
  triangle: { touches: 3, line_tolerance: 0.15, flat_tolerance: 0.2, min_convergence: 0.3, shape: "ANY" },
  wedge: { touches: 3, line_tolerance: 0.15, flat_tolerance: 0.2, min_convergence: 0.3 },
  channel: { touches: 2, line_tolerance: 0.2, flat_tolerance: 0.15, max_divergence: 0.4 },
  flag: { touches: 2, line_tolerance: 0.2, flat_tolerance: 0.15, flag_max_bars: 35 },
  cup_handle: { min_cup_bars: 20, lip_tolerance: 0.2, max_handle_retrace: 0.5, max_handle_ratio: 0.5, min_roundness: 0.4, max_pattern_bars: 250 },
};
const MIN_PIVOTS: Record<string, number> = { head_shoulders: 5, double: 3, triple: 5, rectangle: 4, triangle: 4, wedge: 4, channel: 4, flag: 4, cup_handle: 4 };

export interface PatternEvent {
  bar: number;
  kind: "breakout" | "retest";
  pattern: string;
  shape: string;
  side: "bull" | "bear";
  quality: number;
  level: number;
  stop: number;
  target: number;
  anchors: [number, number][];
  breakout_line: [number, number, number, number];
  lines: [number, number, number, number][];
}

/** Breakout and retest events of one pattern, both sides, in real prices. */
export function detectChartPatternEvents(bars: Bar[], pattern: string, swingLength = 5, atrPeriod = 14): { bear: PatternEvent[]; bull: PatternEvent[] } {
  if (!(pattern in MATCHERS)) throw new Error(`Unknown chart pattern '${pattern}'; one of ${PATTERN_KEYS.join(", ")}.`);
  const params = { ...COMMON_DEFAULTS, ...(PATTERN_DEFAULTS[pattern] || {}) };
  const L = Math.max(1, Math.trunc(swingLength));
  const out = { bear: [] as PatternEvent[], bull: [] as PatternEvent[] };
  if (bars.length < MIN_PIVOTS[pattern] * L + 5) return out;
  const high = bars.map((b) => b.high);
  const low = bars.map((b) => b.low);
  const close = bars.map((b) => b.close);
  const open = bars.map((b) => b.open);
  const atr = atrSeries(high, low, close, atrPeriod);
  const volOk = new Array<boolean>(bars.length).fill(true);
  const history = Math.max(12, 2 * Math.trunc(Number(params.touches || 2)) + 2);
  for (const [side, sign, arrays] of [
    ["bear", 1, [high, low, close, open]],
    ["bull", -1, [low.map((v) => -v), high.map((v) => -v), close.map((v) => -v), open.map((v) => -v)]],
  ] as const) {
    const events: ScanEvent[] = [];
    scan(arrays[0], arrays[1], arrays[2], arrays[3], atr, volOk, MATCHERS[pattern], { swingLength: L, mirrored: sign < 0, history, events, params });
    out[side] = events.map((e) => realEvent(e, sign, pattern));
  }
  return out;
}

function realEvent(e: ScanEvent, sign: number, pattern: string): PatternEvent {
  const c = e.c;
  const [ln, sl, tg] = e.levels;
  const patternEnd = c.anchors.length ? c.anchors[c.anchors.length - 1][0] : c.line_i;
  const breakBar = Math.min(e.bar, patternEnd + 12);
  const startI = c.anchors.length ? c.anchors[0][0] : c.line_i;
  return {
    bar: e.bar, kind: e.kind, pattern, shape: c.shape, side: sign < 0 ? "bull" : "bear", quality: c.quality,
    level: sign * ln, stop: sign * sl, target: sign * tg, anchors: c.anchors.map(([i, v]) => [i, sign * v]),
    breakout_line: [startI, sign * lineAt(c, startI), breakBar, sign * lineAt(c, breakBar)],
    lines: c.lines.map(([i0, p0, i1, p1]) => [i0, sign * p0, i1, sign * p1]),
  };
}

// Chart overlay -------------------------------------------------------------------------------

export const PATTERN_NAMES: Record<string, [string, string]> = {
  head_shoulders: ["Inverse H&S", "H&S top"],
  double: ["Double bottom", "Double top"],
  triple: ["Triple bottom", "Triple top"],
  rectangle: ["Range breakout", "Range breakdown"],
  triangle: ["Triangle breakout", "Triangle breakdown"],
  wedge: ["Falling wedge", "Rising wedge"],
  channel: ["Descending channel breakout", "Ascending channel breakdown"],
  flag: ["Bull flag breakout", "Bear flag breakdown"],
  cup_handle: ["Cup & handle", "Inverted cup & handle"],
};

export const SIGNAL_MIN_RISK_ATR = 1.0;
export const SIGNAL_MAX_COST_R = 0.2;
const SIGNAL_LOOKBACK_BARS = 120;

/**
 * (entry, stop, target) for a pattern signal on a bar that closed at `close`, with the reason
 * there is no trade and the round-trip cost as a share of the risk (edge's signal_levels_checked).
 */
export function signalLevelsChecked(
  bull: boolean, close: number, stop: number, target: number, atr: number, costPct: number, maxCostR: number | null = null,
): [[number, number, number] | null, string, number | null] {
  if (!(Number.isFinite(close) && Number.isFinite(stop) && Number.isFinite(target) && Number.isFinite(atr)) || atr <= 0 || close <= 0) {
    return [null, "Not enough bars for the ATR yet.", null];
  }
  const sign = bull ? 1 : -1;
  const entry = close;
  if ((target - entry) * sign <= 0) return [null, "Price reached the target on the breakout bar itself.", null];
  if ((entry - stop) * sign < SIGNAL_MIN_RISK_ATR * atr) stop = entry - sign * SIGNAL_MIN_RISK_ATR * atr;
  const risk = (entry - stop) * sign;
  const costR = (((2 * costPct) / 100) * entry) / risk;
  const limit = maxCostR === null ? SIGNAL_MAX_COST_R : maxCostR;
  if (costR > limit) {
    return [null, `Stop too tight for fees: a round trip at ${pyG(costPct)}% a side would cost ${pyFixed(costR, 2)}R (max ${pyG(limit)}R).`, costR];
  }
  if (target <= 0) return [null, "The target would be below zero.", costR];
  return [[entry, stop, target], "", costR];
}

/** 1m bars inside [t0, t1), or null when not known: resolves a bar that touched both levels. */
export type IntrabarLookup = (t0: number, t1: number) => Bar[] | null;

function intrabarBounds(times: number[], k: number): [number, number] | null {
  if (k < 0 || k >= times.length || !Number.isFinite(times[k])) return null;
  const start = times[k];
  if (k + 1 < times.length && Number.isFinite(times[k + 1]) && times[k + 1] > start) return [start, times[k + 1]];
  if (k > 0 && Number.isFinite(times[k - 1]) && start > times[k - 1]) return [start, start + (start - times[k - 1])];
  return [start, start + 300];
}

/**
 * Walk the bars after `barIdx`: 'TARGET_HIT' or 'STOPPED', whichever came first, or null while
 * neither has been touched. A bar touching both is settled from its 1m bars when `intrabar`
 * knows them, else counted as a stop.
 */
export function resolveChronologicalOutcome(bars: Bar[], barIdx: number, isBull: boolean, stop: number, target: number, intrabar?: IntrabarLookup | null): string | null {
  if (barIdx < 0 || barIdx >= bars.length - 1) return null;
  const verdict = (o: number | null, h: number, l: number): string | null => {
    if (o !== null && Number.isFinite(o)) {
      if ((isBull && o <= stop) || (!isBull && o >= stop)) return "STOPPED";
      if ((isBull && o >= target) || (!isBull && o <= target)) return "TARGET_HIT";
    }
    const hitSl = isBull ? Number.isFinite(l) && l <= stop : Number.isFinite(h) && h >= stop;
    const hitTp = isBull ? Number.isFinite(h) && h >= target : Number.isFinite(l) && l <= target;
    if (hitSl && hitTp) return "BOTH";
    if (hitSl) return "STOPPED";
    if (hitTp) return "TARGET_HIT";
    return null;
  };
  const times = bars.map((b) => b.time);
  for (let k = barIdx + 1; k < bars.length; k++) {
    const v = verdict(bars[k].open, bars[k].high, bars[k].low);
    if (v === null) continue;
    if (v === "BOTH") {
      const bounds = intrabar ? intrabarBounds(times, k) : null;
      const subs = bounds ? intrabar!(bounds[0], bounds[1]) : null;
      for (const s of [...(subs || [])].sort((a, b) => a.time - b.time)) {
        if (s.time < bounds![0] || s.time >= bounds![1]) continue;
        const sv = verdict(s.open, s.high, s.low);
        if (sv === "BOTH") return "STOPPED";
        if (sv === "STOPPED" || sv === "TARGET_HIT") return sv;
      }
      return "STOPPED";
    }
    return v;
  }
  return null;
}

/** The 1m bars of a list, as an IntrabarLookup. */
export function intrabarFrom(minutes: Bar[]): IntrabarLookup {
  return (t0, t1) => minutes.filter((b) => b.time >= t0 && b.time < t1);
}

export interface PatternOptions {
  swingLength?: number;
  maxItems?: number;
  canonicalId?: string;
  costPct: number;
  maxCostR?: number | null;
  intrabar?: IntrabarLookup | null;
  /** Return every trade triggered on the last candle, without ranking limits. */
  latestSignalsOnly?: boolean;
}

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase());

/** Every pattern event of the frame, newest first, as the chart draws them (with `bar`). */
export function patternItems(bars: Bar[], patterns: string[] | null = null, swingLength = 5): Record<string, any>[] {
  const chosen = (patterns && patterns.length ? patterns : PATTERN_KEYS).filter((k) => k in MATCHERS);
  const n = bars.length;
  const at = (i: number) => (i >= 0 && i < n && Number.isFinite(bars[i].time) ? bars[i].time : null);
  const point = (i: number, price: number) => {
    const t = at(Math.trunc(i));
    return t !== null && Number.isFinite(price) ? { time: t, price: pyRound(price, 6) } : null;
  };
  const items: Record<string, any>[] = [];
  for (const pattern of chosen) {
    const events = detectChartPatternEvents(bars, pattern, swingLength);
    for (const side of ["bear", "bull"] as const) {
      for (const e of events[side]) {
        const [bullName, bearName] = PATTERN_NAMES[pattern];
        let name = side === "bull" ? bullName : bearName;
        if (pattern === "triangle" && e.shape) name = `${titleCase(e.shape)} ${name.toLowerCase()}`;
        const [i0, p0, i1, p1] = e.breakout_line;
        items.push({
          pattern, side, kind: e.kind, name, shape: e.shape, quality: e.quality, time: at(e.bar), bar: e.bar,
          level: pyRound(e.level, 6), stop: pyRound(e.stop, 6), target: pyRound(e.target, 6),
          points: e.anchors.map(([i, v]) => point(i, v)).filter(Boolean),
          breakout_line: [point(i0, p0), point(i1, p1)].filter(Boolean),
          lines: e.lines.map(([a, pa, b, pb]) => [point(a, pa), point(b, pb)].filter(Boolean)),
        });
      }
    }
  }
  return items.sort((a, b) => b.bar - a.bar);
}

/**
 * The completed chart patterns of `bars` for the chart, newest first, and the breakout / retest
 * signals of the last 120 bars with their levels, status and confluence (edge's
 * build_pattern_overlay_payload). Patterns whose levels fail the signal rules are `skipped`.
 */
export function buildPatternOverlayPayload(bars: Bar[], patterns: string[] | null, opts: PatternOptions): Record<string, any> {
  const chosen = (patterns && patterns.length ? patterns : PATTERN_KEYS).filter((k) => k in MATCHERS);
  const canonicalId = opts.canonicalId ?? "";
  const n = bars.length;
  const items = patternItems(bars, chosen, opts.swingLength ?? 5);
  const patternsByBar = new Map<string, Set<string>>();
  for (const { bar, side, pattern } of items) {
    const key = `${side}|${bar}`;
    const stacked = patternsByBar.get(key) ?? new Set<string>();
    stacked.add(pattern);
    patternsByBar.set(key, stacked);
  }

  const signals: Record<string, any>[] = [];
  const skipped: Record<string, any>[] = [];
  const currentBar = n - 1;
  if (n > 0) {
    const closes = bars.map((b) => b.close);
    const atr = atrSeries(bars.map((b) => b.high), bars.map((b) => b.low), closes, 14);
    const vols = bars.map((b) => b.volume);
    const rvol = vols.some((v) => v > 0) ? relativeVolume(vols, 20) : new Array<number>(n).fill(NaN);

    for (const it of items) {
      const barIdx: number = it.bar ?? -1;
      const barsAgo = barIdx >= 0 ? currentBar - barIdx : 999;
      if (opts.latestSignalsOnly ? barsAgo !== 0 : barsAgo > SIGNAL_LOOKBACK_BARS) continue;
      const bull = it.side === "bull";
      const [levels, reason, costR] = signalLevelsChecked(bull, closes[barIdx], Number(it.stop), Number(it.target), atr[barIdx], opts.costPct, opts.maxCostR ?? null);
      if (levels === null) {
        const close = closes[barIdx];
        skipped.push({
          id: `skip_${it.pattern}_${it.side}_${it.time}`, pattern: it.name, pattern_key: it.pattern, kind: it.kind, action: bull ? "BUY" : "SELL",
          direction: bull ? "LONG" : "SHORT", quality: pyRound(Number(it.quality), 1), bars_ago: barsAgo, time: it.time, signal_time: it.time,
          close: Number.isFinite(close) ? pyRound(close, 2) : null, breakout_level: pyRound(Number(it.level), 2), stop_loss: pyRound(Number(it.stop), 2),
          tp1: pyRound(Number(it.target), 2), cost_r: costR !== null ? pyRound(costR, 2) : null, reason, source: "PATTERN",
        });
        continue;
      }
      const [entry, stop, target] = levels;
      const lvl = Number(it.level);
      const sign = bull ? 1 : -1;
      const outcome = resolveChronologicalOutcome(bars, barIdx, bull, stop, target, opts.intrabar);
      const status = outcome === "TARGET_HIT" || outcome === "STOPPED" ? outcome : barsAgo <= 15 ? "ACTIVE" : "DETECTED";
      const risk = Math.abs(entry - stop);
      const reward = Math.abs(target - entry);
      const rr = risk > 0 ? reward / risk : 0;

      // Same-side detections on this bar and the previous bar are known at confirmation.
      const stacked = [...new Set([
        ...(patternsByBar.get(`${it.side}|${barIdx}`) ?? []),
        ...(patternsByBar.get(`${it.side}|${barIdx - 1}`) ?? []),
      ])].sort();
      const stackCount = stacked.length;
      let stackBonus = stackCount >= 3 ? 20 : stackCount === 2 ? 12 : 0;
      if (stacked.includes("channel") && (stacked.includes("flag") || stacked.includes("head_shoulders"))) stackBonus += 5;
      const barRvol = barIdx >= 0 && barIdx < rvol.length && Number.isFinite(rvol[barIdx]) ? rvol[barIdx] : null;
      const rvolBonus = barRvol !== null && barRvol >= 1.8 ? 10 : barRvol !== null && barRvol >= 1.3 ? 5 : 0;
      const baseQ = Number(it.quality);
      const composite = pyRound(Math.min(100, Math.max(0, baseQ + stackBonus + rvolBonus)), 1);
      const confluences: string[] = [];
      if (stackCount >= 2) confluences.push(stacked.map((k) => PATTERN_NAMES[k][bull ? 0 : 1]).join(" + "));
      if (barRvol !== null && barRvol >= 1.3) confluences.push(`RVOL ${pyFixed(barRvol, 1)}x`);
      const reasoning = [
        `${it.name} ${it.kind} through ${pyFixed(lvl, 2)}; the bar closed at ${pyFixed(entry, 2)}`,
        `Stop loss: ${pyFixed(stop, 2)}, Target: ${pyFixed(target, 2)} (R:R 1:${pyFixed(rr, 1)})`,
        `Pattern quality: ${pyFixed(baseQ, 0)}%, Composite score: ${pyFixed(composite, 0)}/100`,
      ];
      if (stackCount >= 2) reasoning.push(`Pattern confluence (${stackCount}x): ${stacked.join(", ")}`);
      signals.push({
        id: `pat_${it.pattern}_${it.side}_${it.time}`, symbol: canonicalId, action: bull ? "BUY" : "SELL", direction: bull ? "LONG" : "SHORT",
        signal_price: pyRound(entry, 2), entry_price: pyRound(entry, 2), price: pyRound(entry, 2), breakout_level: pyRound(lvl, 2),
        stop_loss: pyRound(stop, 2), tp1: pyRound(target, 2), tp2: pyRound(entry + sign * (reward * 1.5), 2), risk_reward: `1:${pyFixed(rr, 1)}`,
        quality: pyRound(baseQ, 1), confidence_score: composite, confluence_score: composite, score_max: 100, confluence_count: stackCount,
        stacked_patterns: stacked, confluences, relative_volume: barRvol !== null ? pyRound(barRvol, 2) : null, pattern: it.name,
        pattern_key: it.pattern, kind: it.kind, bars_ago: barsAgo, time: it.time, signal_time: it.time,
        primary_reason: `${it.name} ${it.kind} through ${pyFixed(lvl, 2)}`, reasoning, status, source: "PATTERN",
      });
    }
  }

  // Active first, then newest, then highest score
  if (opts.latestSignalsOnly) return { signals };
  const ranked = signals
    .map((s, i) => [s, i] as const)
    .sort((a, b) => {
      const ka = a[0].status === "ACTIVE" ? 0 : 1;
      const kb = b[0].status === "ACTIVE" ? 0 : 1;
      return ka - kb || Math.trunc(b[0].signal_time || 0) - Math.trunc(a[0].signal_time || 0) || Number(b[0].confidence_score || 0) - Number(a[0].confidence_score || 0) || a[1] - b[1];
    })
    .map(([s]) => s)
    .slice(0, 15);
  skipped.sort((a, b) => Math.trunc(b.signal_time || 0) - Math.trunc(a.signal_time || 0));

  return {
    patterns: items.slice(0, opts.maxItems ?? 60).map((it) => {
      const rest = { ...it };
      delete rest.bar;
      return rest;
    }),
    detected: items.length,
    kinds: chosen,
    signals: ranked,
    latest_signal: ranked.length ? ranked[0] : null,
    skipped: skipped.slice(0, 15),
  };
}

/**
 * How every pattern of the frame went as a trade, each on its own: its signal levels (or none),
 * then target or stop first. A bar touching both counts as a stop. For the backtested win rates.
 */
export function patternTradeOutcomes(bars: Bar[], costPct: number, maxCostR: number | null): { pattern: string; outcome: string | null }[] {
  const closes = bars.map((b) => b.close);
  const atr = atrSeries(bars.map((b) => b.high), bars.map((b) => b.low), closes, 14);
  const out: { pattern: string; outcome: string | null }[] = [];
  for (const it of patternItems(bars)) {
    const bull = it.side === "bull";
    const [levels] = signalLevelsChecked(bull, closes[it.bar], Number(it.stop), Number(it.target), atr[it.bar], costPct, maxCostR);
    if (levels === null) continue;
    out.push({ pattern: it.pattern, outcome: resolveChronologicalOutcome(bars, it.bar, bull, levels[1], levels[2]) });
  }
  return out;
}
