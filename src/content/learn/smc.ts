import { mirror } from "@/lib/candles";
import type { Diagram, Pattern } from "@/content/learn/types";

const bullishOrderBlock: Diagram = {
  candles: [
    [140, 141, 134, 135],
    [135, 138, 133, 137],
    [137, 138, 130, 131],
    [131, 133, 127, 128],
    [128, 131, 126, 130],
    [130, 135, 129, 134],
    [134, 136, 131, 132],
    [132, 133, 126, 127],
    [127, 128, 120, 121],
    [121, 131, 120.5, 130.5],
    [130.5, 139, 130, 138.5],
    [138.5, 142, 137, 141],
    [141, 142, 136, 137],
    [137, 138, 131, 132],
    [132, 133, 126, 127],
    [127, 133, 125.5, 132.5],
    [132.5, 140, 132, 139],
    [139, 146, 138, 145],
    [145, 149, 143, 148],
  ],
  alt: "The last red candle before a strong rally is boxed as a bullish order block. The rally breaks the previous swing high (break of structure), then price returns into the box and bounces.",
  marks: [
    { t: "zone", x1: 8, x2: 18, y1: 120, y2: 128, tone: "bull", label: "Bullish OB" },
    { t: "line", from: [6, 136], to: [10.6, 136], tone: "acc", label: "BOS" },
    { t: "label", at: [8, 120], text: "Last down candle", tone: "bull", pos: "below" },
    { t: "label", at: [14, 126], text: "Retest", tone: "muted", pos: "below" },
    { t: "level", y: 128, kind: "entry", from: 14 },
    { t: "level", y: 119, kind: "stop", from: 8 },
    { t: "level", y: 149, kind: "target", from: 14 },
  ],
};

const bearishOrderBlock = mirror(
  bullishOrderBlock,
  270,
  { "Bullish OB": "Bearish OB", "Last down candle": "Last up candle" },
  "The last green candle before a sharp drop is boxed as a bearish order block. The drop breaks the previous swing low (break of structure), then price returns into the box and falls again.",
);

const bullishFvg: Diagram = {
  candles: [
    [120, 122, 117, 118],
    [118, 121, 116, 120],
    [120, 123, 119, 122],
    [122, 124, 120, 121],
    [121, 124, 120, 123.5],
    [123.5, 137, 123, 136],
    [136, 141, 131, 140],
    [140, 143, 138, 142],
    [142, 143, 136, 137],
    [137, 138, 131, 132],
    [132, 133, 127, 129],
    [129, 135, 128, 134],
    [134, 141, 133, 140],
    [140, 146, 139, 145],
    [145, 148, 143, 147],
  ],
  alt: "A large green candle leaves a gap between the high of the candle before it and the low of the candle after it. Price later returns into that gap, reaches its midpoint and rallies.",
  marks: [
    { t: "zone", x1: 4, x2: 14, y1: 124, y2: 131, tone: "bull", label: "Bullish FVG" },
    { t: "line", from: [6.5, 127.5], to: [14, 127.5], tone: "muted", dash: true, label: "50% (CE)", labelAt: "start" },
    { t: "label", at: [4, 120], text: "C1", tone: "acc", pos: "below" },
    { t: "label", at: [5, 123], text: "C2", tone: "acc", pos: "below" },
    { t: "label", at: [6, 141], text: "C3", tone: "acc" },
    { t: "level", y: 127.5, kind: "entry", from: 9 },
    { t: "level", y: 119.5, kind: "stop", from: 4 },
    { t: "level", y: 148, kind: "target", from: 10 },
  ],
};

const bearishFvg = mirror(
  bullishFvg,
  264,
  { "Bullish FVG": "Bearish FVG" },
  "A large red candle leaves a gap between the low of the candle before it and the high of the candle after it. Price later returns into that gap, reaches its midpoint and falls again.",
);

