import { mirror, mirrorPath, pathChart } from "@/lib/candles";
import type { Diagram, Pattern, Pt } from "@/content/learn/types";

/* ---------- Buy-side / Sell-side Liquidity ---------- */

const liquidityPools = pathChart(
  [
    [0, 128],
    [3, 139],
    [7, 124],
    [11, 140],
    [15, 121],
    [19, 138.5],
    [23, 122],
    [27, 139.5],
    [31, 130],
  ],
  [
    { t: "line", from: [3, 141], to: [31, 141], tone: "bull", dash: true, label: "Buy-side liquidity (BSL)" },
    {
      t: "line",
      from: [7, 120],
      to: [31, 120],
      tone: "bear",
      dash: true,
      label: "Sell-side liquidity (SSL)",
      labelPos: "below",
    },
  ],
  "A sideways market with swing highs and swing lows. Above the highs rests buy-side liquidity (buy stops); below the lows rests sell-side liquidity (sell stops).",
  { seed: 151, vol: 1.3 },
);

/* ---------- Equal Highs / Lows ---------- */

const EQ_PATH: Pt[] = [
  [0, 116],
  [5, 140],
  [9, 129],
  [14, 140],
  [19, 127],
  [25, 146],
  [27, 142],
];

const equalHighs = pathChart(
  EQ_PATH,
  [
    { t: "line", from: [5, 140], to: [24, 140], tone: "acc", dash: true },
    { t: "label", at: [9.5, 140], text: "Equal highs", tone: "acc" },
    { t: "label", at: [25, 146], text: "Taken", tone: "bull" },
    { t: "level", y: 129, kind: "entry", from: 19 },
    { t: "level", y: 126, kind: "stop", from: 19 },
    { t: "level", y: 140.5, kind: "target", from: 19 },
  ],
  "Price makes two highs at exactly the same price, pulls back, then rallies through them, taking the buy-side liquidity resting above.",
  { seed: 157, vol: 1.2 },
);

const equalLows = mirrorPath(
  equalHighs,
  EQ_PATH,
  256,
  { "Equal highs": "Equal lows" },
  "Price makes two lows at exactly the same price, bounces, then falls through them, taking the sell-side liquidity resting below.",
  { seed: 163, vol: 1.2 },
);

/* ---------- Liquidity Sweep ---------- */

const bullishSweep: Diagram = {
  candles: [
    [136, 138, 133, 134],
    [134, 135, 129, 130],
    [130, 131, 125, 126],
    [126, 131, 125.5, 130.5],
    [130.5, 133, 129, 132],
    [132, 132.5, 127, 128],
    [128, 129, 126, 127],
    [127, 128, 121.5, 127.5],
    [127.5, 133, 127, 132.5],
    [132.5, 137, 132, 136.5],
    [136.5, 140, 135.5, 139.5],
    [139.5, 143, 138.5, 142.5],
  ],
  alt: "Price dips below a previous swing low with a long lower wick, closes back above it, then rallies and breaks the recent high.",
  marks: [
    { t: "line", from: [2, 125], to: [8.4, 125], tone: "acc", dash: true },
    { t: "label", at: [2, 125], text: "Sell-side liquidity", tone: "acc", pos: "below" },
    { t: "label", at: [7, 121.5], text: "Sweep", tone: "bull", pos: "below" },
    { t: "line", from: [4, 133], to: [9, 133], tone: "bull", label: "CHoCH" },
    { t: "level", y: 128, kind: "entry", from: 7 },
    { t: "level", y: 121, kind: "stop", from: 7 },
    { t: "level", y: 143, kind: "target", from: 7 },
  ],
};

const bearishSweep = mirror(
  bullishSweep,
  266,
  { "Sell-side liquidity": "Buy-side liquidity" },
  "Price spikes above a previous swing high with a long upper wick, closes back below it, then falls and breaks the recent low.",
);

/* ---------- Inducement ---------- */

