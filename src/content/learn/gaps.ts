import { candlesFromPath, pair } from "@/lib/candles";
import type { Candle, Diagram, Mark, Pattern, Pt } from "@/content/learn/types";

/**
 * Candles for several path segments placed side by side. Each segment opens at its own first
 * price, so a jump between one segment's end and the next segment's start leaves a real gap.
 */
function gapped(segments: Pt[][], seed: number): Candle[] {
  return segments.flatMap((pts, k) => candlesFromPath(pts, { seed: seed + k, vol: 1 }));
}

const hi = (c: Candle[], i: number) => c[i][1];
const lo = (c: Candle[], i: number) => c[i][2];

/** The empty space between candle i-1 and candle i, shaded from i-1 to x2. */
function gapZone(c: Candle[], i: number, x2: number, label?: string): Mark {
  const up = lo(c, i) > hi(c, i - 1);
  const [y1, y2] = up ? [hi(c, i - 1), lo(c, i)] : [hi(c, i), lo(c, i - 1)];
  return { t: "zone", x1: i - 1, x2, y1, y2, tone: "acc", label };
}

/* ---------- Common gap ---------- */

const commonC = gapped(
  [
    [
      [0, 130],
      [3, 134],
      [6, 127],
      [9, 133],
      [11, 131.5],
    ],
    [
      [12, 134.8],
      [14, 135],
      [17, 128.5],
      [20, 133],
      [23, 130],
    ],
  ],
  801,
);
const commonGap: Diagram = {
  candles: commonC,
  alt: "Price drifts sideways in a range, gaps up a little, and slips back to fill the gap within a few candles, still inside the range.",
  marks: [
    gapZone(commonC, 12, 17, "Gap"),
    { t: "label", at: [17, 128.5], text: "Filled quickly", tone: "acc", pos: "below" },
  ],
};

/* ---------- Breakaway gap ---------- */

const breakawayC = gapped(
  [
    [
      [0, 124],
      [3, 128],
      [6, 121],
      [9, 127.5],
      [12, 121.5],
      [14, 126],
    ],
    [
      [15, 132],
      [17, 131],
      [24, 150],
      [27, 147],
      [32, 160],
    ],
  ],
  803,
);
const breakaway = pair(
  {
    candles: breakawayC,
    alt: "Price ranges sideways, then gaps up out of the range and keeps rising without filling the gap.",
    marks: [
      {
        t: "line",
        from: [0, 128.5],
        to: [14, 128.5],
        tone: "muted",
        dash: true,
        label: "Range high",
        labelAt: "start",
      },
      gapZone(breakawayC, 15, 20, "Breakaway gap"),
      { t: "level", y: hi(breakawayC, 15), kind: "entry", from: 15 },
      { t: "level", y: hi(breakawayC, 14) - 1.5, kind: "stop", from: 15 },
      { t: "level", y: 160, kind: "target", from: 15 },
    ],
  },
  {
    axis: 280,
    rename: { "Range high": "Range low" },
    alt: "Price ranges sideways, then gaps down out of the range and keeps falling without filling the gap.",
  },
);

/* ---------- Runaway gap ---------- */

const runawayC = gapped(
  [
    [
      [0, 100],
      [4, 110],
      [6, 107],
      [10, 124],
    ],
    [
      [11, 129],
      [13, 127.5],
      [17, 142],
      [19, 139],
      [23, 155],
    ],
  ],
  805,
);
const runaway = pair(
  {
    candles: runawayC,
    alt: "In the middle of a strong rise, price gaps up and keeps going. The gap often sits near the halfway point of the whole move.",
    marks: [
      gapZone(runawayC, 11, 15, "Runaway gap"),
      { t: "level", y: lo(runawayC, 13) + 1, kind: "entry", from: 13 },
      { t: "level", y: hi(runawayC, 10) - 1, kind: "stop", from: 13 },
      { t: "level", y: 155, kind: "target", from: 13 },
    ],
  },
  {
    axis: 260,
    rename: {},
    alt: "In the middle of a strong fall, price gaps down and keeps going. The gap often sits near the halfway point of the whole move.",
  },
);

/* ---------- Exhaustion gap ---------- */

const exhaustionC = gapped(
  [
    [
      [0, 160],
      [5, 145],
      [7, 148],
      [11, 126],
    ],
    [
      [12, 120],
      [14, 118],
      [16, 121],
      [22, 141],
    ],
  ],
  807,
);
const exhaustion = pair(
  {
    candles: exhaustionC,
    alt: "After a long fall, price gaps down one last time, stalls for a few candles, then rallies back through the gap and reverses.",
    marks: [
      gapZone(exhaustionC, 12, 18, "Exhaustion gap"),
      { t: "label", at: [14, 118], text: "Stalls", tone: "acc", pos: "below" },
      { t: "level", y: lo(exhaustionC, 11) + 0.5, kind: "entry", from: 17 },
      { t: "level", y: 116.5, kind: "stop", from: 17 },
      { t: "level", y: 141, kind: "target", from: 17 },
    ],
  },
  {
    axis: 280,
    rename: {},
    alt: "After a long rise, price gaps up one last time, stalls for a few candles, then falls back through the gap and reverses.",
  },
);

