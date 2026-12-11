/**
 * Harmonic patterns (Phase C2): AB=CD, Gartley, Bat, Butterfly, Crab, Shark, Cypher, 5-0, Three
 * Drives and their variants, with Scott Carney's ratios.
 *
 * Written for the bearish form on patternScan.ts's scanned chart (sell at D, a high); the bullish
 * form is the same rule mirrored. The swings up to C (X high, A low, B high, C low for the
 * five-point patterns) must already be confirmed. From C's ratios each pattern gets a potential
 * reversal zone (PRZ) for D: the D ratio's band, cut by the BC extension's band where the pattern
 * has one. The trade is the first down candle (close below open) once price has reached the zone,
 * closing inside it. A close above the zone, or a trade below C before the zone is reached,
 * cancels it. Stop at the higher of D (the high since the zone was reached) and the zone's top;
 * target a 61.8% retracement of AD (of the third drive for Three Drives).
 */
import { atrAt, centred, pct, tail, type Detector, type Pending, type Pivot } from "./patternScan";

type Band = readonly [number, number];
const C_RETRACE: Band = [0.382, 0.886];

interface Shape {
  /** [value, band] checks that all must pass */
  checks: [number, Band][];
  zone: [number, number];
  /** The price the 61.8% target retraces toward */
  base: number;
  /** The leg that must be 3 ATR or more (2 for AB=CD) */
  leg: number;
}

interface HarmonicDef {
  key: string;
  kinds: string;
  minLegAtr: number;
  shape: (p: number[]) => Shape | null;
}

/** [lo, hi] cut by `cut`, or null when they don't overlap. */
const within = (lo: number, hi: number, cut: Band): [number, number] | null => {
  const lo2 = Math.max(lo, cut[0]);
  const hi2 = Math.min(hi, cut[1]);
  return lo2 < hi2 ? [lo2, hi2] : null;
};

/** The classic XABCD family: B retraces XA, C retraces AB, D a band of XA cut by a BC band. */
function xabcd(B: Band, D: Band, BC: Band): HarmonicDef["shape"] {
  return ([X, A, Bp, C]) => {
    const xa = X - A;
    if (!(xa > 0) || !(Bp > A) || !(C < Bp)) return null;
    const rb = (Bp - A) / xa;
    const rc = (Bp - C) / (Bp - A);
    const bc = Bp - C;
    const zone = within(A + D[0] * xa, A + D[1] * xa, [C + BC[0] * bc, C + BC[1] * bc]);
    return zone ? { checks: [[rb, B], [rc, C_RETRACE]], zone, base: A, leg: xa } : null;
  };
}