const bullishInducement: Diagram = {
  candles: [
    [120, 126, 119.5, 125.5],
    [125.5, 132, 125, 131.5],
    [131.5, 138, 131, 137.5],
    [137.5, 140, 136, 139],
    [139, 139.5, 134, 135],
    [135, 136, 132, 133],
    [133, 136.5, 132.5, 136],
    [136, 136.5, 131, 131.5],
    [131.5, 132, 125.5, 126.5],
    [126.5, 133, 126, 132.5],
    [132.5, 139, 132, 138.5],
    [138.5, 144, 138, 143.5],
  ],
  alt: "After a rally, price pulls back and forms a small internal low above a deeper zone. Price breaks that small low, taps the zone below and then rallies to a new high.",
  marks: [
    { t: "zone", x1: 0, x2: 11, y1: 122, y2: 127, tone: "bull", label: "POI" },
    { t: "line", from: [5, 132], to: [8.4, 132], tone: "muted", dash: true },
    { t: "label", at: [5, 132], text: "Inducement", tone: "acc", pos: "below" },
    { t: "label", at: [3, 140], text: "Swing high", tone: "acc" },
    { t: "level", y: 127, kind: "entry", from: 8 },
    { t: "level", y: 121.5, kind: "stop", from: 8 },
    { t: "level", y: 144, kind: "target", from: 8 },
  ],
};

const bearishInducement = mirror(
  bullishInducement,
  264,
  { "Swing high": "Swing low" },
  "After a fall, price bounces and forms a small internal high below a higher zone. Price breaks that small high, taps the zone above and then falls to a new low.",
);

