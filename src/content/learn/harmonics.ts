import { pathPair } from "@/lib/candles";
import type { Mark, Pattern, Pt } from "@/content/learn/types";

/** A named swing point: label, candle index, price, and an optional ratio note shown with the label. */
type Point = [label: string, i: number, price: number, note?: string];

type HarmonicOpts = {
  /** Price before the first point, and where price ends after the last one. */
  lead: number;
  after: number;
  prz: [number, number];
  entry: number;
  stop: number;
  target: number;
  seed: number;
  alt: string;
  bearAlt: string;
};

/**
 * Bullish harmonic diagram (legs, point labels, PRZ, levels) plus its mirrored bearish twin.
 * The last point is where the pattern completes and the trade is taken.
 */
function harmonic(points: Point[], o: HarmonicOpts) {
  const last = points[points.length - 1];
  const path: Pt[] = [[0, o.lead], ...points.map(([, i, p]): Pt => [i, p]), [last[1] + 8, o.after]];
  const legs: Mark[] = points.slice(1).map(([, i, p], k) => ({
    t: "line",
    from: [points[k][1], points[k][2]],
    to: [i, p],
    tone: "acc",
  }));
  const labels: Mark[] = points.map(([label, i, p, note], k) => {
    const prev = k === 0 ? o.lead : points[k - 1][2];
    return {
      t: "label",
      at: [i, p],
      text: note ? `${label} ${note}` : label,
      tone: "acc",
      pos: p < prev ? "below" : "above",
    };
  });
  return pathPair(
    path,
    [
      ...legs,
      ...labels,
      { t: "zone", x1: last[1] - 2, x2: last[1] + 8, y1: o.prz[0], y2: o.prz[1], tone: "bull", label: "PRZ" },
      { t: "level", y: o.entry, kind: "entry", from: last[1] },
      { t: "level", y: o.stop, kind: "stop", from: last[1] },
      { t: "level", y: o.target, kind: "target", from: last[1] },
    ],
    o.alt,
    { axis: 250, alt: o.bearAlt },
    { seed: o.seed, vol: 1.1 },
  );
}

const abcd = harmonic(
  [
    ["A", 3, 150],
    ["B", 9, 120],
    ["C", 13, 138.5, "(0.618)"],
    ["D", 19, 108.5, "(AB=CD)"],
  ],
  {
    lead: 140,
    after: 135,
    prz: [106.5, 110.5],
    entry: 109.5,
    stop: 104,
    target: 134,
    seed: 401,
    alt: "Price falls from A to B, bounces to C at about 61.8% of that fall, then falls again from C to D by the same distance as A to B. Price turns up at D.",
    bearAlt:
      "Price rises from A to B, dips to C at about 61.8% of that rise, then rises again from C to D by the same distance as A to B. Price turns down at D.",
  },
);

const gartley = harmonic(
  [
    ["X", 3, 100],
    ["A", 10, 150],
    ["B", 15, 119.1, "(0.618)"],
    ["C", 19, 138.2],
    ["D", 26, 110.7, "(0.786)"],
  ],
  {
    lead: 112,
    after: 135,
    prz: [109, 112.5],
    entry: 111.5,
    stop: 99,
    target: 135,
    seed: 403,
    alt: "Bullish Gartley: a rise from X to A, a pullback to B at 61.8% of XA, a bounce to C, then a fall to D at 78.6% of XA, where price turns up.",
    bearAlt:
      "Bearish Gartley: a fall from X to A, a bounce to B at 61.8% of XA, a dip to C, then a rise to D at 78.6% of XA, where price turns down.",
  },
);

