/**
 * The classical chart patterns the catalogue lists beyond chartPatterns.ts's nine families
 * (Phase C2 of docs/plans/gochart-trader-tools.md). Each rule is written for the bearish form on
 * the engine's scanned chart (patternScan.ts); the bullish form is the same rule mirrored.
 *
 * The textbooks (Bulkowski, Edwards and Magee) describe these by eye, so each needed a concrete
 * rule; the rule is summarised above its detector. Heights are in ATRs so the rules work on any
 * timeframe and price. Unless a detector says otherwise a pattern trades the first close through
 * its breakout line, with the stop at the pattern's last swing and the target its height beyond.
 *
 * Adam and Eve double tops are not a detector here: they name the shapes of the double tops and
 * bottoms chartPatterns.ts already finds (adamEveHits), and trade as those.
 */
import { detectChartPatternEvents, fitLine } from "./chartPatterns";
import type { Bar } from "./core";
import {
  atrAt, cameFromBelow, closesInside, fireNow, lineBreak, pct, tail,
  type Detector, type Hit, type Pending, type Pivot, type Seg,
} from "./patternScan";

const pts = (s: Pivot[]): [number, number][] => s.map((q) => [q[1], q[2]]);

/** (a, b, c, r²) of the least-squares parabola y = a·x² + b·x + c, or null. */
export function quadFit(xs: number[], ys: number[]): [number, number, number, number] | null {
  const n = xs.length;
  if (n < 5) return null;
  let s1 = 0, s2 = 0, s3 = 0, s4 = 0, sy = 0, sxy = 0, sx2y = 0;
  for (let i = 0; i < n; i++) {
    const x = xs[i];
    const y = ys[i];
    const x2 = x * x;
    s1 += x; s2 += x2; s3 += x2 * x; s4 += x2 * x2; sy += y; sxy += x * y; sx2y += x2 * y;
  }
  // Normal equations [s4 s3 s2; s3 s2 s1; s2 s1 n]·[a b c] = [sx2y sxy sy], by Cramer's rule
  const det = (m: number[]) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  const M = [s4, s3, s2, s3, s2, s1, s2, s1, n];
  const D = det(M);
  if (!Number.isFinite(D) || Math.abs(D) < 1e-12) return null;
  const a = det([sx2y, s3, s2, sxy, s2, s1, sy, s1, n]) / D;
  const b = det([s4, sx2y, s2, s3, sxy, s1, s2, sy, n]) / D;
  const c = det([s4, s3, sx2y, s3, s2, sxy, s2, s1, sy]) / D;
  const mean = sy / n;
  let ssr = 0;
  let sst = 0;
  for (let i = 0; i < n; i++) {
    const f = a * xs[i] * xs[i] + b * xs[i] + c;
    ssr += (ys[i] - f) ** 2;
    sst += (ys[i] - mean) ** 2;
  }
  return [a, b, c, sst > 0 ? 1 - ssr / sst : 0];
}

/**
 * Rounding top: low, dome, low. The lips are within a quarter of the depth, the dome is at least
 * 20 bars wide, its bar midpoints fit a downward parabola (r² ≥ 0.75) peaking in the middle 40%,
 * and price spends a quarter of the time in the dome's top third (a V does not). Price came up
 * into it. Breaks below the right lip; stop half the depth above it.
 */
const rounding: Detector = {
  key: "rounding",
  onPivot: (zz, _t, ctx) => {
    const s = tail(zz, "-1,1,-1");
    if (!s) return null;
    const [[, aI, a], [, cI, c], [, bI, b]] = s;
    const width = bI - aI;
    if (width < Math.max(20, 4 * ctx.L) || width > 250) return null;
    const depth = c - Math.max(a, b);
    if (!(depth >= 2 * atrAt(ctx, cI))) return null;
    const lips = Math.abs(a - b) / depth;
    if (lips > 0.25) return null;
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = aI; i <= bI; i++) {
      xs.push((i - aI) / width);
      ys.push((ctx.high[i] + ctx.low[i]) / 2);
    }
    const fit = quadFit(xs, ys);
    if (!fit) return null;
    const [qa, qb, , r2] = fit;
    if (qa >= 0 || r2 < 0.75) return null;
    const vertex = -qb / (2 * qa);
    if (vertex < 0.3 || vertex > 0.7) return null;
    let near = 0;
    for (let i = aI; i <= bI; i++) if (ctx.high[i] >= c - depth / 3) near += 1;
    if (near / (width + 1) < 0.25) return null;
    if (!cameFromBelow(ctx, aI, width, a, 0.5 * depth)) return null;
    const dome: [number, number][] = [[aI, a]];
    for (let k = 1; k < 6; k++) {
      const i = aI + Math.round((k * width) / 6);
      dome.push([i, ctx.high[i]]);
    }
    dome.push([bI, b]);
    const q = 0.4 * Math.min(1, (r2 - 0.75) / 0.2) + 0.3 * (1 - lips / 0.25) + 0.3 * (1 - Math.abs(vertex - 0.5) / 0.2);
    return lineBreak(ctx, {
      id: `${aI}`, pattern: "rounding", shape: "DOME", quality: pct(q), lineI: bI, lineP: b, slope: 0, height: depth, invalid: c,
      stop: b + 0.5 * depth, expires: bI + Math.max(2 * ctx.L, Math.floor(width / 2)), anchors: dome, startI: aI,
    });
  },
};

