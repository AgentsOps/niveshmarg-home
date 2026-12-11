/**
 * Elliott Wave (Phase C5 of docs/plans/gochart-trader-tools.md): the catalogue's 18 Elliott
 * entries, for the Market cycles drawer. A rule-checked counter on the confirmed swings
 * (patternScan.ts's zigzag, 5-bar swings): when a swing completes a shape that obeys Elliott's
 * rules, the count is drawn through its swings with their wave numbers or letters, as a
 * "possible" count with a quality from how close its ratios sit to the usual Fibonacci ones.
 * Context only, with no trades (the plan's rule for subjective patterns).
 *
 * The rules are written for an uptrend in "up" prices and run on both orientations: on the real
 * chart with prices negated (so the counts found belong to a downtrend) and on the mirrored chart
 * (an uptrend). `side` is the trend the count belongs to: a bull impulse rises; a bull correction
 * falls within a rise.
 *
 * Motive waves (0 to 5, starting from the lowest low of the 30 bars before, at least 4 ATR):
 * - wave 2 retraces 23.6–99% of wave 1; wave 3 ends above wave 1; wave 4 retraces 14.6–78.6% of
 *   wave 3; wave 3 is not the shortest of 1, 3 and 5;
 * - impulse: wave 4 stays above wave 1. Extended when one of 1, 3 and 5 is 1.618 times the next
 *   longest; a truncated fifth when 5 ends below 3 (it must still be a quarter of 3);
 * - diagonal: wave 4 overlaps wave 1 and the waves shrink (3 shorter than 1, 5 than 3, 4 than 2).
 *   Leading when it starts at the lowest low of 50 bars, ending when it starts 3 ATR or more above
 *   it (the end of a rise).
 *
 * Corrections (A, B, C, starting from the highest high of the 40 bars before, A at least 1.5 ATR):
 * - zigzag: B retraces 23.6–78.6% of A, C ends beyond A, C is 0.618–1.618 times A;
 * - flats: B retraces 90% or more of A. Regular: B 90–105%, C 90–115% of A. Expanded: B beyond the
 *   start (105–138.2%), C ends beyond A (1.2–2.618 times A). Running: B beyond the start, C ends
 *   short of A (at least 0.618 times it);
 * - ABC correction: any other A-B-C with B 23.6–138.2% and C 0.618–2.618 of A;
 * - double and triple (W-X-Y, W-X-Y-X-Z): two or three of those joined by X waves that retrace
 *   23.6–90% and end below the one before, each correction lower. All zigzags: a double or triple
 *   zigzag; otherwise a double or triple three.
 * - triangles (A to E, starting from the highest high of 40 bars): contracting (each leg shorter,
 *   highs falling and lows rising), barrier (contracting with one side flat within 8% of A),
 *   running (B beyond the start, then contracting) and expanding (each leg longer).
 */
import type { Bar } from "./core";
import { atrAt, fireNow, runDetectors, type Ctx, type Detector, type Pending, type Pivot } from "./patternScan";
import type { StudyEvent } from "./studyEvents";

export const EW_KEYS = [
  "impulse", "extended_impulse", "truncated_fifth", "leading_diagonal", "ending_diagonal",
  "abc", "zigzag", "double_zigzag", "triple_zigzag", "regular_flat", "expanded_flat", "running_flat",
  "double_three", "triple_three", "contracting_triangle", "expanding_triangle", "barrier_triangle", "running_triangle",
] as const;
export type EwKey = (typeof EW_KEYS)[number];

export const EW_LABELS: Record<EwKey, string> = {
  impulse: "Five-wave impulse", extended_impulse: "Extended impulse", truncated_fifth: "Truncated fifth", leading_diagonal: "Leading diagonal",
  ending_diagonal: "Ending diagonal", abc: "ABC correction", zigzag: "Zigzag", double_zigzag: "Double zigzag", triple_zigzag: "Triple zigzag",
  regular_flat: "Regular flat", expanded_flat: "Expanded flat", running_flat: "Running flat", double_three: "Double three (WXY)",
  triple_three: "Triple three (WXYXZ)", contracting_triangle: "Contracting triangle", expanding_triangle: "Expanding triangle",
  barrier_triangle: "Barrier triangle", running_triangle: "Running triangle",
};

const MOTIVE = ["0", "1", "2", "3", "4", "5"];
const TRIANGLE = ["", "A", "B", "C", "D", "E"];
/** The wave name of each swing of a count, first to last */
export const EW_MARKS: Record<EwKey, string[]> = {
  impulse: MOTIVE, extended_impulse: MOTIVE, truncated_fifth: MOTIVE, leading_diagonal: MOTIVE, ending_diagonal: MOTIVE,
  abc: ["", "A", "B", "C"], zigzag: ["", "A", "B", "C"], regular_flat: ["", "A", "B", "C"], expanded_flat: ["", "A", "B", "C"], running_flat: ["", "A", "B", "C"],
  double_zigzag: ["", "", "", "W", "X", "", "", "Y"], double_three: ["", "", "", "W", "X", "", "", "Y"],
  triple_zigzag: ["", "", "", "W", "X", "", "", "Y", "X", "", "", "Z"], triple_three: ["", "", "", "W", "X", "", "", "Y", "X", "", "", "Z"],
  contracting_triangle: TRIANGLE, expanding_triangle: TRIANGLE, barrier_triangle: TRIANGLE, running_triangle: TRIANGLE,
};

