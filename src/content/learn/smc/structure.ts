import { mirror, mirrorPath, pathChart } from "@/lib/candles";
import type { Diagram, Mark, Pattern, Pt } from "@/content/learn/types";

/** Dashed muted lines joining consecutive swing points, to show the zig-zag of structure. */
const zigzag = (pts: Pt[]): Mark[] =>
  pts.slice(1).map((p, i) => ({ t: "line", from: pts[i], to: p, tone: "muted", dash: true }) as Mark);

/* ---------- Market Structure ---------- */

const MS_PATH: Pt[] = [
  [0, 102],
  [3, 98],
  [7, 118],
  [10, 108],
  [14, 128],
  [17, 118],
  [21, 138],
  [24, 128],
  [28, 148],
  [30, 144],
];

const bullishStructure = pathChart(
  MS_PATH,
  [
    ...zigzag(MS_PATH.slice(1, 9)),
    { t: "label", at: [3, 98], text: "L", tone: "acc", pos: "below" },
    { t: "label", at: [7, 118], text: "H", tone: "acc" },
    { t: "label", at: [10, 108], text: "HL", tone: "bull", pos: "below" },
    { t: "label", at: [14, 128], text: "HH", tone: "bull" },
    { t: "label", at: [17, 118], text: "HL", tone: "bull", pos: "below" },
    { t: "label", at: [21, 138], text: "HH", tone: "bull" },
    { t: "label", at: [24, 128], text: "HL", tone: "bull", pos: "below" },
    { t: "label", at: [28, 148], text: "HH", tone: "bull" },
  ],
  "An uptrend drawn as a zig-zag: each swing high is higher than the last (HH) and each swing low is higher than the last (HL).",
  { seed: 101, vol: 1.3 },
);

const bearishStructure = mirrorPath(
  bullishStructure,
  MS_PATH,
  246,
  { L: "H", H: "L", HL: "LH", HH: "LL" },
  "A downtrend drawn as a zig-zag: each swing high is lower than the last (LH) and each swing low is lower than the last (LL).",
  { seed: 103, vol: 1.3 },
);

/* ---------- Break of Structure ---------- */

const BOS_PATH: Pt[] = [
  [0, 104],
  [3, 100],
  [7, 120],
  [10, 110],
  [14, 130],
  [17, 119],
  [20, 128],
  [22, 135],
  [24, 131],
  [28, 142],
];

const bullishBos = pathChart(
  BOS_PATH,
  [
    { t: "line", from: [7, 120], to: [12.5, 120], tone: "muted", label: "BOS" },
    { t: "line", from: [14, 130], to: [21.5, 130], tone: "bull", label: "BOS" },
    { t: "label", at: [14, 130], text: "Swing high", tone: "acc" },
    { t: "label", at: [17, 119], text: "HL", tone: "bull", pos: "below" },
  ],
  "An uptrend in which price closes above the previous swing high twice; each break of the old high is marked BOS.",
  { seed: 107, vol: 1.3 },
);

const bearishBos = mirrorPath(
  bullishBos,
  BOS_PATH,
  242,
  { "Swing high": "Swing low", HL: "LH" },
  "A downtrend in which price closes below the previous swing low twice; each break of the old low is marked BOS.",
  { seed: 109, vol: 1.3 },
);

/* ---------- Change of Character ---------- */

const CHOCH_PATH: Pt[] = [
  [0, 146],
  [3, 150],
  [7, 132],
  [10, 142],
  [14, 124],
  [17, 134],
  [21, 116],
  [26, 138],
  [29, 128],
  [34, 148],
];

const bullishChoch = pathChart(
  CHOCH_PATH,
  [
    { t: "label", at: [10, 142], text: "LH", tone: "bear" },
    { t: "label", at: [14, 124], text: "LL", tone: "bear", pos: "below" },
    { t: "label", at: [17, 134], text: "LH", tone: "bear" },
    { t: "label", at: [21, 116], text: "LL", tone: "bear", pos: "below" },
    { t: "line", from: [17, 134], to: [25, 134], tone: "bull", label: "CHoCH" },
    { t: "label", at: [29, 128], text: "HL", tone: "bull", pos: "below" },
    { t: "level", y: 130, kind: "entry", from: 27 },
    { t: "level", y: 115, kind: "stop", from: 21 },
    { t: "level", y: 148, kind: "target", from: 27 },
  ],
  "A downtrend of lower highs and lower lows, until price closes above the last lower high (CHoCH), then makes a higher low and rises.",
  { seed: 113, vol: 1.3 },
);