/**
 * Inverted V top: a straight run up of at least 5 ATR at 0.5 ATR a bar or faster (3–30 bars, no
 * pullback deeper than 30% of it), then a fall through the run's midpoint within as many bars as
 * the run took. Stop at the peak, target the run's start.
 */
const vReversal: Detector = {
  key: "v_reversal",
  onPivot: (zz, _t, ctx) => {
    const s = tail(zz, "-1,1");
    if (!s) return null;
    const [[, aI, a], [, cI, c]] = s;
    const bars = cI - aI;
    const move = c - a;
    const at = atrAt(ctx, cI);
    if (bars < 3 || bars > 30 || !(move >= 5 * at) || move / bars < 0.5 * at) return null;
    let peak = -Infinity;
    let dd = 0;
    for (let i = aI; i <= cI; i++) {
      peak = Math.max(peak, ctx.high[i]);
      if (i > aI) dd = Math.max(dd, peak - ctx.low[i]);
    }
    if (dd > 0.3 * move) return null;
    const q = 0.5 * Math.min(1, move / bars / (1.5 * at)) + 0.5 * (1 - dd / (0.3 * move));
    return lineBreak(ctx, {
      id: `${aI}`, pattern: "v_reversal", shape: "V", quality: pct(q), lineI: cI, lineP: c - 0.5 * move, slope: 0, height: 0.5 * move,
      invalid: c, stop: c, target: () => a, expires: cI + bars, anchors: pts(s), startI: cI,
    });
  },
};

/**
 * Diamond top: six swings that first widen (higher high, lower low) and then narrow (lower high,
 * higher low). The outer swings span 30–80% of the height (2 ATR or more), and each half is at
 * most twice as long as the other. Breaks below the line through
 * the last two lows; stop at the last high. A top when price rose into it, else a formation.
 */
const diamond: Detector = {
  key: "diamond",
  onPivot: (zz, _t, ctx) => {
    const s = tail(zz, "1,-1,1,-1,1,-1");
    if (!s) return null;
    const [[, h1I, h1], [, l1I, l1], [, h2I, h2], [, l2I, l2], [, h3I, h3], [, l3I, l3]] = s;
    if (!(h2 > h1 && l2 < l1 && h3 < h2 && l3 > l2 && h3 > l3)) return null;
    const height = h2 - l2;
    if (!(height >= 2 * atrAt(ctx, h2I)) || l3I - h1I > 200) return null;
    if (h1 - l1 > 0.8 * height || h3 - l3 > 0.8 * height || h1 - l1 < 0.3 * height || h3 - l3 < 0.3 * height) return null;
    const left = Math.max(h2I, l2I) - h1I;
    const right = l3I - Math.min(h2I, l2I);
    const ratio = Math.max(left, right) / Math.max(1, Math.min(left, right));
    if (ratio > 2) return null;
    const slope = (l3 - l2) / Math.max(1, l3I - l2I);
    const shape = cameFromBelow(ctx, h1I, l3I - h1I, l1, 0.5 * height) ? "REVERSAL" : "FORMATION";
    const q = 0.5 * (1 - Math.log(ratio) / Math.log(2)) + 0.25 * (1 - (h1 - l1) / height) + 0.25 * (1 - (h3 - l3) / height);
    return lineBreak(ctx, {
      id: `${h1I}`, pattern: "diamond", shape, quality: pct(q), lineI: l3I, lineP: l3, slope, height, invalid: h3, stop: h3,
      expires: l3I + Math.max(2 * ctx.L, l3I - l2I), anchors: pts(s), startI: l2I,
      lines: [[h1I, h1, h2I, h2], [h2I, h2, h3I, h3], [l1I, l1, l2I, l2]],
    });
  },
};