const bat = harmonic(
  [
    ["X", 3, 100],
    ["A", 10, 150],
    ["B", 15, 125, "(0.5)"],
    ["C", 19, 140.5],
    ["D", 27, 105.7, "(0.886)"],
  ],
  {
    lead: 112,
    after: 133,
    prz: [104.5, 107.5],
    entry: 106.5,
    stop: 99,
    target: 133,
    seed: 405,
    alt: "Bullish Bat: a rise from X to A, a shallow pullback to B at 50% of XA or less, a bounce to C, then a deep fall to D at 88.6% of XA.",
    bearAlt:
      "Bearish Bat: a fall from X to A, a shallow bounce to B at 50% of XA or less, a dip to C, then a deep rise to D at 88.6% of XA.",
  },
);

const butterfly = harmonic(
  [
    ["X", 3, 100],
    ["A", 10, 150],
    ["B", 16, 110.7, "(0.786)"],
    ["C", 20, 135],
    ["D", 29, 86.5, "(1.27)"],
  ],
  {
    lead: 112,
    after: 114,
    prz: [85, 89],
    entry: 88,
    stop: 80,
    target: 111,
    seed: 407,
    alt: "Bullish Butterfly: a rise from X to A, a pullback to B at 78.6% of XA, a bounce to C, then a fall to D beyond X, at 127% of XA.",
    bearAlt:
      "Bearish Butterfly: a fall from X to A, a bounce to B at 78.6% of XA, a dip to C, then a rise to D beyond X, at 127% of XA.",
  },
);

const crab = harmonic(
  [
    ["X", 3, 100],
    ["A", 10, 150],
    ["B", 15, 125, "(0.5)"],
    ["C", 19, 147.2],
    ["D", 30, 69.1, "(1.618)"],
  ],
  {
    lead: 112,
    after: 103,
    prz: [67, 72],
    entry: 71,
    stop: 62,
    target: 100,
    seed: 409,
    alt: "Bullish Crab: a rise from X to A, a pullback to B, a bounce to C, then a long fall to D far beyond X, at 161.8% of XA.",
    bearAlt:
      "Bearish Crab: a fall from X to A, a bounce to B, a dip to C, then a long rise to D far beyond X, at 161.8% of XA.",
  },
);

const shark = harmonic(
  [
    ["O", 3, 100],
    ["X", 10, 150],
    ["A", 14, 120],
    ["B", 18, 165, "(1.5)"],
    ["C", 27, 93.5, "(1.13)"],
  ],
  {
    lead: 110,
    after: 128,
    prz: [93.5, 105.7],
    entry: 96,
    stop: 86,
    target: 129,
    seed: 411,
    alt: "Bullish Shark: O to X up, X to A down, then A to B up beyond X; the final leg falls to C between 88.6% and 113% of the O to X move.",
    bearAlt:
      "Bearish Shark: O to X down, X to A up, then A to B down beyond X; the final leg rises to C between 88.6% and 113% of the O to X move.",
  },
);

const cypher = harmonic(
  [
    ["X", 3, 100],
    ["A", 9, 140],
    ["B", 13, 120, "(0.5)"],
    ["C", 19, 150.9, "(1.27)"],
    ["D", 26, 110.9, "(0.786 XC)"],
  ],
  {
    lead: 112,
    after: 136,
    prz: [109.5, 112.5],
    entry: 111.5,
    stop: 99,
    target: 135.5,
    seed: 413,
    alt: "Bullish Cypher: X to A up, a pullback to B, a rally to C beyond A, then a fall to D at 78.6% of the X to C move.",
    bearAlt:
      "Bearish Cypher: X to A down, a bounce to B, a drop to C beyond A, then a rise to D at 78.6% of the X to C move.",
  },
);

const fiveZero = harmonic(
  [
    ["0", 3, 140],
    ["X", 7, 118],
    ["A", 11, 132],
    ["B", 16, 110, "(1.13–1.618)"],
    ["C", 23, 145.6, "(1.618–2.24)"],
    ["D", 28, 127.8, "(0.5 BC)"],
  ],
  {
    lead: 134,
    after: 142,
    prz: [126.5, 129],
    entry: 128.5,
    stop: 122.5,
    target: 140,
    seed: 415,
    alt: "Bullish 5-0: a fall to B beyond X, a strong rally to C, then a pullback to D at 50% of the B to C rally, where price turns up again.",
    bearAlt:
      "Bearish 5-0: a rise to B beyond X, a sharp fall to C, then a bounce to D at 50% of the B to C fall, where price turns down again.",
  },
);