const bearishChoch = mirrorPath(
  bullishChoch,
  CHOCH_PATH,
  266,
  { LH: "HL", LL: "HH", HL: "LH" },
  "An uptrend of higher highs and higher lows, until price closes below the last higher low (CHoCH), then makes a lower high and falls.",
  { seed: 127, vol: 1.3 },
);

/* ---------- Displacement ---------- */

const bullishDisplacement: Diagram = {
  candles: [
    [120, 122, 118, 121],
    [121, 123, 119, 120],
    [120, 122, 118.5, 121.5],
    [121.5, 123, 120, 122],
    [122, 123.5, 120.5, 121],
    [121, 128, 120.8, 127.8],
    [127.8, 136, 127.5, 135.5],
    [135.5, 142, 135, 141.5],
    [141.5, 143, 138.5, 139],
    [139, 140.5, 134.5, 137.5],
    [137.5, 142, 137, 141.5],
    [141.5, 146, 141, 145.5],
  ],
  alt: "A quiet sideways range, then three large green candles in a row that leave a fair value gap; price later dips into the gap and continues up.",
  marks: [
    { t: "line", from: [0, 123.5], to: [6, 123.5], tone: "muted", dash: true, label: "Range high", labelAt: "start" },
    { t: "focus", from: 5, to: 7 },
    { t: "label", at: [7, 142], text: "Displacement", tone: "bull" },
    { t: "zone", x1: 5, x2: 11, y1: 128, y2: 135, tone: "bull", label: "FVG" },
    { t: "level", y: 135, kind: "entry", from: 8 },
    { t: "level", y: 127, kind: "stop", from: 5 },
    { t: "level", y: 146, kind: "target", from: 8 },
  ],
};

const bearishDisplacement = mirror(
  bullishDisplacement,
  262,
  { "Range high": "Range low" },
  "A quiet sideways range, then three large red candles in a row that leave a fair value gap; price later bounces into the gap and continues down.",
);