const MIN_MOTIVE_ATR = 4;
const MIN_A_ATR = 1.5;

/** How close `v` is to `target` (1 at it, 0 at a factor of 2 away). */
const near = (v: number, target: number) => (v > 0 ? Math.max(0, 1 - Math.abs(Math.log(v / target)) / Math.log(2)) : 0);
const quality = (scores: number[]) => Math.round(40 + 55 * (scores.reduce((s, v) => s + v, 0) / scores.length));
const within = (v: number, lo: number, hi: number) => v >= lo && v <= hi;

/** The last `n` swings as "up" prices (negated chart prices) with their bars, the first a low (-1) or a high (1) in up prices. */
function upSwings(zz: Pivot[], n: number, first: 1 | -1): { i: number[]; p: number[] } | null {
  if (zz.length < n) return null;
  const s = zz.slice(-n);
  if (-s[0][0] !== first) return null;
  return { i: s.map((q) => q[1]), p: s.map((q) => -q[2]) };
}

// up-price highs and lows of a bar (the chart's are negated: its low is the up high)
const upHigh = (x: Ctx, j: number) => -x.low[j];
const upLow = (x: Ctx, j: number) => -x.high[j];
function lowestBefore(x: Ctx, i: number, bars: number): number {
  let v = Infinity;
  for (let j = Math.max(0, i - bars); j < i; j++) v = Math.min(v, upLow(x, j));
  return v;
}
function highestBefore(x: Ctx, i: number, bars: number): number {
  let v = -Infinity;
  for (let j = Math.max(0, i - bars); j < i; j++) v = Math.max(v, upHigh(x, j));
  return v;
}

// ---------------------------------------------------------------- motive waves

function motive(zz: Pivot[], x: Ctx): { key: EwKey; q: number } | null {
  const s = upSwings(zz, 6, -1);
  if (!s) return null;
  const [p0, p1, p2, p3, p4, p5] = s.p;
  const [i0, , , , , i5] = s.i;
  if (i0 < 30) return null;
  const a = atrAt(x, i5);
  const w1 = p1 - p0, w2 = p1 - p2, w3 = p3 - p2, w4 = p3 - p4, w5 = p5 - p4;
  if (!(w1 > 0 && w2 > 0 && w3 > 0 && w4 > 0 && w5 > 0) || !(a > 0)) return null;
  if (Math.max(p3, p5) - p0 < MIN_MOTIVE_ATR * a) return null;
  if (!(p2 > p0) || !within(w2 / w1, 0.236, 0.99) || !(p3 > p1) || !within(w4 / w3, 0.146, 0.786)) return null;
  const q = quality([near(w2 / w1, 0.55), near(w3 / w1, 1.618), near(w4 / w3, 0.382)]);
  if (p4 > p1) {
    if (!(p0 <= lowestBefore(x, i0, 30)) || (w3 < w1 && w3 < w5)) return null;
    if (p5 <= p3) return w5 >= 0.25 * w3 ? { key: "truncated_fifth", q } : null;
    const [big, next] = [w1, w3, w5].sort((u, v) => v - u);
    return { key: big >= 1.618 * next ? "extended_impulse" : "impulse", q };
  }
  // overlap: a diagonal, its waves shrinking
  if (!(p4 > p2) || !(p5 > p3) || !(w3 < w1 && w5 < w3 && w4 < w2)) return null;
  const floor = lowestBefore(x, i0, 50);
  if (p0 <= floor) return { key: "leading_diagonal", q };
  if (p0 - floor >= 3 * a) return { key: "ending_diagonal", q };
  return null;
}

// ---------------------------------------------------------------- corrections

type CorrKind = "zigzag" | "regular_flat" | "expanded_flat" | "running_flat" | "abc";

/** An A-B-C from up prices x0 (a high), a, b, c, A at least `minA` ATR; its kind and fit. */
function abcOf(p: number[], a: number, minA: number): { kind: CorrKind; fit: number } | null {
  const [x0, pa, pb, pc] = p;
  const A = x0 - pa, B = pb - pa, C = pb - pc;
  if (!(A >= minA * a && B > 0 && C > 0)) return null;
  const rb = B / A, rc = C / A;
  if (within(rb, 0.236, 0.786) && pc < pa && within(rc, 0.618, 1.618)) return { kind: "zigzag", fit: (near(rb, 0.5) + near(rc, 1)) / 2 };
  if (within(rb, 0.9, 1.05) && within(rc, 0.9, 1.15)) return { kind: "regular_flat", fit: (near(rb, 1) + near(rc, 1)) / 2 };
  if (within(rb, 1.05, 1.382) && pc < pa && within(rc, 1.2, 2.618)) return { kind: "expanded_flat", fit: (near(rb, 1.236) + near(rc, 1.618)) / 2 };
  if (within(rb, 1.05, 1.382) && pc > pa && rc >= 0.618) return { kind: "running_flat", fit: near(rb, 1.236) };
  if (within(rb, 0.236, 1.382) && within(rc, 0.618, 2.618)) return { kind: "abc", fit: near(rc, 1) / 2 };
  return null;
}