export const HARMONIC_DEFS: HarmonicDef[] = [
  {
    key: "abcd", kinds: "-1,1,-1", minLegAtr: 2,
    shape: ([A, B, C]) => {
      const ab = B - A;
      if (!(ab > 0) || !(C < B)) return null;
      const zone = within(C + 0.9 * ab, C + 1.1 * ab, [C + 1.13 * (B - C), C + 2.618 * (B - C)]);
      return zone ? { checks: [[(B - C) / ab, C_RETRACE]], zone, base: A, leg: ab } : null;
    },
  },
  {
    key: "alt_abcd", kinds: "-1,1,-1", minLegAtr: 2,
    shape: ([A, B, C]) => {
      const ab = B - A;
      if (!(ab > 0) || !(C < B)) return null;
      const zone = within(C + 1.2 * ab, C + 1.7 * ab, [C + 1.27 * (B - C), C + 3.618 * (B - C)]);
      return zone ? { checks: [[(B - C) / ab, C_RETRACE]], zone, base: A, leg: ab } : null;
    },
  },
  { key: "gartley", kinds: "1,-1,1,-1", minLegAtr: 3, shape: xabcd([0.55, 0.68], [0.75, 0.82], [1.13, 1.618]) },
  { key: "bat", kinds: "1,-1,1,-1", minLegAtr: 3, shape: xabcd([0.35, 0.52], [0.85, 0.92], [1.618, 2.618]) },
  { key: "alt_bat", kinds: "1,-1,1,-1", minLegAtr: 3, shape: xabcd([0.25, 0.4], [1.1, 1.16], [2.0, 3.618]) },
  { key: "butterfly", kinds: "1,-1,1,-1", minLegAtr: 3, shape: xabcd([0.75, 0.82], [1.25, 1.42], [1.618, 2.618]) },
  { key: "crab", kinds: "1,-1,1,-1", minLegAtr: 3, shape: xabcd([0.382, 0.618], [1.58, 1.66], [2.24, 3.618]) },
  { key: "deep_crab", kinds: "1,-1,1,-1", minLegAtr: 3, shape: xabcd([0.85, 0.92], [1.58, 1.66], [2.0, 3.618]) },
  {
    // Carney's 0-X-A-B-C read as X-A-B-C-D: C runs past A (1.13–1.618 of AB), D returns
    // to 0.886–1.13 of XA, 1.618–2.24 of BC
    key: "shark", kinds: "1,-1,1,-1", minLegAtr: 3,
    shape: ([X, A, B, C]) => {
      const xa = X - A;
      if (!(xa > 0) || !(B > A) || !(C < A)) return null;
      const bc = B - C;
      const zone = within(A + 0.886 * xa, A + 1.13 * xa, [C + 1.618 * bc, C + 2.24 * bc]);
      return zone ? { checks: [[(B - A) / xa, [0.3, 0.9]], [bc / (B - A), [1.13, 1.618]]], zone, base: A, leg: xa } : null;
    },
  },
  {
    // C runs past A to 1.13–1.414 of XA; D is 0.786 of XC
    key: "cypher", kinds: "1,-1,1,-1", minLegAtr: 3,
    shape: ([X, A, B, C]) => {
      const xa = X - A;
      if (!(xa > 0) || !(B > A) || !(C < A)) return null;
      const xc = X - C;
      return { checks: [[(B - A) / xa, [0.382, 0.618]], [xc / xa, [1.13, 1.414]]], zone: [C + 0.75 * xc, C + 0.82 * xc], base: A, leg: xa };
    },
  },
  {
    // B runs past X (1.13–1.618 of XA), C past A (1.618–2.24 of AB), D is 50% of BC
    key: "five_zero", kinds: "1,-1,1,-1", minLegAtr: 3,
    shape: ([X, A, B, C]) => {
      const xa = X - A;
      if (!(xa > 0) || !(B > X) || !(C < A)) return null;
      const bc = B - C;
      return { checks: [[(B - A) / xa, [1.13, 1.618]], [bc / (B - A), [1.618, 2.24]]], zone: [C + 0.45 * bc, C + 0.55 * bc], base: A, leg: xa };
    },
  },
  {
    // S, drive 1, retrace A, drive 2, retrace B: retraces 50–88.6%, drives 1.2–1.7 of the
    // retrace before; drive 3 is 1.27–1.618 of the B retrace
    key: "three_drives", kinds: "-1,1,-1,1,-1", minLegAtr: 3,
    shape: ([S, D1, A, D2, B]) => {
      const first = D1 - S;
      if (!(first > 0) || !(D2 > D1) || !(A < D1) || !(B < D2)) return null;
      const back = D2 - B;
      return {
        checks: [[(D1 - A) / first, [0.5, 0.886]], [(D2 - A) / (D1 - A), [1.2, 1.7]], [back / (D2 - A), [0.5, 0.886]]],
        zone: [B + 1.27 * back, B + 1.618 * back], base: B, leg: first,
      };
    },
  },
];

export const HARMONIC_KEYS = HARMONIC_DEFS.map((d) => d.key);

function detector(def: HarmonicDef): Detector {
  return {
    key: def.key,
    onPivot: (zz, _t, ctx) => {
      const s = tail(zz, def.kinds);
      if (!s) return null;
      const prices = s.map((q) => q[2]);
      const got = def.shape(prices);
      if (!got) return null;
      const [cKind, cI, C] = s[s.length - 1] as Pivot;
      if (cKind !== -1 || s[s.length - 1][1] - s[0][1] > 300) return null;
      if (!(got.leg >= def.minLegAtr * atrAt(ctx, cI))) return null;
      if (!got.checks.every(([v, b]) => v >= b[0] && v <= b[1])) return null;
      const [zlo, zhi] = got.zone;
      if (!(zlo > C) || !(zhi > zlo)) return null;
      const quality = pct(got.checks.reduce((a, [v, b]) => a + centred(v, b), 0) / got.checks.length);
      const bI = s[s.length - 2][1];
      let touched = false;
      let dHigh = -Infinity;
      let dI = -1;
      const p: Pending = {
        id: `${s[0][1]}`, pattern: def.key, shape: def.key.toUpperCase(), quality,
        expires: cI + 3 * Math.max(ctx.L, cI - bI) + ctx.L, anchors: s.map((q) => [q[1], q[2]]),
        lines: s.length === 4 ? [[s[0][1], s[0][2], s[2][1], s[2][2]]] : [],
        check: (t) => {
          if (t <= cI) return null;
          if (!touched) {
            if (ctx.low[t] < C) return "drop";
            if (ctx.high[t] < zlo) return null;
            touched = true;
          }
          if (ctx.high[t] > dHigh) {
            dHigh = ctx.high[t];
            dI = t;
          }
          const c = ctx.close[t];
          if (c > zhi) return "drop";
          if (!(c < ctx.open[t])) return null;
          const anchors: [number, number][] = [...s.map((q) => [q[1], q[2]] as [number, number]), [dI, dHigh]];
          return { level: zlo, stop: Math.max(dHigh, zhi), target: dHigh - 0.618 * (dHigh - got.base), breakout: null, anchors };
        },
      };
      return p;
    },
  };
}

export const HARMONIC_DETECTORS: Detector[] = HARMONIC_DEFS.map(detector);