/**
 * Island top: a gap up, up to 20 bars that never fill it, then a gap down below every one of
 * them. Fires on the gap-down bar; stop at the island's high, target its height below. Needs a
 * market that gaps (metals over the weekend, not 24/7 crypto).
 */
const island: Detector = {
  key: "island",
  onBar: (t, _zz, ctx) => {
    if (t < 2) return null;
    let minLow = Infinity;
    let maxHigh = -Infinity;
    for (let g = t - 1; g >= Math.max(1, t - 20); g--) {
      minLow = Math.min(minLow, ctx.low[g]);
      maxHigh = Math.max(maxHigh, ctx.high[g]);
      if (!(ctx.high[t] < minLow)) return null; // the gap down must clear the whole island
      if (ctx.low[g] > ctx.high[g - 1] && minLow > ctx.high[g - 1]) {
        const gaps = Math.min(ctx.low[g] - ctx.high[g - 1], minLow - ctx.high[t]);
        const q = Math.min(1, gaps / (0.5 * (atrAt(ctx, t) || gaps)));
        return fireNow(t, {
          id: `${g}`, pattern: "island", shape: "ISLAND", quality: pct(q), lines: [],
          anchors: [[g - 1, ctx.high[g - 1]], [g, ctx.low[g]], [t - 1, ctx.low[t - 1]], [t, ctx.high[t]]],
        }, { level: minLow, stop: maxHigh, target: minLow - (maxHigh - minLow), breakout: [g, minLow, t, minLow] });
      }
    }
    return null;
  },
};

/**
 * Bump and run reversal top: a rising lead-in line through two lows, then a bump at least twice
 * the lead-in's height above the line (and 3 ATR), rising at least twice as steeply. Sells the
 * break of the lead-in line; stop at the bump's midpoint, target half the bump below the line.
 */
const bumpRun: Detector = {
  key: "bump_run",
  onPivot: (zz, _t, ctx) => {
    for (const kinds of ["-1,1,-1,1", "-1,1,-1,1,-1,1"]) {
      const s = tail(zz, kinds);
      if (!s) continue;
      const [[, l1I, l1], [, h1I, h1], [, l2I, l2]] = s;
      const [, hbI, hb] = s[s.length - 1];
      const slope = (l2 - l1) / Math.max(1, l2I - l1I);
      if (slope <= 0 || hbI - l1I > 300) continue;
      const line = (x: number) => l1 + slope * (x - l1I);
      const lead = h1 - line(h1I);
      const bump = hb - line(hbI);
      if (lead <= 0 || bump < 2 * lead || !(bump >= 3 * atrAt(ctx, hbI))) continue;
      if (s.length === 6 && (s[4][2] < line(s[4][1]) || s[3][2] >= hb)) continue;
      if ((hb - l2) / Math.max(1, hbI - l2I) < 2 * slope) continue;
      const q = 0.6 * Math.min(1, bump / (4 * lead)) + 0.4 * Math.min(1, (hb - l2) / Math.max(1, hbI - l2I) / (4 * slope));
      return lineBreak(ctx, {
        id: `${l1I}`, pattern: "bump_run", shape: "BUMP", quality: pct(q), lineI: l2I, lineP: l2, slope, height: 0.5 * bump,
        invalid: hb, stop: hb - 0.5 * bump, expires: hbI + Math.max(2 * ctx.L, hbI - l2I), anchors: pts(s), startI: l1I,
      });
    }
    return null;
  },
};

/**
 * Broadening patterns: three highs and two lows whose lines diverge (the range at the last high
 * at least 1.3 times the first and 2 ATR, highs within 15% of their line, no close outside).
 * - broadening: highs rising, lows falling (a megaphone / expanding triangle); a top or bottom
 *   when price trended into it, else a formation.
 * - broadening_wedge: both lines rising (ascending) or both falling (descending).
 * - right_angled: one line flat (within 10% of the range over the pattern), the other widening.
 * Each trades the break of the lower line (the upper on the mirrored side); stop at the last
 * high, target the range.
 */