/* ---------- Gap up / gap down ---------- */

const gapUpC = gapped(
  [
    [
      [0, 120],
      [4, 124],
      [7, 121],
      [10, 125],
    ],
    [
      [11, 131],
      [14, 134],
      [17, 132],
      [20, 137],
    ],
  ],
  809,
);
const gapUpDown = pair(
  {
    candles: gapUpC,
    alt: "A candle opens above the previous candle's high and never trades back down to it, leaving an empty space on the chart: a gap up.",
    marks: [gapZone(gapUpC, 11, 14, "Gap up")],
  },
  {
    axis: 256,
    rename: { "Gap up": "Gap down" },
    alt: "A candle opens below the previous candle's low and never trades back up to it, leaving an empty space on the chart: a gap down.",
  },
);

/* ---------- Gap and go ---------- */

const goC = gapped(
  [
    [
      [0, 118],
      [5, 124],
      [8, 122],
      [10, 125],
    ],
    [
      [11, 130.5],
      [12, 132],
      [13, 130.5],
      [15, 134],
      [21, 145],
    ],
  ],
  811,
);
const gapAndGo = pair(
  {
    candles: goC,
    alt: "Price gaps up at the open, holds above the gap for the first few candles, then breaks the opening high and trends up for the rest of the session.",
    marks: [
      gapZone(goC, 11, 13, "Gap"),
      { t: "focus", from: 11, to: 13 },
      { t: "line", from: [12, hi(goC, 12)], to: [18, hi(goC, 12)], tone: "muted", dash: true, label: "Opening high" },
      { t: "level", y: hi(goC, 12) + 0.3, kind: "entry", from: 14 },
      { t: "level", y: lo(goC, 13) - 0.5, kind: "stop", from: 14 },
      { t: "level", y: 145, kind: "target", from: 14 },
    ],
  },
  {
    axis: 270,
    rename: { "Opening high": "Opening low" },
    alt: "Price gaps down at the open, stays below the gap for the first few candles, then breaks the opening low and trends down for the rest of the session.",
  },
);

/* ---------- Gap fill ---------- */

const fillC = gapped(
  [
    [
      [0, 140],
      [4, 136],
      [7, 139],
      [10, 137],
    ],
    [
      [11, 129],
      [13, 127],
      [18, 138],
      [22, 141],
    ],
  ],
  813,
);
const gapFill = pair(
  {
    candles: fillC,
    alt: "Price gaps down, finds support, then rises back through the empty space until it reaches the last price before the gap: the gap is filled.",
    marks: [
      gapZone(fillC, 11, 18),
      { t: "label", at: [18, 138], text: "Gap filled", tone: "bull" },
      { t: "level", y: hi(fillC, 13) + 0.3, kind: "entry", from: 14 },
      { t: "level", y: lo(fillC, 13) - 1, kind: "stop", from: 14 },
      { t: "level", y: lo(fillC, 10), kind: "target", from: 14 },
    ],
  },
  {
    axis: 266,
    rename: {},
    alt: "Price gaps up, stalls, then falls back through the empty space until it reaches the last price before the gap: the gap is filled.",
  },
);

/* ---------- Gap fade ---------- */

const fadeC = gapped(
  [
    [
      [0, 132],
      [4, 136],
      [7, 133],
      [10, 135],
    ],
    [
      [11, 129],
      [12, 128],
      [13, 130.5],
      [17, 135.5],
      [20, 137],
    ],
  ],
  815,
);
const priorClose = fadeC[10][3];
const gapFade = pair(
  {
    candles: fadeC,
    alt: "Price gaps down at the open, but the first candles fail to push lower. Traders buy against the gap, and price climbs back to the previous close.",
    marks: [
      {
        t: "line",
        from: [10, priorClose],
        to: [20, priorClose],
        tone: "muted",
        dash: true,
        label: "Prior close",
        labelAt: "start",
      },
      { t: "label", at: [11, hi(fadeC, 11)], text: "Gap down open", tone: "bear" },
      { t: "focus", from: 11, to: 12 },
      { t: "level", y: hi(fadeC, 12) + 0.3, kind: "entry", from: 13 },
      { t: "level", y: lo(fadeC, 12) - 0.8, kind: "stop", from: 13 },
      { t: "level", y: priorClose, kind: "target", from: 13 },
    ],
  },
  {
    axis: 266,
    rename: { "Gap down open": "Gap up open" },
    alt: "Price gaps up at the open, but the first candles fail to push higher. Traders sell against the gap, and price falls back to the previous close.",
  },
);

