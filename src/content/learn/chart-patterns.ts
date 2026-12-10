import { candlesFromPath, mirror } from "@/lib/candles";
import type { Diagram, Pattern, Pt } from "@/content/learn/types";

/* ---------- Head & Shoulders / Inverse ---------- */

const HS_PATH: Pt[] = [
  [0, 96],
  [5, 112],
  [10, 140],
  [15, 126],
  [22, 158],
  [28, 126],
  [34, 141],
  [39, 121],
  [42, 118],
  [45, 125],
  [55, 94],
];

const headAndShoulders: Diagram = {
  candles: candlesFromPath(HS_PATH, { seed: 3 }),
  alt: "Uptrend forming a left shoulder, a higher head and a lower right shoulder above a flat neckline, then a close below the neckline, a retest from below and a fall equal to the pattern's height.",
  marks: [
    { t: "label", at: [10, 140], text: "Left shoulder", tone: "acc" },
    { t: "label", at: [22, 158], text: "Head", tone: "acc" },
    { t: "label", at: [34, 141], text: "Right shoulder", tone: "acc" },
    { t: "line", from: [13, 126], to: [55, 126], tone: "acc", label: "Neckline" },
    { t: "arrow", from: [24.5, 158], to: [24.5, 126.5], tone: "muted", label: "Height" },
    { t: "label", at: [39, 121], text: "Break", tone: "bear", pos: "below" },
    { t: "label", at: [45, 125], text: "Retest", tone: "muted", pos: "above" },
    { t: "arrow", from: [48, 125.5], to: [48, 94.5], tone: "bear", label: "Height" },
    { t: "level", y: 124, kind: "entry", from: 39 },
    { t: "level", y: 142.5, kind: "stop", from: 34 },
    { t: "level", y: 94, kind: "target", from: 39 },
  ],
};

const inverseHeadAndShoulders: Diagram = {
  ...mirror(
    headAndShoulders,
    252,
    { Break: "Breakout" },
    "Downtrend forming a left shoulder, a lower head and a higher right shoulder below a flat neckline, then a close above the neckline, a retest from above and a rise equal to the pattern's height.",
  ),
  candles: candlesFromPath(
    HS_PATH.map(([i, p]): Pt => [i, 252 - p]),
    { seed: 11 },
  ),
};

/* ---------- Double Top / Bottom ---------- */

const DT_PATH: Pt[] = [
  [0, 104],
  [5, 120],
  [11, 150],
  [16, 137],
  [20, 128],
  [25, 140],
  [29, 150],
  [33, 138],
  [36, 125],
  [38, 122],
  [41, 127],
  [50, 104],
];

const doubleTop: Diagram = {
  candles: candlesFromPath(DT_PATH, { seed: 5 }),
  alt: "Uptrend that peaks twice at the same price with a trough between them, then closes below the trough's neckline, retests it and falls by the pattern's height.",
  marks: [
    { t: "label", at: [11, 150], text: "Top 1", tone: "acc" },
    { t: "label", at: [29, 150], text: "Top 2", tone: "acc" },
    { t: "line", from: [9, 150], to: [31, 150], tone: "muted", dash: true },
    { t: "line", from: [17, 128], to: [47, 128], tone: "acc", label: "Neckline" },
    { t: "arrow", from: [20, 149.5], to: [20, 128.5], tone: "muted", label: "Height" },
    { t: "label", at: [38, 122], text: "Break", tone: "bear", pos: "below" },
    { t: "arrow", from: [44, 127.5], to: [44, 106.5], tone: "bear", label: "Height" },
    { t: "level", y: 126, kind: "entry", from: 36 },
    { t: "level", y: 152, kind: "stop", from: 29 },
    { t: "level", y: 106, kind: "target", from: 36 },
  ],
};

const doubleBottom: Diagram = {
  ...mirror(
    doubleTop,
    254,
    { "Top 1": "Bottom 1", "Top 2": "Bottom 2", Break: "Breakout" },
    "Downtrend that bottoms twice at the same price with a peak between them, then closes above the peak's neckline, retests it and rises by the pattern's height.",
  ),
  candles: candlesFromPath(
    DT_PATH.map(([i, p]): Pt => [i, 254 - p]),
    { seed: 9 },
  ),
};