function diverging(family: "broadening" | "broadening_wedge" | "right_angled"): Detector {
  return {
    key: family,
    onPivot: (zz, _t, ctx) => {
      const s = tail(zz, "1,-1,1,-1,1");
      if (!s) return null;
      const highs = [s[0], s[2], s[4]].map((q) => [q[1], q[2]] as [number, number]);
      const lows = [s[1], s[3]].map((q) => [q[1], q[2]] as [number, number]);
      const firstI = s[0][1];
      const lastI = s[4][1];
      const span = lastI - firstI;
      if (span <= 0 || span > 200) return null;
      const [su, bu] = fitLine(highs);
      const [sl, bl] = fitLine(lows);
      const up = (x: number) => su * x + bu;
      const lo = (x: number) => sl * x + bl;
      const h0 = up(firstI) - lo(firstI);
      const h1 = up(lastI) - lo(lastI);
      if (h0 <= 0 || h1 < 1.3 * h0 || !(h1 >= 2 * atrAt(ctx, lastI))) return null;
      const tol = 0.15 * h1;
      const resid = Math.max(...highs.map(([i, v]) => Math.abs(v - up(i))));
      if (resid > tol || !closesInside(ctx, firstI, lastI, up, lo, tol)) return null;
      const nu = (su * span) / h1;
      const nl = (sl * span) / h1;
      const flat = 0.1;
      let shape: string;
      if (family === "broadening") {
        if (!(nu > flat && nl < -flat)) return null;
        shape = cameFromBelow(ctx, firstI, span, lo(firstI), 0.5 * h1) ? "REVERSAL" : "FORMATION";
      } else {
        let asc: boolean;
        if (family === "broadening_wedge") {
          if (nu > flat && nl > flat) asc = true;
          else if (nu < -flat && nl < -flat) asc = false;
          else return null;
        } else if (Math.abs(nl) <= flat && nu > flat) asc = true;
        else if (Math.abs(nu) <= flat && nl < -flat) asc = false;
        else return null;
        shape = asc !== ctx.mirrored ? "ASCENDING" : "DESCENDING";
      }
      const q = 0.5 * (1 - resid / tol) + 0.5 * Math.min(1, (h1 / h0 - 1.3) / 0.7);
      return lineBreak(ctx, {
        id: `${firstI}`, pattern: family, shape, quality: pct(q), lineI: lastI, lineP: lo(lastI), slope: sl, height: h1,
        invalid: s[4][2], stop: s[4][2], expires: lastI + Math.max(2 * ctx.L, Math.floor(span / 3)), anchors: pts(s), startI: firstI,
        lines: [[firstI, up(firstI), lastI, up(lastI)]],
      });
    },
  };
}

/**
 * Bearish quasimodo: a high, a low, a higher high, then a lower low (each beyond the last by 10%
 * of the first leg, which is 1.5 ATR or more). Sells the first rally back to the first high that
 * closes below it, within as many bars as the pattern took. Stop at the higher high, target the
 * lower low. A trade through the higher high first cancels it.
 */
const quasimodo: Detector = {
  key: "quasimodo",
  onPivot: (zz, _t, ctx) => {
    const s = tail(zz, "1,-1,1,-1");
    if (!s) return null;
    const [[, h1I, h1], [, , l1], [, , h2], [, l2I, l2]] = s;
    const leg = h1 - l1;
    const at = atrAt(ctx, l2I);
    if (!(leg >= 1.5 * at) || h2 - h1 < 0.1 * leg || l1 - l2 < 0.1 * leg || l2I - h1I > 150) return null;
    const q = 0.5 * Math.min(1, (h2 - h1) / (0.5 * leg)) + 0.5 * Math.min(1, (l1 - l2) / (0.5 * leg));
    const p: Pending = {
      id: `${h1I}`, pattern: "quasimodo", shape: "QM", quality: pct(q), expires: l2I + Math.max(10, l2I - h1I), anchors: pts(s), lines: [],
      check: (t) => {
        if (t <= l2I) return null;
        if (ctx.high[t] > h2) return "drop";
        if (ctx.close[t] > h1) return "drop";
        if (ctx.high[t] >= h1 - 0.1 * at) {
          return { level: h1, stop: h2, target: l2, breakout: [h1I, h1, t, h1], anchors: [...pts(s), [t, ctx.high[t]]] };
        }
        return null;
      },
    };
    return p;
  },
};