const base = { category: "gap-patterns", kind: "gap" } as const;

export const GAPS: Pattern[] = [
  {
    ...base,
    slug: "gap-up-and-gap-down",
    name: "Gap Up and Gap Down",
    aka: ["Gap up", "Gap down", "Price gap", "Rising window", "Falling window"],
    bias: "both",
    summary:
      "A gap is an empty space on the chart where no trading happened: a candle opens and trades entirely above (gap up) or below (gap down) the previous one.",
    identify: [
      "Gap up: the candle's low is above the previous candle's high.",
      "Gap down: the candle's high is below the previous candle's low.",
      "Usually forms at the open, after news or results outside market hours.",
      "A gap only in open and close (wicks overlap) is weaker and often called a partial gap.",
    ],
    psychology: [
      "New information arrives while the market is closed.",
      "Orders build up overnight, and price jumps to a new level at the open.",
    ],
    confirmation: [
      "Where the gap forms (range, trend, or late trend) decides its type.",
      "Volume shows how serious the move is.",
    ],
    trade: {
      entry: "Depends on the type: breakaway, runaway and exhaustion gaps are traded differently.",
      stopLoss: "Usually beyond the far side of the gap.",
      target: "Depends on the type of gap.",
    },
    invalidation: [
      "Price fills the gap at once: the move lacked follow-through.",
      "Mistake: treating every gap the same. Context decides what a gap means.",
    ],
    related: ["common-gap", "breakaway-gap", "gap-fill"],
    ...gapUpDown,
  },
  {
    ...base,
    slug: "common-gap",
    name: "Common Gap",
    aka: ["Area gap", "Trading gap"],
    bias: "neutral",
    summary:
      "A small gap inside a trading range, on ordinary volume. It usually fills within a few candles and carries little meaning.",
    identify: [
      "Forms inside a sideways range, not at its edges.",
      "Small in size compared with recent candles.",
      "Volume is normal.",
      "Usually filled within a few days.",
    ],
    psychology: [
      "A minor overnight imbalance, with no real shift in opinion.",
      "Price soon returns to the range's normal back-and-forth.",
    ],
    confirmation: ["The gap fills quickly and price stays in the range."],
    trade: {
      entry: "Usually not traded. Some traders fade it back toward the fill.",
      stopLoss: "Beyond the gap's far side if fading it.",
      target: "The gap fill.",
    },
    invalidation: [
      "The gap breaks out of the range: it was a breakaway gap.",
      "Mistake: reading a big signal into a small range gap.",
    ],
    related: ["gap-up-and-gap-down", "gap-fill", "breakaway-gap"],
    diagram: commonGap,
  },
  {
    ...base,
    slug: "breakaway-gap",
    name: "Breakaway Gap",
    bias: "both",
    summary: "A gap out of a trading range or chart pattern, on heavy volume: the start of a new trend.",
    identify: [
      "Price gaps beyond the edge of a range, base or pattern.",
      "Volume is well above average.",
      "The gap usually stays open for a long time.",
    ],
    psychology: [
      "The balance that held the range is broken overnight.",
      "Traders on the wrong side rush to exit, adding fuel.",
    ],
    confirmation: ["Heavy volume on the gap candle.", "The gap holds over the following candles."],
    trade: {
      entry: "On the first candles after the gap, or on a pullback that holds above it.",
      stopLoss: "Back inside the range, beyond the gap.",
      target: "The pattern's measured move, or the next major level.",
    },
    invalidation: [
      "Price fills the gap and returns into the range.",
      "Mistake: chasing a breakaway gap on light volume.",
    ],
    related: ["runaway-gap", "rectangle", "island-reversal"],
    ...breakaway,
  },
  {
    ...base,
    slug: "runaway-gap",
    name: "Runaway Gap",
    aka: ["Measuring gap", "Continuation gap"],
    bias: "both",
    summary:
      "A gap in the middle of a strong trend that shows it is accelerating. It often marks the halfway point of the move.",
    identify: [
      "Forms well into an established trend, not at its start.",
      "Price gaps in the trend's direction and keeps going.",
      "Volume is solid but usually below the breakaway gap's.",
    ],
    psychology: [
      "Latecomers rush in as the trend becomes obvious.",
      "Few want to take the other side, so price jumps.",
    ],
    confirmation: ["The gap stays open, and the trend continues."],
    trade: {
      entry: "On a pullback toward the gap that holds.",
      stopLoss: "Beyond the far side of the gap.",
      target: "Measuring rule: the distance from the trend's start to the gap, added beyond the gap.",
    },
    invalidation: [
      "The gap fills: it may be an exhaustion gap instead.",
      "Mistake: assuming every gap in a trend is a runaway gap. Late-trend gaps can be exhaustion.",
    ],
    related: ["breakaway-gap", "exhaustion-gap", "measured-move"],
    ...runaway,
  },
  {
    ...base,
    slug: "exhaustion-gap",
    name: "Exhaustion Gap",
    bias: "both",
    summary: "A last gap at the end of a long trend that is quickly filled: the trend's final burst before reversing.",
    identify: [
      "Appears after an extended move, often after a runaway gap.",
      "Very heavy volume on the gap.",
      "Price stalls just after the gap and then fills it within a few candles.",
    ],
    psychology: [
      "The last buyers (or sellers) pile in at the extreme.",
      "With nobody left to push, the move collapses back through the gap.",
    ],
    confirmation: ["The gap fills, ideally on strong volume."],
    trade: {
      entry: "Once price closes back through the gap.",
      stopLoss: "Beyond the extreme made after the gap.",
      target: "The last swing or pattern level, often the start of the final leg.",
    },
    invalidation: [
      "The gap holds and the trend continues: it was a runaway gap.",
      "Mistake: calling exhaustion before the gap fills.",
    ],
    related: ["island-reversal", "runaway-gap", "gap-fill"],
    ...exhaustion,
  },
  {
    ...base,
    slug: "gap-and-go",
    name: "Gap and Go",
    bias: "both",
    summary:
      "An intraday setup: a stock gaps at the open, holds the gap, and continues in the gap's direction for the session.",
    identify: [
      "A clear gap at the open, often on news and high pre-market volume.",
      "The first few candles hold above (or below) the gap.",
      "Price breaks the opening range's high (or low).",
    ],
    psychology: [
      "The overnight news is strong enough that early profit-taking is absorbed.",
      "The break of the opening range draws in momentum traders.",
    ],
    confirmation: [
      "Volume well above normal at the open.",
      "The break of the opening high (or low) with follow-through.",
    ],
    trade: {
      entry: "On the break of the opening high (or low).",
      stopLoss: "Below the opening range low (or above its high), or below the gap.",
      target: "A fixed multiple of the risk, or the previous resistance level.",
    },
    invalidation: [
      "Price falls back into the gap.",
      "Mistake: chasing the first candle before the gap shows it can hold.",
    ],
    related: ["gap-fade", "opening-range-breakout", "breakaway-gap"],
    ...gapAndGo,
  },
  {
    ...base,
    slug: "gap-fill",
    name: "Gap Fill",
    aka: ["Gap closing", "Filling the gap"],
    bias: "both",
    summary:
      "Price returns to the level it was at before the gap, closing the empty space. Many gaps fill eventually, some within hours.",
    identify: [
      "A gap forms.",
      "Price later trades back across the gap to the last price before it.",
      "Full fill: price reaches the previous candle's close (or high/low). Partial fill: it reaches part of the way.",
    ],
    psychology: [
      "The overnight move overshoots, and traders take profit.",
      "Orders left at prices before the gap pull price back.",
    ],
    confirmation: ["The gap's momentum stalls in the first candles.", "Price breaks back toward the gap."],
    trade: {
      entry: "When the gap stalls and price turns back toward it.",
      stopLoss: "Beyond the extreme made after the gap.",
      target: "The previous close (the full fill).",
    },
    invalidation: [
      "The gap holds and price extends away from it.",
      "Mistake: assuming every gap must fill. Breakaway and runaway gaps often do not.",
    ],
    related: ["gap-fade", "common-gap", "exhaustion-gap"],
    ...gapFill,
  },
  {
    ...base,
    slug: "gap-fade",
    name: "Gap Fade",
    aka: ["Fading the gap"],
    bias: "both",
    summary:
      "An intraday trade against the gap: when the open fails to extend the gap, traders bet on a move back toward the previous close.",
    identify: [
      "A gap at the open, often without major news.",
      "The first candles fail to extend in the gap's direction.",
      "A break of the first candle's opposite extreme.",
    ],
    psychology: [
      "The gap was an overreaction, and early buyers (or sellers) take profit.",
      "Trapped gap traders exit, pushing price back.",
    ],
    confirmation: [
      "The opening drive stalls in the first candles.",
      "Price breaks the first candle's high (for a gap down) or low (for a gap up).",
    ],
    trade: {
      entry: "On the break of the opening candle's opposite extreme.",
      stopLoss: "Beyond the session's extreme after the gap.",
      target: "The previous close.",
    },
    invalidation: [
      "Price extends in the gap's direction with strong volume.",
      "Mistake: fading a gap driven by major news. Those often become gap and go.",
    ],
    related: ["gap-fill", "gap-and-go", "opening-range-breakout"],
    ...gapFade,
  },
];