function correction(zz: Pivot[], x: Ctx): { key: EwKey; q: number } | null {
  // the most complex that fits: a triple, a double, then a single A-B-C
  for (const parts of [3, 2, 1]) {
    const n = 4 * parts;
    const s = upSwings(zz, n, 1);
    if (!s || s.i[0] < 40) continue;
    if (!(s.p[0] >= highestBefore(x, s.i[0], 40))) continue;
    const a = atrAt(x, s.i[n - 1]);
    if (!(a > 0)) continue;
    const found: { kind: CorrKind; fit: number }[] = [];
    let ok = true;
    for (let k = 0; k < parts && ok; k++) {
      const seg = s.p.slice(4 * k, 4 * k + 4);
      const got = abcOf(seg, a, k === 0 ? MIN_A_ATR : 1);
      if (!got) ok = false;
      else found.push(got);
      if (k > 0) {
        // the X wave: from the last correction's end up to this one's start
        const [start, end, xTop] = [s.p[4 * (k - 1)], s.p[4 * k - 1], s.p[4 * k]];
        if (!(xTop < start) || !within((xTop - end) / (start - end), 0.236, 0.9) || !(s.p[4 * k + 3] < end)) ok = false;
      }
    }
    if (!ok) continue;
    const q = quality(found.map((f) => f.fit));
    if (parts === 1) return { key: found[0].kind, q };
    const zig = found.every((f) => f.kind === "zigzag");
    return { key: parts === 3 ? (zig ? "triple_zigzag" : "triple_three") : zig ? "double_zigzag" : "double_three", q };
  }
  return null;
}

function triangle(zz: Pivot[], x: Ctx): { key: EwKey; q: number } | null {
  const s = upSwings(zz, 6, 1);
  if (!s || s.i[0] < 40) return null;
  const [t0, a1, b, c, d, e] = s.p;
  const a = atrAt(x, s.i[5]);
  const legs = [t0 - a1, b - a1, b - c, d - c, d - e];
  if (!(a > 0) || legs.some((l) => !(l > 0)) || legs[0] < MIN_A_ATR * a) return null;
  if (!(t0 >= highestBefore(x, s.i[0], 40))) return null;
  const shrinking = legs.every((l, k) => k === 0 || l < legs[k - 1]);
  const growing = legs.every((l, k) => k === 0 || l > legs[k - 1]);
  const flat = 0.08 * legs[0];
  const q = quality([near(legs[2] / legs[0], 0.618), near(legs[4] / legs[2], 0.618)]);
  if (growing && b > t0 && c < a1 && d > b && e < c) return { key: "expanding_triangle", q };
  if (b > t0 && c > a1 && d < b && e > c && legs.slice(2).every((l, k) => k === 0 || l < legs[k + 1])) return { key: "running_triangle", q };
  if (!(b < t0) || !shrinking) return null;
  const lowsFlat = Math.abs(c - a1) <= flat && Math.abs(e - c) <= flat && d < b;
  const highsFlat = Math.abs(d - b) <= flat && c > a1 && e > c;
  if (lowsFlat || highsFlat) return { key: "barrier_triangle", q };
  if (d < b && c > a1 && e > c) return { key: "contracting_triangle", q };
  return null;
}

const elliott: Detector = {
  key: "elliott",
  onPivot: (zz, t, x) => {
    const out: Pending[] = [];
    const last = zz[zz.length - 1];
    for (const [found, n] of [[motive(zz, x), 6], [correction(zz, x), 0], [triangle(zz, x), 6]] as const) {
      if (!found) continue;
      const count = n || EW_MARKS[found.key].length;
      const swings = zz.slice(-count).map((q) => [q[1], q[2]] as [number, number]);
      out.push({
        ...fireNow(t, { id: `${swings[0][0]}|${found.key}`, pattern: found.key, shape: found.key, quality: found.q, anchors: swings, lines: [] }, { level: last[2], stop: last[2], target: NaN }),
      });
    }
    return out;
  },
};

// ---------------------------------------------------------------- events

export type EwEvent = StudyEvent<EwKey> & { path: [number, number][] };

/** Every Elliott count of `bars`, each known at the close of the bar that confirmed its last swing. */
export function detectElliott(bars: Bar[]): { events: EwEvent[] } {
  const events: EwEvent[] = [];
  for (const h of runDetectors(bars, [elliott])) {
    const key = h.pattern as EwKey;
    const end = h.anchors[h.anchors.length - 1];
    events.push({
      key, side: h.side, index: h.bar, from: end[0], shape: "level", top: end[1], bottom: end[1],
      label: EW_LABELS[key], note: `Possible ${EW_LABELS[key].toLowerCase()} (${h.side === "bull" ? "uptrend" : "downtrend"})`,
      bars: 3, quality: h.quality, end_index: null, path: h.anchors,
    });
  }
  return { events };
}