/**
 * 1-2-3 top: in an uptrend (a higher low, and the leg into point 1 at least 1.5 times the
 * pattern), point 1 is the high, point 2 the pullback low, point 3 a lower high (at least 10% of
 * the 1–2 drop lower, and a rally of 30% of it). Sells the break of point 2; stop at point 3.
 */
const oneTwoThree: Detector = {
  key: "one_two_three",
  onPivot: (zz, _t, ctx) => {
    const s = tail(zz, "-1,1,-1,1");
    if (!s) return null;
    const [[, , l0], [, h1I, h1], [, l2I, l2], [, h3I, h3]] = s;
    const height = h1 - l2;
    if (!(height >= 1.5 * atrAt(ctx, h1I)) || l2 <= l0 || h1 - l0 < 1.5 * height) return null;
    if (h3 > h1 - 0.1 * height || h3 - l2 < 0.3 * height) return null;
    const q = 0.5 * Math.min(1, (h1 - h3) / (0.5 * height)) + 0.5 * Math.min(1, (h1 - l0) / (3 * height));
    return lineBreak(ctx, {
      id: `${h1I}`, pattern: "one_two_three", shape: "123", quality: pct(q), lineI: l2I, lineP: l2, slope: 0, height, invalid: h3,
      stop: h3, expires: h3I + Math.max(2 * ctx.L, h3I - l2I), anchors: pts(s.slice(1)), startI: h1I,
    });
  },
};

/**
 * Bearish swing failure: a bar trades above a confirmed swing high that nothing had traded above
 * since (one of the last three, at most 150 bars old, and the highest of the 20 bars before it)
 * and closes back below it, in the lower half of its range. Stop at the bar's high; target the
 * last swing low below if it is at least 1R away, else 2R.
 */
const sfp: Detector = {
  key: "sfp",
  onBar: (t, zz, ctx) => {
    if (t < 1) return null;
    const highs = zz.filter((q) => q[0] === 1 && q[1] < t).slice(-3).reverse();
    for (const [, pI, pp] of highs) {
      if (t - pI > 150) continue;
      let taken = false;
      for (let i = pI + 1; i < t && !taken; i++) taken = ctx.high[i] > pp;
      if (taken) continue;
      if (!(ctx.high[t] > pp && ctx.close[t] < pp)) continue;
      const c = ctx.close[t];
      if (c > (ctx.high[t] + ctx.low[t]) / 2) continue; // no rejection
      let prominent = true;
      for (let i = Math.max(0, pI - 20); i < pI && prominent; i++) prominent = ctx.high[i] <= pp;
      if (!prominent) continue;
      const risk = Math.max(ctx.high[t] - c, atrAt(ctx, t) || 0);
      const lows = zz.filter((q) => q[0] === -1 && q[1] < t && q[2] < c);
      const swingLow = lows.length ? lows[lows.length - 1][2] : null;
      const target = swingLow !== null && c - swingLow >= risk ? swingLow : c - 2 * risk;
      const q = Math.min(1, (pp - c) / (ctx.high[t] - c || 1));
      return fireNow(t, { id: `${pI}`, pattern: "sfp", shape: "SFP", quality: pct(q), anchors: [[pI, pp], [t, ctx.high[t]]], lines: [] },
        { level: pp, stop: ctx.high[t], target, breakout: [pI, pp, t, pp] });
    }
    return null;
  },
};

/**
 * Complex head and shoulders: two shoulders a side (9 swings) or two heads (7 swings). The head(s)
 * stand 15% of the height above every shoulder, paired shoulders are within 35% of the height,
 * the neckline fitted through the lows (within 25%) slopes less than half the height, and the
 * height is 2 ATR or more. Breaks the neckline; stop at the last shoulder.
 */