export const LIQUIDITY: Pattern[] = [
  {
    slug: "liquidity",
    name: "Buy-side and Sell-side Liquidity",
    aka: ["BSL", "SSL", "Liquidity pools"],
    category: "smart-money-concepts",
    bias: "neutral",
    kind: "liquidity",
    summary:
      "Clusters of stop-loss and breakout orders resting above swing highs (buy-side) and below swing lows (sell-side): the fuel large players need.",
    identify: [
      "Buy-side liquidity (BSL) sits above swing highs: stop-losses of short sellers and buy orders of breakout traders.",
      "Sell-side liquidity (SSL) sits below swing lows: stop-losses of buyers and sell orders of breakdown traders.",
      "The more obvious the high or low, the more orders are likely resting there.",
    ],
    psychology: [
      "A large buyer needs many sellers to fill a big order. Stops below a low provide them.",
      "So price often runs to a pool of liquidity before turning.",
      "Liquidity is both a target (where price is drawn) and a trap (where reversals start).",
    ],
    confirmation: [
      "Highs and lows that are clearly visible, especially equal highs or lows.",
      "Higher-timeframe highs and lows hold more liquidity than intraday ones.",
    ],
    trade: {
      entry: "Not an entry by itself. Use pools to choose targets and to watch for sweeps.",
      stopLoss: "Avoid placing your own stop exactly at an obvious pool. Give it room beyond.",
      target: "The nearest opposing pool: buy-side liquidity for longs, sell-side for shorts.",
    },
    invalidation: [
      "Once a pool is taken, it is gone; the next pool becomes the target.",
      "Mistake: assuming every high must be swept before price can turn.",
    ],
    related: ["equal-highs-lows", "liquidity-sweep", "inducement"],
    diagram: liquidityPools,
  },
  {
    slug: "equal-highs-lows",
    name: "Equal Highs and Lows",
    aka: ["EQH", "EQL", "Double tops and bottoms (SMC)"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "liquidity",
    summary:
      "Two or more highs (or lows) at the same price: an obvious pool of stops that price is often drawn to and runs through.",
    identify: [
      "Equal highs (EQH): two or more swing highs at, or very near, the same price.",
      "Equal lows (EQL): two or more swing lows at, or very near, the same price.",
      "They look like strong resistance or support to most traders.",
    ],
    psychology: [
      "Many traders place stops just beyond the level, so a large pool of orders builds up.",
      "That pool attracts price: large players use it to fill their orders.",
      "Where classic analysis sees a double top, SMC sees a target.",
    ],
    confirmation: [
      "The highs (or lows) are clean and clearly matching.",
      "The higher-timeframe trend points towards them.",
    ],
    trade: {
      entry: "With the trend, on a pullback, aiming at the equal highs (or lows).",
      stopLoss: "Beyond the pullback's swing.",
      target: "Just beyond the equal highs (or lows), where the stops rest.",
    },
    invalidation: [
      "Price runs through the level and reverses hard. That turns it into a liquidity sweep.",
      "Mistake: placing your own stop exactly at an equal high or low.",
    ],
    related: ["liquidity", "liquidity-sweep", "double-top", "double-bottom"],
    diagram: equalHighs,
    altDiagram: equalLows,
  },
  {
    slug: "liquidity-sweep",
    name: "Liquidity Sweep",
    aka: ["Stop hunt", "Liquidity grab", "Raid", "Liquidity sweep and reclaim"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "liquidity",
    summary:
      "Price pokes beyond a swing high or low, triggers the stops resting there, then snaps back: often the start of a reversal.",
    identify: [
      "Bullish sweep: price trades below a swing low, then closes back above it, often leaving a long lower wick.",
      "Bearish sweep: price trades above a swing high, then closes back below it.",
      "The move beyond the level is brief, usually one or a few candles.",
    ],
    psychology: [
      "Stops below the low are triggered, creating a burst of selling.",
      "Large buyers absorb that selling to fill their orders.",
      "With the stops gone, little is left to push price lower, so it reverses.",
    ],
    confirmation: [
      "A close back inside the range, not just a wick.",
      "A change of character soon after, in the new direction.",
      "It happens at a higher-timeframe zone or in the discount (or premium) half of the range.",
    ],
    trade: {
      entry: "After the close back inside, or on the pullback after the change of character.",
      stopLoss: "Beyond the sweep's extreme wick.",
      target: "The opposite liquidity: the recent swing high for a bullish sweep.",
    },
    invalidation: [
      "Price closes and holds beyond the level. Then it was a real break, not a sweep.",
      "Mistake: buying every new low in the hope that it is a sweep, without waiting for the close back inside.",
    ],
    related: ["liquidity", "change-of-character", "breaker-block", "inducement"],
    diagram: bullishSweep,
    altDiagram: bearishSweep,
    inEdge: {
      text: "The Chart Workspace's SMC overlay marks liquidity sweeps on the chart: BSL Swept above highs and SSL Swept below lows.",
      href: "/charts",
      label: "See the Chart Workspace",
    },
  },
  {
    slug: "inducement",
    name: "Inducement",
    aka: ["IDM"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "liquidity",
    summary:
      "A small, tempting swing that forms just before the real zone: early traders enter there, and their stops are taken before price turns.",
    identify: [
      "After a break of structure, price pulls back towards a point of interest (POI), such as an order block.",
      "On the way, it forms a small internal swing low (bullish case) above the POI.",
      "That small low is the inducement. Price breaks it, reaches the POI and then reverses.",
    ],
    psychology: [
      "Early buyers see the small low as support and buy there.",
      "Their stops sit just below it, creating liquidity.",
      "Price takes that liquidity on the way into the real zone, then moves in the trend's direction.",
    ],
    confirmation: [
      "The inducement low is swept before price reaches the POI.",
      "Price reacts at the POI, ideally with a lower-timeframe change of character.",
    ],
    trade: {
      entry: "At the POI below the inducement, after the inducement has been swept.",
      stopLoss: "Beyond the POI.",
      target: "The swing high (bullish) or swing low (bearish) that the pullback started from, or beyond.",
    },
    invalidation: [
      "Price closes through the POI.",
      "Mistake: buying the inducement low itself, which is exactly the trade it is meant to trap.",
    ],
    related: ["liquidity-sweep", "order-block", "liquidity"],
    diagram: bullishInducement,
    altDiagram: bearishInducement,
  },
];