export const STRUCTURE: Pattern[] = [
  {
    slug: "market-structure",
    name: "Market Structure",
    aka: ["HH HL LH LL", "Swing structure", "Higher high and higher low", "Lower high and lower low"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "structure",
    summary:
      "The sequence of swing highs and lows: higher highs and higher lows make an uptrend, lower highs and lower lows a downtrend.",
    identify: [
      "Mark each swing high and swing low, the turning points of price.",
      "Uptrend (bullish structure): higher highs (HH) and higher lows (HL).",
      "Downtrend (bearish structure): lower highs (LH) and lower lows (LL).",
      "When neither pattern holds, the market is ranging.",
    ],
    psychology: [
      "In an uptrend, buyers step in at higher prices on every dip.",
      "In a downtrend, sellers step in at lower prices on every bounce.",
      "Every other SMC idea, from BOS to order blocks, is read against this structure.",
    ],
    confirmation: [
      "Use closing prices, not just wicks, to decide whether a high or low has been broken.",
      "Check a higher timeframe first. Its structure sets the main direction.",
    ],
    trade: {
      entry:
        "Trade with the structure: buy pullbacks to higher lows in an uptrend, sell bounces to lower highs in a downtrend.",
      stopLoss: "Beyond the most recent swing low (uptrend) or swing high (downtrend).",
      target: "The next swing high or low in the direction of the trend.",
    },
    invalidation: [
      "In an uptrend, a close below the last higher low breaks the structure (a change of character).",
      "Mistake: marking every tiny wiggle as a swing. Pick one timeframe and use clear turning points.",
    ],
    related: ["break-of-structure", "change-of-character", "premium-and-discount"],
    diagram: bullishStructure,
    altDiagram: bearishStructure,
  },
  {
    slug: "break-of-structure",
    name: "Break of Structure",
    aka: ["BOS"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "structure",
    summary:
      "Price closes beyond the last swing high in an uptrend (or swing low in a downtrend): the trend is continuing.",
    identify: [
      "Bullish BOS: in an uptrend, a candle closes above the most recent swing high.",
      "Bearish BOS: in a downtrend, a candle closes below the most recent swing low.",
      "It is a continuation signal: the break is in the same direction as the trend.",
    ],
    psychology: [
      "Breaking the old high shows buyers still have enough strength to push on.",
      "Stops resting above the old high are triggered, adding fuel to the move.",
      "The move that caused the break often leaves an order block or fair value gap behind it.",
    ],
    confirmation: [
      "A candle body closes beyond the level. A wick alone is not a break.",
      "The breaking move is strong (displacement), not a slow drift.",
    ],
    trade: {
      entry: "After the BOS, wait for a pullback into the order block or fair value gap that caused it.",
      stopLoss: "Beyond that order block or the swing that started the break.",
      target: "The next swing high or low, or the next pool of liquidity.",
    },
    invalidation: [
      "Price quickly closes back inside the old range, which makes it a failed break or a liquidity sweep.",
      "Mistake: buying the breakout candle itself, far from any zone, with a wide stop.",
    ],
    related: ["change-of-character", "market-structure", "order-block", "displacement"],
    diagram: bullishBos,
    altDiagram: bearishBos,
    inEdge: {
      text: "The Chart Workspace's SMC overlay marks each break of structure on the chart as price closes beyond the prior swing high or low.",
      href: "/charts",
      label: "See the Chart Workspace",
    },
  },
  {
    slug: "change-of-character",
    name: "Change of Character",
    aka: ["CHoCH", "CHOCH", "Market structure shift", "MSS"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "structure",
    summary:
      "The first break against the trend: price closes above the last lower high in a downtrend (or below the last higher low in an uptrend).",
    identify: [
      "Bullish CHoCH: in a downtrend, a candle closes above the most recent lower high.",
      "Bearish CHoCH: in an uptrend, a candle closes below the most recent higher low.",
      "It is the first sign that the trend may be reversing.",
    ],
    psychology: [
      "The side that was in control fails to defend its last swing.",
      "The other side has taken over for now, but a single CHoCH is not yet a new trend.",
    ],
    confirmation: [
      "A body close beyond the swing, made with strong candles.",
      "A higher low after a bullish CHoCH (or a lower high after a bearish one).",
      "It forms at a higher-timeframe zone, such as an order block or after a liquidity sweep.",
    ],
    trade: {
      entry: "On the pullback after the CHoCH, at the new higher low or the order block that caused the break.",
      stopLoss: "Beyond the extreme low (or high) of the old trend.",
      target: "The next opposing liquidity, such as the last major swing high.",
    },
    invalidation: [
      "Price makes a new extreme in the old trend's direction after the CHoCH.",
      "Mistake: treating a CHoCH on a 1-minute chart as a reversal of a daily trend.",
    ],
    related: ["break-of-structure", "market-structure", "liquidity-sweep"],
    diagram: bullishChoch,
    altDiagram: bearishChoch,
    inEdge: {
      text: "The Chart Workspace's SMC overlay marks a change of character when structure shifts from lower highs to higher highs, or the reverse.",
      href: "/charts",
      label: "See the Chart Workspace",
    },
  },
  {
    slug: "displacement",
    name: "Displacement",
    aka: ["Impulse move"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "structure",
    summary:
      "A burst of large, one-directional candles that moves price far and fast: the footprint of heavy buying or selling.",
    identify: [
      "Two or more candles with large bodies and small wicks, all in one direction.",
      "The candles are clearly bigger than those before them.",
      "It usually leaves a fair value gap and often breaks structure.",
    ],
    psychology: [
      "Only large orders can move price this far this quickly.",
      "The move shows intent: one side is willing to pay up to get filled.",
      "The zones it leaves behind (order block, fair value gap) are where price often returns.",
    ],
    confirmation: ["It breaks a swing high or low (BOS or CHoCH).", "It leaves at least one fair value gap."],
    trade: {
      entry: "On the pullback into the fair value gap or order block the displacement left behind.",
      stopLoss: "Beyond the start of the displacement.",
      target: "The next swing high or low, or the next liquidity pool.",
    },
    invalidation: [
      "Price gives back the whole displacement move.",
      "Mistake: chasing the displacement candles themselves instead of waiting for the pullback.",
    ],
    related: ["fair-value-gap", "order-block", "break-of-structure"],
    diagram: bullishDisplacement,
    altDiagram: bearishDisplacement,
  },
];