const complexHs: Detector = {
  key: "complex_hs",
  onPivot: (zz, _t, ctx) => {
    for (const [kinds, shape] of [["1,-1,1,-1,1,-1,1,-1,1", "TWO_SHOULDERS"], ["1,-1,1,-1,1,-1,1", "TWO_HEADS"]] as const) {
      const s = tail(zz, kinds);
      if (!s || s[s.length - 1][1] - s[0][1] > 250) continue;
      const necks = s.filter((q) => q[0] === -1).map((q) => [q[1], q[2]] as [number, number]);
      const tops = s.filter((q) => q[0] === 1);
      const [sn, bn] = fitLine(necks);
      const neck = (x: number) => sn * x + bn;
      let heads: Pivot[];
      let shoulders: Pivot[];
      let pairs: [Pivot, Pivot][];
      if (shape === "TWO_SHOULDERS") {
        heads = [tops[2]];
        shoulders = [tops[0], tops[1], tops[3], tops[4]];
        pairs = [[tops[0], tops[4]], [tops[1], tops[3]]];
      } else {
        heads = [tops[1], tops[2]];
        shoulders = [tops[0], tops[3]];
        pairs = [[tops[0], tops[3]]];
      }
      const head = heads.reduce((a, b) => (b[2] > a[2] ? b : a));
      const height = head[2] - neck(head[1]);
      if (!(height >= 2 * atrAt(ctx, head[1]))) continue;
      const topShoulder = Math.max(...shoulders.map((q) => q[2]));
      if (heads.some((q) => q[2] - topShoulder < 0.15 * height)) continue;
      if (heads.length === 2 && Math.abs(heads[0][2] - heads[1][2]) > 0.15 * height) continue;
      if (shoulders.some((q) => q[2] - neck(q[1]) < 0.2 * height)) continue;
      if (pairs.some(([a, b]) => Math.abs(a[2] - b[2]) > 0.35 * height)) continue;
      const resid = Math.max(...necks.map(([i, v]) => Math.abs(v - neck(i))));
      if (resid > 0.25 * height) continue;
      const firstI = s[0][1];
      const last = s[s.length - 1];
      if (Math.abs(neck(last[1]) - neck(firstI)) > 0.5 * height) continue;
      if (!closesInside(ctx, firstI, last[1], () => Infinity, neck, 0.15 * height)) continue;
      const sym = Math.max(...pairs.map(([a, b]) => Math.abs(a[2] - b[2]))) / (0.35 * height);
      const q = 0.5 * (1 - sym) + 0.3 * (1 - resid / (0.25 * height)) + 0.2 * Math.min(1, (head[2] - topShoulder) / (0.5 * height));
      const lastNeck = necks[necks.length - 1];
      return lineBreak(ctx, {
        id: `${firstI}`, pattern: "complex_hs", shape, quality: pct(q), lineI: lastNeck[0], lineP: neck(lastNeck[0]), slope: sn, height,
        invalid: last[2], stop: last[2], expires: last[1] + Math.max(2 * ctx.L, last[1] - head[1]), anchors: pts(s), startI: firstI,
      });
    }
    return null;
  },
};

/**
 * High tight flag (bullish only): a pole of at least 8 ATR in at most 30 bars, then a flag that
 * gives back no more than a quarter of it in at most 20 bars. Buys the close above the pole's
 * top; stop at the flag's low, target half the pole above. (The textbook asks for a 90% gain in
 * two months, which intraday bars never show, so the pole is measured in ATRs.)
 */
const highTightFlag: Detector = {
  key: "high_tight_flag",
  sides: ["bull"],
  onPivot: (zz, _t, ctx) => {
    const s = tail(zz, "1,-1,1");
    if (!s) return null;
    const [[, aI, a], [, bI, b], [, cI, c]] = s;
    const pole = a - b;
    const at = atrAt(ctx, aI);
    if (bI - aI < 2 || bI - aI > 30 || !(pole >= 8 * at)) return null;
    const pull = c - b;
    if (pull <= 0 || pull > 0.25 * pole || cI - bI > 20) return null;
    const q = 0.5 * Math.min(1, pole / (16 * at)) + 0.5 * (1 - pull / (0.25 * pole));
    return lineBreak(ctx, {
      id: `${aI}`, pattern: "high_tight_flag", shape: "HTF", quality: pct(q), lineI: bI, lineP: b, slope: 0, height: 0.5 * pole,
      invalid: c, stop: c, expires: cI + 15, anchors: pts(s), startI: bI,
    });
  },
};

/**
 * Descending channel continuation: two lows and two highs on parallel falling lines (both drop
 * at least 20% of the channel's height over it, their slopes within 40% of each other), the
 * channel 1.5 ATR or more and entered from a higher high. Sells the break of the lower line, the
 * trend speeding up; stop at the last high. (chartPatterns.ts's channel trades the other side.)
 */