const threeDrives = harmonic(
  [
    ["Drive 1", 6, 128],
    ["A", 9, 138],
    ["Drive 2", 15, 118],
    ["B", 18, 128],
    ["Drive 3", 24, 108],
  ],
  {
    lead: 152,
    after: 130,
    prz: [106, 110],
    entry: 110,
    stop: 104,
    target: 128,
    seed: 417,
    alt: "Three pushes lower, each about the same size and spaced evenly, with two bounces between them. After the third drive price turns up.",
    bearAlt:
      "Three pushes higher, each about the same size and spaced evenly, with two dips between them. After the third drive price turns down.",
  },
);

const base = { category: "harmonic-patterns", bias: "both", kind: "harmonic" } as const;

export const HARMONICS: Pattern[] = [
  {
    ...base,
    slug: "abcd-pattern",
    name: "AB=CD",
    aka: ["ABCD pattern", "Alternate AB=CD", "AB=CD harmonic"],
    summary:
      "The simplest harmonic: two equal legs (AB and CD) separated by a pullback (BC). The end of CD marks a likely turning point.",
    identify: [
      "Leg AB: a clear move.",
      "Leg BC: a pullback of 61.8% to 78.6% of AB (38.2% to 88.6% is accepted).",
      "Leg CD: equal in length to AB, often taking about the same time.",
      "Alternate AB=CD: CD is 127.2% or 161.8% of AB instead of 100%.",
    ],
    psychology: [
      "Markets often swing in legs of similar size.",
      "Where CD equals AB, the move is mature and the trend side may tire.",
    ],
    confirmation: ["CD ends at or near the projected D.", "A reversal candle or lower-timeframe structure shift at D."],
    trade: {
      entry: "At D, after a reversal signal.",
      stopLoss: "Beyond D, by a fixed buffer or beyond the 127.2% extension.",
      target: "38.2% then 61.8% of the CD leg (or of the whole A to D move).",
    },
    invalidation: [
      "Price runs well past D without pausing.",
      "Mistake: forcing a pattern on legs that are not clean swings.",
    ],
    related: ["gartley", "three-drives", "measured-move"],
    ...abcd,
  },
  {
    ...base,
    slug: "gartley",
    name: "Gartley",
    aka: ["Gartley 222", "Bullish Gartley", "Bearish Gartley"],
    summary: "The classic five-point harmonic: B at 61.8% of XA, and D at 78.6% of XA, inside the original move.",
    identify: [
      "XA: an initial move.",
      "B: a 61.8% retracement of XA.",
      "C: a 38.2% to 88.6% retracement of AB.",
      "D: a 78.6% retracement of XA, where CD is 127.2% to 161.8% of BC.",
    ],
    psychology: [
      "A deep but orderly pullback in a larger move.",
      "Several Fibonacci measurements meet at D, which concentrates orders there.",
    ],
    confirmation: ["The ratios cluster around D (the potential reversal zone).", "A reversal candle at D."],
    trade: {
      entry: "In the potential reversal zone around D.",
      stopLoss: "Beyond X.",
      target: "38.2% then 61.8% of AD.",
    },
    invalidation: [
      "Price closes beyond X.",
      "Mistake: accepting loose ratios. B well away from 61.8% is a different pattern.",
    ],
    related: ["bat", "butterfly", "abcd-pattern"],
    ...gartley,
  },
  {
    ...base,
    slug: "bat",
    name: "Bat",
    aka: ["Alternate bat", "Bullish bat", "Bearish bat"],
    summary: "A deep-retracement harmonic: B no further than 50% of XA, and D at 88.6% of XA.",
    identify: [
      "B: a retracement of XA of 38.2% to 50%.",
      "C: 38.2% to 88.6% of AB.",
      "D: an 88.6% retracement of XA. CD is 161.8% to 261.8% of BC.",
      "Alternate bat: B at 38.2% or less and D at 113% of XA, just beyond X.",
    ],
    psychology: [
      "A deep test of X that does not break it.",
      "The tight stop just beyond X gives a good reward-to-risk ratio.",
    ],
    confirmation: ["D lines up with the 88.6% level and the BC projection.", "A reversal signal at D."],
    trade: {
      entry: "Near the 88.6% retracement of XA.",
      stopLoss: "Just beyond X (beyond the 113% level for the alternate bat).",
      target: "38.2% then 61.8% of AD.",
    },
    invalidation: [
      "A close beyond X (or the 113% level for the alternate).",
      "Mistake: confusing it with the Gartley. The B point decides which is which.",
    ],
    related: ["gartley", "crab", "cypher"],
    ...bat,
  },
  {
    ...base,
    slug: "butterfly",
    name: "Butterfly",
    aka: ["Bullish butterfly", "Bearish butterfly"],
    summary: "An extension harmonic: B at 78.6% of XA, and D beyond X at 127% to 161.8% of XA.",
    identify: [
      "B: a 78.6% retracement of XA.",
      "C: 38.2% to 88.6% of AB.",
      "D: beyond X, at the 127% (up to 161.8%) extension of XA.",
      "CD is 161.8% to 261.8% of BC.",
    ],
    psychology: [
      "The final leg breaks beyond X, triggering stops before turning.",
      "It often appears at major highs and lows.",
    ],
    confirmation: ["A reversal signal at the 127% extension.", "Momentum fading into D."],
    trade: {
      entry: "At the 127% extension of XA.",
      stopLoss: "Beyond the 161.8% extension.",
      target: "38.2% then 61.8% of AD.",
    },
    invalidation: [
      "Price closes beyond the 161.8% extension.",
      "Mistake: entering at X. The pattern completes beyond it.",
    ],
    related: ["crab", "gartley", "liquidity-sweep"],
    ...butterfly,
  },
  {
    ...base,
    slug: "crab",
    name: "Crab",
    aka: ["Deep crab", "Bullish crab", "Bearish crab"],
    summary: "The most extended harmonic: D at the 161.8% extension of XA, far beyond X.",
    identify: [
      "B: a 38.2% to 61.8% retracement of XA (deep crab: 88.6%).",
      "C: 38.2% to 88.6% of AB.",
      "D: the 161.8% extension of XA.",
      "CD is a long 224% to 361.8% of BC.",
    ],
    psychology: [
      "An overextended final leg, often a climax move.",
      "Reversals from D can be sharp because the move went so far.",
    ],
    confirmation: ["Strong rejection at the 161.8% extension.", "Momentum divergence into D."],
    trade: {
      entry: "At the 161.8% extension of XA.",
      stopLoss: "A fixed buffer beyond D. There is no natural level beyond it.",
      target: "38.2% then 61.8% of AD.",
    },
    invalidation: [
      "Price keeps trending well past D.",
      "Mistake: catching the falling knife without any reversal signal.",
    ],
    related: ["butterfly", "bat", "v-shaped-reversal"],
    ...crab,
  },
  {
    ...base,
    slug: "shark",
    name: "Shark",
    aka: ["Bullish shark", "Bearish shark"],
    summary:
      "A five-point pattern (O, X, A, B, C) where B breaks beyond X and C completes between 88.6% and 113% of OX.",
    identify: [
      "OX: an initial move. XA: a pullback.",
      "AB: extends beyond X, 113% to 161.8% of XA.",
      "C: an 88.6% to 113% retracement of OX, and 161.8% to 224% of AB.",
    ],
    psychology: [
      "B's break beyond X looks like a breakout but fails.",
      "The final leg back to C traps late breakout traders.",
    ],
    confirmation: ["A reversal signal inside the 88.6–113% zone.", "Momentum divergence at C."],
    trade: {
      entry: "Inside the 88.6–113% zone of OX.",
      stopLoss: "Beyond the 113% level.",
      target: "50% of the BC leg, then the 5-0 pattern's D level.",
    },
    invalidation: ["A close beyond the 113% level.", "Mistake: using it without clear O and X points."],
    related: ["five-zero-pattern", "cypher", "butterfly"],
    ...shark,
  },
  {
    ...base,
    slug: "cypher",
    name: "Cypher",
    aka: ["Bullish cypher", "Bearish cypher"],
    summary: "A harmonic where C breaks beyond A, and D completes at 78.6% of the whole X to C move.",
    identify: [
      "B: a 38.2% to 61.8% retracement of XA.",
      "C: extends beyond A, to 113% to 141.4% of XA.",
      "D: a 78.6% retracement of XC (measured from X to C).",
    ],
    psychology: [
      "C's new extreme draws in trend followers.",
      "The deep retracement to D shakes them out before the move resumes.",
    ],
    confirmation: ["D aligns with the 78.6% level of XC.", "A reversal candle at D."],
    trade: {
      entry: "At the 78.6% retracement of XC.",
      stopLoss: "Beyond X.",
      target: "38.2% then 61.8% of CD.",
    },
    invalidation: ["A close beyond X.", "Mistake: measuring D from XA instead of XC."],
    related: ["shark", "bat", "gartley"],
    ...cypher,
  },
  {
    ...base,
    slug: "five-zero-pattern",
    name: "5-0 Pattern",
    aka: ["5-0", "Five-zero"],
    summary: "A six-point harmonic that trades the first pullback after a reversal: D sits at 50% of the BC leg.",
    identify: [
      "0X and XA form the start; AB extends 113% to 161.8% beyond X.",
      "BC: a strong move of 161.8% to 224% of AB.",
      "D: a 50% retracement of BC, often where CD equals AB.",
    ],
    psychology: [
      "The BC leg is the new trend's first impulse.",
      "D is the first healthy pullback, where the new trend often resumes.",
    ],
    confirmation: ["D lines up with 50% of BC.", "A continuation signal at D."],
    trade: {
      entry: "At the 50% retracement of BC.",
      stopLoss: "Beyond the 61.8% retracement of BC.",
      target: "C, then beyond.",
    },
    invalidation: [
      "Price retraces beyond 61.8% of BC.",
      "Mistake: treating it as a reversal pattern. It trades in the direction of the BC leg.",
    ],
    related: ["shark", "abcd-pattern", "optimal-trade-entry"],
    ...fiveZero,
  },
  {
    ...base,
    slug: "three-drives",
    name: "Three Drives",
    aka: ["Three drives pattern"],
    summary:
      "Three symmetrical pushes in one direction, each extending 127% to 161.8% of the pullback before it: an exhausted trend.",
    identify: [
      "Three drives (pushes) in the same direction.",
      "Two corrections between them, each 61.8% to 78.6% of the drive before.",
      "Each drive is about 127.2% to 161.8% of the correction before it.",
      "Drives are similar in size and time.",
    ],
    psychology: ["Each push attracts fewer new participants.", "By the third drive, the trend is usually exhausted."],
    confirmation: ["Momentum divergence on drive 3.", "A reversal candle at the end of drive 3."],
    trade: {
      entry: "At the end of the third drive, after a reversal signal.",
      stopLoss: "Beyond the third drive's extreme.",
      target: "The start of the third drive, then the start of the pattern.",
    },
    invalidation: [
      "A fourth drive with strong momentum.",
      "Mistake: counting three pushes in a strong trend without symmetry or divergence.",
    ],
    related: ["three-pushes", "abcd-pattern", "ending-diagonal"],
    ...threeDrives,
  },
];