export const SMC: Pattern[] = [
  {
    slug: "order-block",
    name: "Order Block",
    aka: ["OB", "Bullish order block", "Bearish order block"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "zone",
    summary:
      "The last opposite candle before a strong move that breaks structure: a zone where large orders were likely placed, which price often revisits.",
    identify: [
      "Bullish OB: the last red candle before a strong rally. Bearish OB: the last green candle before a sharp drop.",
      "The move away from it is fast and large (displacement), often leaving a fair value gap.",
      "The move breaks a recent swing high or low (break of structure). Without the break, it is just a candle.",
      "The zone is usually drawn from that candle's high to its low. Some traders use only the body.",
    ],
    psychology: [
      "Large players cannot fill big orders at one price without moving it, so they build positions inside a zone.",
      "The strong move shows that orders were filled there. Some orders are often left unfilled.",
      "When price returns, the remaining orders can defend the zone again.",
    ],
    confirmation: [
      "The zone has not been revisited yet (unmitigated). The first touch is the strongest.",
      "It sits in the discount half of the range for a bullish OB, the premium half for a bearish OB.",
      "Price reacts on a lower timeframe inside the zone, for example a small change of character.",
    ],
    trade: {
      entry: "On the first return into the zone, at its edge or its 50% level.",
      stopLoss: "Just beyond the far side of the order block.",
      target: "The next liquidity: the recent swing high for a bullish OB, the recent swing low for a bearish one.",
    },
    invalidation: [
      "A candle closes through the far side of the zone. It may then flip into a breaker block.",
      "Zones that have already been tested several times get weaker each time.",
      "Mistake: marking every last opposite candle. Without displacement and a break of structure, it is not an order block.",
    ],
    related: ["fair-value-gap"],
    diagram: bullishOrderBlock,
    altDiagram: bearishOrderBlock,
    inEdge: {
      text: "The Chart Workspace's SMC overlay shades bullish and bearish order blocks automatically, drawing each one only from the candles available when it formed.",
      href: "/charts",
      label: "See the Chart Workspace",
    },
  },
  {
    slug: "fair-value-gap",
    name: "Fair Value Gap",
    aka: ["FVG", "Imbalance"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "zone",
    summary:
      "A three-candle gap where price moved so fast that the wicks of candles 1 and 3 do not overlap: an imbalance price often returns to fill.",
    identify: [
      "Look at three candles in a row (C1, C2, C3), where C2 is a large candle.",
      "Bullish FVG: C1's high is below C3's low. The space between them is the gap.",
      "Bearish FVG: C1's low is above C3's high.",
      "The midpoint of the gap is called the consequent encroachment (CE).",
    ],
    psychology: [
      "In the gap, price traded in only one direction, so few orders were matched there.",
      "Price often comes back to trade through it and find the orders it skipped.",
      "If the gap holds, the original move is likely to continue.",
    ],
    confirmation: [
      "C2 is clearly larger than the candles around it (displacement).",
      "The gap formed in the direction of the higher-timeframe trend.",
      "Price respects the 50% level of the gap and closes back out of it.",
    ],
    trade: {
      entry: "A limit order at the near edge or the 50% (CE) level of the gap.",
      stopLoss: "Beyond C1's low for a bullish gap, or beyond C1's high for a bearish one.",
      target: "The next swing high or low, or the opposite liquidity.",
    },
    invalidation: [
      "A candle closes fully through the gap. It may then act as an inverse FVG in the other direction.",
      "Tiny gaps on low timeframes fill constantly and mean little.",
      "Mistake: trading every gap against the main trend.",
    ],
    related: ["order-block"],
    diagram: bullishFvg,
    altDiagram: bearishFvg,
    inEdge: {
      text: "The Chart Workspace's SMC overlay shades fair value gaps as boxes and tracks how much of each gap price has filled.",
      href: "/charts",
      label: "See the Chart Workspace",
    },
  },
];