const channelContinuation: Detector = {
  key: "channel_continuation",
  onPivot: (zz, _t, ctx) => {
    const s = tail(zz, "-1,1,-1,1");
    if (!s || zz.length < 5 || zz[zz.length - 5][2] <= s[1][2]) return null;
    const [[, l1I, l1], [, h1I, h1], [, l2I, l2], [, h2I, h2]] = s;
    const su = (h2 - h1) / Math.max(1, h2I - h1I);
    const sl = (l2 - l1) / Math.max(1, l2I - l1I);
    const up = (x: number) => h1 + su * (x - h1I);
    const lo = (x: number) => l1 + sl * (x - l1I);
    const span = h2I - l1I;
    const height = up(h2I) - lo(h2I);
    const h0 = up(l1I) - lo(l1I);
    if (span <= 0 || span > 200 || height <= 0 || h0 <= 0 || !(height >= 1.5 * atrAt(ctx, h2I))) return null;
    const nu = (su * span) / height;
    const nl = (sl * span) / height;
    if (!(nu < -0.2 && nl < -0.2) || Math.abs(nu - nl) > 0.4 || h0 / height < 0.7 || h0 / height > 1.43) return null;
    if (!closesInside(ctx, l1I, h2I, up, lo, 0.15 * height)) return null;
    const q = 0.6 * (1 - Math.abs(nu - nl) / 0.4) + 0.4 * Math.min(1, -(nu + nl) / 2);
    return lineBreak(ctx, {
      id: `${l1I}`, pattern: "channel_continuation", shape: "CHANNEL", quality: pct(q), lineI: l2I, lineP: l2, slope: sl, height,
      invalid: h2, stop: h2, expires: h2I + Math.max(2 * ctx.L, Math.floor(span / 2)), anchors: pts(s), startI: l1I,
      lines: [[h1I, h1, h2I, h2]],
    });
  },
};

/**
 * Measured move down: a leg A→B of at least 3 ATR, a rally to C retracing 30–70% of it in no
 * more than twice the time, then a break below B. Stop at C, target C minus the first leg.
 */
const measuredMove: Detector = {
  key: "measured_move",
  onPivot: (zz, _t, ctx) => {
    const s = tail(zz, "1,-1,1");
    if (!s) return null;
    const [[, aI, a], [, bI, b], [, cI, c]] = s;
    const ab = a - b;
    if (!(ab >= 3 * atrAt(ctx, bI)) || bI - aI < 3) return null;
    const r = (c - b) / ab;
    if (r < 0.3 || r > 0.7 || cI - bI > 2 * (bI - aI)) return null;
    const q = 1 - Math.abs(r - 0.5) / 0.2;
    return lineBreak(ctx, {
      id: `${aI}`, pattern: "measured_move", shape: "ABC", quality: pct(q), lineI: bI, lineP: b, slope: 0, height: 0.5 * ab, invalid: c,
      stop: c, target: () => c - ab, expires: cI + Math.max(2 * ctx.L, bI - aI), anchors: pts(s), startI: bI,
    });
  },
};

/**
 * Bearish staircase: four lower highs and three lower lows whose steps (each 0.25 ATR or more)
 * are within 5 times of each other (quality rewards even steps). Sells the break of the last low; stop at the last high,
 * target one more step of that size.
 */
const staircase: Detector = {
  key: "staircase",
  onPivot: (zz, _t, ctx) => {
    const s = tail(zz, "1,-1,1,-1,1,-1,1");
    if (!s || s[6][1] - s[0][1] > 200) return null;
    const [h1, l1, h2, l2, h3, l3, h4] = s.map((q) => q[2]);
    const steps = [h1 - h2, h2 - h3, h3 - h4, l1 - l2, l2 - l3];
    const at = atrAt(ctx, s[6][1]);
    if (!steps.every((v) => v >= 0.25 * at)) return null;
    const spread = Math.max(...steps) / Math.min(...steps);
    if (spread > 5) return null;
    const [, l3I] = s[5];
    const [, h4I] = s[6];
    return lineBreak(ctx, {
      id: `${s[0][1]}`, pattern: "staircase", shape: "STEPS", quality: pct(1 - (spread - 1) / 4), lineI: l3I, lineP: l3, slope: 0,
      height: h4 - l3, invalid: h4, stop: h4, expires: h4I + Math.max(2 * ctx.L, h4I - l3I), anchors: pts(s), startI: l3I,
    });
  },
};

/**
 * Pipe top: two neighbouring bars each at least 1.5 times the average range of the 20 before,
 * their highs within a quarter of the shorter one's range, standing 0.5 ATR above the 10 bars
 * before. Sells a close below the lower of their lows within 10 bars; stop at the pipes' top.
 */