export const CHART_PATTERNS: Pattern[] = [
  {
    slug: "head-and-shoulders",
    name: "Head and Shoulders",
    aka: ["H&S top"],
    category: "chart-patterns",
    bias: "bearish",
    kind: "reversal",
    summary: "Three peaks with the middle one highest: an uptrend that is running out of buyers and may reverse down.",
    identify: [
      "Appears after a clear uptrend.",
      "Left shoulder: a peak, then a pullback.",
      "Head: a higher peak, then a pullback to about the same low.",
      "Right shoulder: a lower peak, roughly level with the left shoulder.",
      "Neckline: the line joining the two pullback lows. It can be flat or slightly sloped.",
    ],
    psychology: [
      "At the head, buyers push to a new high but cannot hold it.",
      "At the right shoulder, buyers fail to reach the previous high, so the trend of higher highs ends.",
      "A close below the neckline shows sellers are now in control.",
    ],
    confirmation: [
      "A candle closes below the neckline. A wick through it is not enough.",
      "Volume usually shrinks across the right shoulder and rises on the break.",
      "Price often returns to the neckline from below (retest) and is rejected.",
    ],
    trade: {
      entry: "Sell on the close below the neckline, or on the rejected retest of the neckline.",
      stopLoss: "Above the right shoulder.",
      target: "Height from the head to the neckline, projected down from the break point.",
    },
    invalidation: [
      "Price closes back above the neckline after the break.",
      "Price makes a new high above the right shoulder before breaking down.",
      "Mistake: selling the right shoulder before the neckline breaks. Many H&S shapes never complete.",
    ],
    related: ["inverse-head-and-shoulders", "double-top"],
    diagram: headAndShoulders,
  },
  {
    slug: "inverse-head-and-shoulders",
    name: "Inverse Head and Shoulders",
    aka: ["Head and shoulders bottom", "Reverse H&S"],
    category: "chart-patterns",
    bias: "bullish",
    kind: "reversal",
    summary: "Three troughs with the middle one lowest: a downtrend that is running out of sellers and may reverse up.",
    identify: [
      "Appears after a clear downtrend.",
      "Left shoulder: a low, then a bounce.",
      "Head: a lower low, then a bounce to about the same high.",
      "Right shoulder: a higher low, roughly level with the left shoulder.",
      "Neckline: the line joining the two bounce highs.",
    ],
    psychology: [
      "At the head, sellers push to a new low but buyers absorb it.",
      "At the right shoulder, sellers fail to reach the previous low, so the trend of lower lows ends.",
      "A close above the neckline shows buyers are now in control.",
    ],
    confirmation: [
      "A candle closes above the neckline.",
      "Volume rises on the breakout. Bottoms need buying volume more than tops need selling volume.",
      "A pullback to the neckline that holds as support.",
    ],
    trade: {
      entry: "Buy on the close above the neckline, or on the retest that holds.",
      stopLoss: "Below the right shoulder.",
      target: "Height from the head to the neckline, projected up from the breakout.",
    },
    invalidation: [
      "Price closes back below the neckline after the breakout.",
      "Price makes a new low below the right shoulder.",
      "Mistake: buying a breakout on weak volume, which often fails.",
    ],
    related: ["head-and-shoulders", "double-bottom"],
    diagram: inverseHeadAndShoulders,
  },
  {
    slug: "double-top",
    name: "Double Top",
    aka: ["M pattern"],
    category: "chart-patterns",
    bias: "bearish",
    kind: "reversal",
    summary:
      "Two peaks at about the same price shaped like an M: buyers fail twice at one level and the trend may turn down.",
    identify: [
      "Appears after an uptrend.",
      "Two peaks at about the same price (within 1–3%).",
      "A clear trough between them. Its low is the neckline.",
      "The peaks are usually a few weeks apart on a daily chart, not a few candles.",
    ],
    psychology: [
      "The first peak meets sellers and price pulls back.",
      "Buyers try again but sellers defend the same level.",
      "Breaking the trough's low means the pullback buyers are now losing money, and they sell too.",
    ],
    confirmation: [
      "A close below the neckline. Until then, it is only a range.",
      "Lower volume on the second peak than the first.",
      "A failed retest of the neckline from below.",
    ],
    trade: {
      entry: "Sell on the close below the neckline, or on the failed retest.",
      stopLoss: "Above the higher of the two peaks.",
      target: "Height from the peaks to the neckline, projected down from the break.",
    },
    invalidation: [
      "Price closes above both peaks. That is a breakout, not a top.",
      "Price closes back above the neckline soon after breaking it.",
      "Mistake: calling every pair of equal highs a double top before the neckline breaks.",
    ],
    related: ["double-bottom", "head-and-shoulders"],
    diagram: doubleTop,
  },
  {
    slug: "double-bottom",
    name: "Double Bottom",
    aka: ["W pattern"],
    category: "chart-patterns",
    bias: "bullish",
    kind: "reversal",
    summary:
      "Two lows at about the same price shaped like a W: sellers fail twice at one level and the trend may turn up.",
    identify: [
      "Appears after a downtrend.",
      "Two lows at about the same price (within 1–3%).",
      "A clear bounce between them. Its high is the neckline.",
      "The second low can sit slightly above or below the first.",
    ],
    psychology: [
      "The first low meets buyers and price bounces.",
      "Sellers try again but buyers defend the same level.",
      "Breaking the bounce high traps late sellers, whose stop-losses add buying.",
    ],
    confirmation: [
      "A close above the neckline.",
      "Volume rising on the second low's bounce and on the breakout.",
      "A pullback to the neckline that holds.",
    ],
    trade: {
      entry: "Buy on the close above the neckline, or on the retest that holds.",
      stopLoss: "Below the lower of the two lows.",
      target: "Height from the lows to the neckline, projected up from the breakout.",
    },
    invalidation: [
      "Price closes below both lows.",
      "Price falls back below the neckline after the breakout.",
      "Mistake: buying at the second low before the neckline breaks.",
    ],
    related: ["double-top", "inverse-head-and-shoulders"],
    diagram: doubleBottom,
  },
];