const pipe: Detector = {
  key: "pipe",
  onBar: (t, _zz, ctx) => {
    if (t < 22) return null;
    const i = t - 1;
    let sum = 0;
    for (let k = t - 21; k <= t - 2; k++) sum += ctx.high[k] - ctx.low[k];
    const avg = sum / 20;
    const r1 = ctx.high[i] - ctx.low[i];
    const r2 = ctx.high[t] - ctx.low[t];
    if (!(avg > 0) || r1 < 1.5 * avg || r2 < 1.5 * avg || Math.abs(ctx.high[i] - ctx.high[t]) > 0.25 * Math.min(r1, r2)) return null;
    const top = Math.max(ctx.high[i], ctx.high[t]);
    let before = -Infinity;
    for (let k = t - 11; k <= t - 2; k++) before = Math.max(before, ctx.high[k]);
    const at = atrAt(ctx, t);
    if (!(top >= before + 0.5 * at)) return null;
    const floor = Math.min(ctx.low[i], ctx.low[t]);
    const height = top - floor;
    const q = 0.5 * Math.min(1, Math.min(r1, r2) / (3 * avg)) + 0.5 * (1 - Math.abs(ctx.high[i] - ctx.high[t]) / (0.25 * Math.min(r1, r2)));
    const p: Pending = {
      id: `${i}`, pattern: "pipe", shape: "PIPE", quality: pct(q), expires: t + 10, lines: [],
      anchors: [[i, ctx.high[i]], [t, ctx.high[t]]],
      check: (u) => {
        if (u <= t) return null;
        const c = ctx.close[u];
        if (c > top) return "drop";
        if (c >= floor) return null;
        if (c < floor - 0.5 * height) return "drop";
        return { level: floor, stop: top, target: floor - height, breakout: [i, floor, u, floor] };
      },
    };
    return p;
  },
};

export const CLASSICAL_DETECTORS: Detector[] = [
  rounding, vReversal, diamond, island, bumpRun, diverging("broadening"), diverging("broadening_wedge"), diverging("right_angled"),
  quasimodo, oneTwoThree, sfp, complexHs, highTightFlag, channelContinuation, measuredMove, staircase, pipe,
];

/**
 * Adam and Eve: the shapes of the double tops and bottoms chartPatterns.ts finds. A peak is an
 * Adam (sharp) when the bars that stay within 30% of the pattern's height of it run for at most
 * 15% of the distance between the peaks (and at least 3 bars), else an Eve (rounded). Shapes read
 * first peak, second peak: ADAM_EVE is a sharp first top and a rounded second.
 */
export function adamEveHits(bars: Bar[], swingLength = 5): Hit[] {
  const out: Hit[] = [];
  const events = detectChartPatternEvents(bars, "double", swingLength);
  for (const side of ["bear", "bull"] as const) {
    const sign = side === "bear" ? 1 : -1;
    const extreme = (i: number) => sign * (sign > 0 ? bars[i].high : bars[i].low);
    for (const e of events[side]) {
      if (e.kind !== "breakout" || e.anchors.length < 3) continue;
      const [[p1I, p1], [tI, tr], [p2I, p2]] = e.anchors;
      const height = Math.max(sign * p1, sign * p2) - sign * tr;
      const gap = p2I - p1I;
      if (!(height > 0) || gap <= 0) continue;
      const run = (pI: number, price: number, from: number, to: number) => {
        let n = 1;
        for (let i = pI - 1; i >= from && sign * price - extreme(i) <= 0.3 * height; i--) n += 1;
        for (let i = pI + 1; i <= to && sign * price - extreme(i) <= 0.3 * height; i++) n += 1;
        return n;
      };
      const sharp = (n: number) => n <= Math.max(3, Math.round(0.15 * gap));
      const first = sharp(run(p1I, p1, Math.max(0, p1I - gap), tI)) ? "ADAM" : "EVE";
      const second = sharp(run(p2I, p2, tI, e.bar)) ? "ADAM" : "EVE";
      out.push({
        bar: e.bar, pattern: "adam_eve", shape: `${first}_${second}`, side, quality: e.quality, level: e.level, stop: e.stop, target: e.target,
        anchors: e.anchors, lines: e.lines as Seg[], breakout_line: e.breakout_line,
      });
    }
  }
  return out;
}

