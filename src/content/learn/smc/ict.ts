import { pair, pathChart, pathPair } from "@/lib/candles";
import type { Pattern } from "@/content/learn/types";

/* ---------- Balanced Price Range ---------- */

const bpr = pair(
  {
    candles: [
      [140, 141, 136.5, 137],
      [137, 137.5, 128, 128.5],
      [128.5, 131, 126, 127],
      [127, 129, 124, 128],
      [128, 137.5, 127.5, 137],
      [137, 141, 133, 140],
      [140, 142, 138, 139],
      [139, 139.5, 132, 132.5],
      [132.5, 140, 131.5, 139.5],
      [139.5, 145, 139, 144.5],
      [144.5, 148, 144, 147.5],
    ],
    alt: "A sharp drop leaves a bearish fair value gap, then a sharp rally leaves a bullish fair value gap at the same prices. Their overlap is the balanced price range, which price later retests and bounces from.",
    marks: [
      { t: "zone", x1: 0, x2: 2, y1: 131, y2: 136.5, tone: "bear" },
      { t: "zone", x1: 3, x2: 5, y1: 129, y2: 133, tone: "bull" },
      { t: "zone", x1: 5, x2: 10, y1: 131, y2: 133, tone: "acc", label: "BPR" },
      { t: "label", at: [0, 141], text: "Bearish FVG", tone: "bear" },
      { t: "label", at: [3, 124], text: "Bullish FVG", tone: "bull", pos: "below" },
      { t: "level", y: 133, kind: "entry", from: 7 },
      { t: "level", y: 128.5, kind: "stop", from: 7 },
      { t: "level", y: 148, kind: "target", from: 7 },
    ],
  },
  {
    axis: 270,
    rename: { "Bearish FVG": "Bullish FVG", "Bullish FVG": "Bearish FVG" },
    alt: "A sharp rally leaves a bullish fair value gap, then a sharp drop leaves a bearish fair value gap at the same prices. Their overlap is the balanced price range, which price later retests and falls from.",
  },
);

/* ---------- Rejection Block ---------- */

const rejection = pair(
  {
    candles: [
      [140, 141, 135, 136],
      [136, 137, 130, 131],
      [131, 132, 121, 129.5],
      [129.5, 131, 122, 130.5],
      [130.5, 136, 130, 135.5],
      [135.5, 139, 134.5, 138.5],
      [138.5, 139, 131, 131.5],
      [131.5, 132, 126, 130.5],
      [130.5, 137, 130, 136.5],
      [136.5, 142, 136, 141.5],
    ],
    alt: "A swing low made of candles with long lower wicks. The area between the lowest body and the lowest wick is the rejection block; price returns into it and bounces.",
    marks: [
      { t: "zone", x1: 2, x2: 9, y1: 121, y2: 129.5, tone: "bull", label: "Rejection block" },
      { t: "label", at: [2.5, 121], text: "Long lower wicks", tone: "acc", pos: "below" },
      { t: "level", y: 129.5, kind: "entry", from: 7 },
      { t: "level", y: 120.5, kind: "stop", from: 2 },
      { t: "level", y: 142, kind: "target", from: 7 },
    ],
  },
  {
    axis: 262,
    rename: { "Long lower wicks": "Long upper wicks" },
    alt: "A swing high made of candles with long upper wicks. The area between the highest body and the highest wick is the rejection block; price returns into it and falls.",
  },
);

/* ---------- Propulsion Block ---------- */

const propulsion = pair(
  {
    candles: [
      [130, 131, 125, 126],
      [126, 133, 125.5, 132.5],
      [132.5, 138, 132, 137.5],
      [137.5, 138, 131, 131.5],
      [131.5, 132, 128.5, 129.5],
      [129.5, 138, 129, 137.5],
      [137.5, 143, 137, 142.5],
      [142.5, 143, 135, 135.5],
      [135.5, 136, 131, 135],
      [135, 142, 134.5, 141.5],
      [141.5, 147, 141, 146.5],
    ],
    alt: "Price returns to an order block, where a down candle taps it and price launches higher. That down candle becomes the propulsion block, which price later retests before continuing up.",
    marks: [
      { t: "zone", x1: 0, x2: 4, y1: 125, y2: 131, tone: "muted", label: "Order block" },
      { t: "zone", x1: 4, x2: 10, y1: 128.5, y2: 132, tone: "bull", label: "Propulsion block" },
      { t: "level", y: 132, kind: "entry", from: 8 },
      { t: "level", y: 128, kind: "stop", from: 4 },
      { t: "level", y: 147, kind: "target", from: 8 },
    ],
  },
  {
    axis: 272,
    alt: "Price returns to an order block, where an up candle taps it and price drops. That up candle becomes the propulsion block, which price later retests before continuing down.",
  },
);

/* ---------- Internal and External Range Liquidity ---------- */

const rangeLiquidity = pathChart(
  [
    [0, 110],
    [3, 104],
    [10, 140],
    [14, 128],
    [16, 131],
    [19, 120],
    [26, 146],
  ],
  [
    {
      t: "line",
      from: [3, 104],
      to: [26, 104],
      tone: "bear",
      dash: true,
      label: "External: sell-side",
      labelPos: "below",
    },
    {
      t: "line",
      from: [10, 140],
      to: [26, 140],
      tone: "bull",
      dash: true,
      label: "External: buy-side",
      labelAt: "start",
    },
    { t: "zone", x1: 6, x2: 26, y1: 118, y2: 124, tone: "acc", label: "Internal: FVG" },
    { t: "level", y: 122, kind: "entry", from: 19 },
    { t: "level", y: 116, kind: "stop", from: 19 },
    { t: "level", y: 141, kind: "target", from: 19 },
  ],
  "A dealing range between a swing low and a swing high (external liquidity). Inside it, a fair value gap is internal liquidity. Price pulls back into the internal gap, then runs to the external high.",
  { seed: 301, vol: 1.3 },
);

/* ---------- Liquidity Void ---------- */

const liquidityVoid = pair(
  {
    candles: [
      [120, 122, 118.5, 121],
      [121, 122.5, 119.5, 120.5],
      [120.5, 129, 120, 128.5],
      [128.5, 137, 128, 136.5],
      [136.5, 145, 136, 144.5],
      [144.5, 147, 142.5, 143],
      [143, 144, 138, 138.5],
      [138.5, 139, 131, 132],
      [132, 133, 129, 131],
      [131, 140, 130.5, 139.5],
      [139.5, 146, 139, 145.5],
    ],
    alt: "Three large green candles in a row rush price higher, leaving a long stretch of price with almost no trading. Price later falls back into this void, then rallies again.",
    marks: [
      { t: "zone", x1: 2, x2: 10, y1: 122.5, y2: 142.5, tone: "acc", label: "Liquidity void" },
      { t: "level", y: 132.5, kind: "entry", from: 8 },
      { t: "level", y: 127.5, kind: "stop", from: 8 },
      { t: "level", y: 147, kind: "target", from: 8 },
    ],
  },
  {
    axis: 266,
    alt: "Three large red candles in a row rush price lower, leaving a long stretch of price with almost no trading. Price later rallies back into this void, then falls again.",
  },
);

/* ---------- Volume Imbalance ---------- */

const volumeImbalance = pair(
  {
    candles: [
      [118, 121, 117.5, 120.5],
      [120.5, 125.5, 120, 125],
      [126.5, 132, 124.5, 131.5],
      [131.5, 134, 130.5, 133],
      [133, 133.5, 127, 128],
      [128, 128.5, 125.5, 127],
      [127, 133, 126.5, 132.5],
      [132.5, 137, 132, 136.5],
    ],
    alt: "Two green candles whose bodies do not touch: the second opens above the first one's close, though their wicks overlap. Price later returns to that body gap and bounces.",
    marks: [
      { t: "zone", x1: 1, x2: 7, y1: 125, y2: 126.5, tone: "bull" },
      { t: "label", at: [1, 120], text: "Bodies don't touch", tone: "bull", pos: "below" },
      { t: "label", at: [5, 125.5], text: "Retest", tone: "acc", pos: "below" },
      { t: "level", y: 126.5, kind: "entry", from: 5 },
      { t: "level", y: 124, kind: "stop", from: 5 },
      { t: "level", y: 137, kind: "target", from: 5 },
    ],
  },
  {
    axis: 256,
    alt: "Two red candles whose bodies do not touch: the second opens below the first one's close, though their wicks overlap. Price later returns to that body gap and falls.",
  },
);

/* ---------- Power of Three ---------- */

const powerOfThree = pathPair(
  [
    [0, 124],
    [3, 127],
    [5, 122],
    [8, 127],
    [10, 122.5],
    [12, 126],
    [15, 116],
    [17, 121],
    [26, 150],
  ],
  [
    { t: "zone", x1: 0, x2: 12, y1: 121.5, y2: 127.5, tone: "acc", label: "Accumulation" },
    { t: "label", at: [15, 116], text: "Manipulation", tone: "bear", pos: "below" },
    { t: "label", at: [26, 150], text: "Distribution", tone: "bull" },
    { t: "level", y: 123, kind: "entry", from: 17 },
    { t: "level", y: 115, kind: "stop", from: 15 },
    { t: "level", y: 148, kind: "target", from: 17 },
  ],
  "Price ranges quietly (accumulation), makes a sharp false drop below the range (manipulation), then expands strongly upward (distribution).",
  {
    axis: 266,
    alt: "Price ranges quietly (accumulation), makes a sharp false rise above the range (manipulation), then expands strongly downward (distribution).",
  },
  { seed: 307, vol: 1.1 },
);

/* ---------- Judas Swing ---------- */

const judas = pathPair(
  [
    [0, 128],
    [4, 130],
    [8, 126],
    [12, 129],
    [13, 128],
    [16, 121],
    [19, 127],
    [22, 131],
    [30, 144],
  ],
  [
    { t: "zone", x1: 0, x2: 12, y1: 125.5, y2: 130.5, tone: "muted", label: "Pre-open range" },
    { t: "label", at: [16, 121], text: "Judas swing", tone: "bear", pos: "below" },
    { t: "level", y: 126, kind: "entry", from: 18 },
    { t: "level", y: 120.5, kind: "stop", from: 16 },
    { t: "level", y: 144, kind: "target", from: 18 },
  ],
  "After a quiet early range, the session opens with a sharp drop below the range (the Judas swing), which reverses into the day's real move higher.",
  {
    axis: 260,
    alt: "After a quiet early range, the session opens with a sharp rise above the range (the Judas swing), which reverses into the day's real move lower.",
  },
  { seed: 311, vol: 1.1 },
);

/* ---------- Turtle Soup ---------- */

const turtleSoup = pathPair(
  [
    [0, 140],
    [4, 122],
    [9, 134],
    [14, 126],
    [18, 131],
    [22, 119],
    [24, 126],
    [30, 138],
  ],
  [
    {
      t: "line",
      from: [4, 122],
      to: [24, 122],
      tone: "acc",
      dash: true,
      label: "Old low",
      labelAt: "start",
      labelPos: "below",
    },
    { t: "label", at: [22, 119], text: "Turtle soup", tone: "bull", pos: "below" },
    { t: "level", y: 122.5, kind: "entry", from: 23 },
    { t: "level", y: 118.5, kind: "stop", from: 22 },
    { t: "level", y: 134, kind: "target", from: 23 },
  ],
  "Price breaks a few points below an old, obvious low, fails to keep falling, and closes back above it; the break was a trap and price rallies.",
  {
    axis: 262,
    rename: { "Old low": "Old high" },
    alt: "Price breaks a few points above an old, obvious high, fails to keep rising, and closes back below it; the break was a trap and price falls.",
  },
  { seed: 313, vol: 1.2 },
);

/* ---------- Silver Bullet ---------- */

const silverBullet = pair(
  {
    candles: [
      [130, 132, 129, 131],
      [131, 133, 130, 132.5],
      [132.5, 133, 129.5, 130],
      [130, 130.5, 127, 128],
      [128, 128.5, 124.5, 125.5],
      [125.5, 131, 125, 130.5],
      [130.5, 135, 130, 134.5],
      [134.5, 135, 131, 131.5],
      [131.5, 132, 129.5, 131],
      [131, 137, 130.5, 136.5],
      [136.5, 140, 136, 139.5],
    ],
    alt: "Inside a one-hour time window, price sweeps below an earlier low, then displaces higher and leaves a fair value gap. Price dips into the gap and continues up.",
    marks: [
      { t: "focus", from: 3, to: 8 },
      { t: "label", at: [3, 130.5], text: "Window opens", tone: "acc" },
      { t: "label", at: [4, 124.5], text: "Sweep", tone: "bull", pos: "below" },
      { t: "zone", x1: 4, x2: 10, y1: 128.5, y2: 130, tone: "bull", label: "FVG" },
      { t: "level", y: 130, kind: "entry", from: 8 },
      { t: "level", y: 124, kind: "stop", from: 4 },
      { t: "level", y: 140, kind: "target", from: 8 },
    ],
  },
  {
    axis: 264,
    alt: "Inside a one-hour time window, price sweeps above an earlier high, then displaces lower and leaves a fair value gap. Price rallies into the gap and continues down.",
  },
);

/* ---------- Market Maker Model ---------- */

const marketMaker = pathPair(
  [
    [0, 150],
    [3, 151],
    [5, 147],
    [7, 150],
    [11, 136],
    [13, 139],
    [15, 135],
    [17, 138],
    [21, 122],
    [23, 125],
    [25, 121],
    [27, 124],
    [30, 110],
    [33, 118],
    [35, 115],
    [39, 126],
    [41, 123],
    [45, 138],
    [47, 135],
    [52, 150],
  ],
  [
    { t: "zone", x1: 0, x2: 7, y1: 146.5, y2: 151.5, tone: "muted", label: "Origin" },
    { t: "label", at: [30, 110], text: "Smart money reversal", tone: "bull", pos: "below" },
    { t: "label", at: [13, 139], text: "Sell side of curve", tone: "bear" },
    { t: "label", at: [45, 138], text: "Buy side of curve", tone: "bull" },
    { t: "level", y: 116, kind: "entry", from: 35 },
    { t: "level", y: 109, kind: "stop", from: 30 },
    { t: "level", y: 150, kind: "target", from: 35 },
  ],
  "Market maker buy model: price steps down through several consolidations to a reversal point, then climbs back up through the same levels to the original consolidation.",
  {
    axis: 262,
    rename: { "Sell side of curve": "Buy side of curve", "Buy side of curve": "Sell side of curve" },
    alt: "Market maker sell model: price steps up through several consolidations to a reversal point, then falls back through the same levels to the original consolidation.",
  },
  { seed: 317, vol: 1.1 },
);

/* ---------- Unicorn Model ---------- */

const unicorn = pair(
  {
    candles: [
      [126, 128, 125, 127.5],
      [127.5, 131, 127, 130.5],
      [130.5, 131, 124, 124.5],
      [124.5, 125, 119, 120],
      [120, 126, 119.5, 125.5],
      [125.5, 133.5, 125, 133],
      [133, 137, 131.5, 136.5],
      [136.5, 137, 130, 130.8],
      [130.8, 136, 129.5, 135.5],
      [135.5, 141, 135, 140.5],
      [140.5, 144, 140, 143.5],
    ],
    alt: "Price sweeps a low, then displaces through the last up candle before the drop, turning it into a breaker. The displacement leaves a fair value gap that overlaps the breaker; price returns to the overlap and rallies.",
    marks: [
      { t: "zone", x1: 1, x2: 7, y1: 127, y2: 131, tone: "muted", label: "Breaker" },
      { t: "zone", x1: 4, x2: 10, y1: 126, y2: 131.5, tone: "bull", label: "FVG" },
      { t: "label", at: [3, 119], text: "Sweep", tone: "bull", pos: "below" },
      { t: "level", y: 131, kind: "entry", from: 7 },
      { t: "level", y: 125.5, kind: "stop", from: 5 },
      { t: "level", y: 144, kind: "target", from: 7 },
    ],
  },
  {
    axis: 262,
    alt: "Price sweeps a high, then displaces through the last down candle before the rise, turning it into a breaker. The displacement leaves a fair value gap that overlaps the breaker; price returns to the overlap and falls.",
  },
);

/* ---------- Change in State of Delivery ---------- */

const cisd = pair(
  {
    candles: [
      [128, 130, 127, 129.5],
      [129.5, 131, 128.5, 130.5],
      [130.5, 131, 127, 127.5],
      [127.5, 128, 124, 124.5],
      [124.5, 125, 121, 121.5],
      [121.5, 122, 118.5, 119],
      [119, 125, 118.5, 124.5],
      [124.5, 132, 124, 131.5],
      [131.5, 132, 128.5, 129.5],
      [129.5, 135, 129, 134.5],
      [134.5, 139, 134, 138.5],
    ],
    alt: "A run of red candles pushes price down. Later a green candle closes above the opening price of the first red candle in that run, which marks the change in state of delivery, and price keeps rising.",
    marks: [
      { t: "focus", from: 2, to: 5 },
      {
        t: "line",
        from: [2, 130.5],
        to: [7.5, 130.5],
        tone: "bull",
        dash: true,
        label: "Opening price of the run",
        labelAt: "start",
      },
      { t: "label", at: [7, 132], text: "CISD", tone: "bull" },
      { t: "level", y: 130.5, kind: "entry", from: 8 },
      { t: "level", y: 118, kind: "stop", from: 5 },
      { t: "level", y: 139, kind: "target", from: 8 },
    ],
  },
  {
    axis: 260,
    alt: "A run of green candles pushes price up. Later a red candle closes below the opening price of the first green candle in that run, which marks the change in state of delivery, and price keeps falling.",
  },
);

export const ICT: Pattern[] = [
  {
    slug: "balanced-price-range",
    name: "Balanced Price Range",
    aka: ["BPR"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "zone",
    summary:
      "Where a bearish and a bullish fair value gap overlap: price has been offered efficiently both ways, and the overlap often acts as a strong reaction zone.",
    identify: [
      "A sharp move leaves a fair value gap in one direction.",
      "A sharp move the other way leaves an opposite fair value gap at about the same prices.",
      "The overlapping part of the two gaps is the balanced price range.",
    ],
    psychology: [
      "Both buyers and sellers have pushed through this area quickly.",
      "When price returns, the side that won the latest move tends to defend it.",
    ],
    confirmation: ["The latest gap points in the higher-timeframe direction.", "A reaction candle inside the BPR."],
    trade: {
      entry: "When price returns to the BPR, in the direction of the latest gap.",
      stopLoss: "Beyond the far side of the BPR.",
      target: "The next swing high or low.",
    },
    invalidation: [
      "A close through the whole BPR.",
      "Mistake: calling any two nearby gaps a BPR. They must actually overlap.",
    ],
    related: ["fair-value-gap", "inverse-fvg", "displacement"],
    ...bpr,
  },
  {
    slug: "rejection-block",
    name: "Rejection Block",
    category: "smart-money-concepts",
    bias: "both",
    kind: "zone",
    summary:
      "The wick area of a swing low (or high) formed by long wicks: from the lowest body to the lowest wick. Price often reacts there again.",
    identify: [
      "A swing low (bullish) made of one or more candles with long lower wicks.",
      "The zone runs from the lowest candle body down to the lowest wick.",
      "Bearish: the same at a swing high, using upper wicks.",
    ],
    psychology: [
      "The long wicks show strong rejection of lower prices.",
      "Orders that pushed the wicks back up are often still waiting there.",
    ],
    confirmation: [
      "Price returns to the zone without closing below the lowest wick.",
      "It sits in the discount (or premium) half of the range.",
    ],
    trade: {
      entry: "At the top of the rejection block (the lowest body) as price returns.",
      stopLoss: "Beyond the lowest wick.",
      target: "The next swing high or buy-side liquidity.",
    },
    invalidation: [
      "A candle body closes beyond the wicks.",
      "Mistake: using short wicks. The wicks should clearly stand out.",
    ],
    related: ["order-block", "liquidity-sweep", "hammer"],
    ...rejection,
  },
  {
    slug: "propulsion-block",
    name: "Propulsion Block",
    category: "smart-money-concepts",
    bias: "both",
    kind: "zone",
    summary:
      "A candle that trades into an order block and launches price away: it becomes a new, tighter zone that price often respects.",
    identify: [
      "Price returns to an existing order block.",
      "A candle trades into the block (a down candle, in the bullish case) and price then moves away strongly.",
      "That candle's range is the propulsion block.",
    ],
    psychology: [
      "The order block holds, and the propulsion candle marks where buyers stepped in again.",
      "A retest of this smaller zone often gives a tighter entry than the full order block.",
    ],
    confirmation: [
      "The move away from the propulsion candle is strong.",
      "The retest holds the upper half of the candle (bullish).",
    ],
    trade: {
      entry: "On the retest of the propulsion block, often at its midpoint.",
      stopLoss: "Beyond the propulsion candle's extreme.",
      target: "The next swing or liquidity pool.",
    },
    invalidation: [
      "A close through the propulsion block and the order block below it.",
      "Mistake: marking it without the original order block underneath.",
    ],
    related: ["order-block", "breaker-block", "mitigation-block"],
    ...propulsion,
  },
  {
    slug: "range-liquidity",
    name: "Internal and External Range Liquidity",
    aka: ["IRL", "ERL", "Internal range liquidity", "External range liquidity"],
    category: "smart-money-concepts",
    bias: "neutral",
    kind: "liquidity",
    summary:
      "External liquidity rests beyond a range's swing high and low; internal liquidity sits inside it, in fair value gaps. Price tends to move from one to the other.",
    identify: [
      "Mark the dealing range: the swing high and swing low.",
      "External range liquidity (ERL): the stops above the swing high and below the swing low.",
      "Internal range liquidity (IRL): fair value gaps and minor swings inside the range.",
    ],
    psychology: [
      "After taking external liquidity, price often retraces into internal liquidity.",
      "After filling internal liquidity, it often runs for the next external pool.",
    ],
    confirmation: [
      "Identify which one was just reached, then expect the other next.",
      "Use the higher-timeframe trend to choose which side of the range to target.",
    ],
    trade: {
      entry: "At internal liquidity (an FVG) in the trend's direction.",
      stopLoss: "Beyond the FVG or the swing that created it.",
      target: "The external liquidity on the trend's side of the range.",
    },
    invalidation: [
      "Price breaks the opposite external level. The range has changed.",
      "Mistake: drawing the range from minor swings on a low timeframe.",
    ],
    related: ["liquidity", "fair-value-gap", "premium-and-discount"],
    diagram: rangeLiquidity,
  },
  {
    slug: "liquidity-void",
    name: "Liquidity Void",
    category: "smart-money-concepts",
    bias: "both",
    kind: "zone",
    summary:
      "A long stretch of price crossed by large one-sided candles with almost no overlap: a big imbalance that price often comes back to fill.",
    identify: [
      "Several large candles in one direction in a row.",
      "Very little overlap between them, so most prices traded only briefly.",
      "Often contains several fair value gaps.",
    ],
    psychology: [
      "Price moved too fast for normal two-way trading.",
      "The market often returns to rebalance some of that range before continuing.",
    ],
    confirmation: [
      "Price returns into the void and reacts, often near its midpoint.",
      "The higher-timeframe trend still points in the void's direction.",
    ],
    trade: {
      entry: "On a reaction inside the void, in the direction of the original move.",
      stopLoss: "Beyond the reaction's swing, or the void's far end.",
      target: "The extreme of the move that created the void.",
    },
    invalidation: [
      "Price fills the whole void and keeps going.",
      "Mistake: expecting every void to be filled completely before the move continues.",
    ],
    related: ["fair-value-gap", "displacement", "volume-imbalance"],
    ...liquidityVoid,
  },
  {
    slug: "volume-imbalance",
    name: "Volume Imbalance",
    category: "smart-money-concepts",
    bias: "both",
    kind: "zone",
    summary:
      "A gap between two candles' bodies while their wicks still overlap: a smaller imbalance than a fair value gap.",
    identify: [
      "Two consecutive candles in the same direction.",
      "The second opens beyond the first one's close, so the bodies do not touch.",
      "The wicks overlap, so it is not a full fair value gap.",
    ],
    psychology: [
      "No trade happened at the open between the bodies.",
      "Price often returns to close that small gap before continuing.",
    ],
    confirmation: ["Price returns to the body gap and reacts.", "It lines up with the trend or another zone."],
    trade: {
      entry: "At the body gap on the return.",
      stopLoss: "Just beyond the gap and the nearby wick.",
      target: "The next swing.",
    },
    invalidation: [
      "A close through the gap.",
      "Mistake: treating every small body gap on a 1-minute chart as meaningful.",
    ],
    related: ["fair-value-gap", "liquidity-void", "balanced-price-range"],
    ...volumeImbalance,
  },
  {
    slug: "power-of-three",
    name: "Power of Three",
    aka: ["AMD", "Accumulation, manipulation, distribution", "PO3"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "setup",
    summary:
      "A session (or day, or week) in three acts: a quiet range, a false move against the real direction, then the real expansion.",
    identify: [
      "Accumulation: price ranges quietly, often around the open.",
      "Manipulation: a sharp move against the coming direction, often sweeping the range's low (bullish case).",
      "Distribution: the real, strong move in the opposite direction.",
    ],
    psychology: [
      "The false move triggers stops and pulls traders the wrong way.",
      "Large players use that liquidity to build positions for the real move.",
    ],
    confirmation: [
      "Price closes back inside the range after the manipulation.",
      "A change of character in the new direction.",
    ],
    trade: {
      entry: "After the manipulation, once price is back inside the range.",
      stopLoss: "Beyond the manipulation's extreme.",
      target: "The opposite side of the range and beyond, toward the day's projected high or low.",
    },
    invalidation: [
      "The 'manipulation' keeps going and becomes the real trend.",
      "Mistake: assuming the first move of every session is fake.",
    ],
    related: ["judas-swing", "liquidity-sweep", "market-maker-model"],
    ...powerOfThree,
  },
  {
    slug: "judas-swing",
    name: "Judas Swing",
    category: "smart-money-concepts",
    bias: "both",
    kind: "liquidity",
    summary:
      "A false move early in a session, opposite to the day's real direction, that sweeps liquidity before price reverses.",
    identify: [
      "Mark the early range before the main session opens.",
      "Soon after the open, price runs sharply beyond one side of that range.",
      "It then reverses and moves the other way for the rest of the session.",
    ],
    psychology: [
      "The early move tempts traders into the wrong direction.",
      "Their stops become the liquidity for the real move.",
    ],
    confirmation: [
      "Price closes back inside the early range.",
      "The higher-timeframe bias agrees with the reversal direction.",
    ],
    trade: {
      entry: "As price returns inside the early range after the false move.",
      stopLoss: "Beyond the Judas swing's extreme.",
      target: "The opposite side of the range, then the day's projected high or low.",
    },
    invalidation: [
      "Price keeps going beyond the swing and does not return.",
      "Mistake: trading it on days with major news, when the first move is often real.",
    ],
    related: ["power-of-three", "liquidity-sweep", "turtle-soup"],
    ...judas,
  },
  {
    slug: "turtle-soup",
    name: "Turtle Soup",
    category: "smart-money-concepts",
    bias: "both",
    kind: "liquidity",
    summary:
      "A trade against a failed breakout of an old high or low: price breaks the level, fails, and snaps back inside.",
    identify: [
      "An old, obvious low (bullish case), often the lowest low of the last 20 candles.",
      "Price breaks a little below it.",
      "It quickly closes back above the old low.",
    ],
    psychology: [
      "Named after the 'Turtle' breakout traders whose buy-the-break rules it fades.",
      "Breakout traders and stops are triggered, then trapped when price reverses.",
    ],
    confirmation: [
      "A close back beyond the old level within a candle or two.",
      "The old level was clearly visible and well tested.",
    ],
    trade: {
      entry: "Just back inside the old level after the false break.",
      stopLoss: "Beyond the false break's extreme.",
      target: "The opposite side of the recent range.",
    },
    invalidation: [
      "Price holds beyond the level. The breakout was real.",
      "Mistake: fading breakouts in a strong trend, where they often succeed.",
    ],
    related: ["liquidity-sweep", "swing-failure-pattern", "judas-swing"],
    ...turtleSoup,
  },
  {
    slug: "silver-bullet",
    name: "ICT Silver Bullet",
    aka: ["Silver bullet setup"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "setup",
    summary:
      "A time-based setup: inside a specific one-hour window, wait for a liquidity sweep and a fair value gap, then trade the gap.",
    identify: [
      "A fixed one-hour window. ICT's originals are New York times, such as 10:00–11:00 AM; traders adapt it to their own market's most active hour.",
      "Inside the window, price sweeps a nearby high or low.",
      "It then displaces the other way and leaves a fair value gap.",
    ],
    psychology: [
      "The most active hours are when large orders and liquidity raids cluster.",
      "Limiting trades to one window keeps the setup simple and repeatable.",
    ],
    confirmation: [
      "The sweep and the FVG both form inside the window.",
      "The direction agrees with the higher-timeframe bias.",
    ],
    trade: {
      entry: "At the fair value gap formed inside the window.",
      stopLoss: "Beyond the sweep's extreme.",
      target: "The nearest liquidity pool on the other side.",
    },
    invalidation: [
      "No sweep or no FVG inside the window: no trade that day.",
      "Mistake: copying US times onto Indian markets without checking when your market is most active.",
    ],
    related: ["fair-value-gap", "liquidity-sweep", "power-of-three"],
    ...silverBullet,
  },
  {
    slug: "market-maker-model",
    name: "Market Maker Model",
    aka: ["Market maker buy model", "Market maker sell model", "MMBM", "MMSM"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "setup",
    summary:
      "A large curve: price steps away from an original consolidation, reverses at a key zone, then retraces the same steps back to where it started.",
    identify: [
      "Buy model: price falls in steps from an original consolidation (sell side of the curve).",
      "It reaches a higher-timeframe zone and turns (smart money reversal).",
      "It then climbs back through the same consolidations (buy side of the curve).",
      "Sell model: the mirror image.",
    ],
    psychology: [
      "The first half builds liquidity in one direction; the reversal uses it.",
      "The consolidations on the way down become targets on the way up.",
    ],
    confirmation: [
      "A change of character at the reversal zone.",
      "Price begins reclaiming the consolidations in order.",
    ],
    trade: {
      entry: "At the first higher low after the smart money reversal.",
      stopLoss: "Beyond the reversal's extreme.",
      target: "Each consolidation in turn, with the original consolidation as the final target.",
    },
    invalidation: [
      "Price makes a new extreme beyond the reversal point.",
      "Mistake: trying to pick the reversal point in advance instead of waiting for structure to shift.",
    ],
    related: ["power-of-three", "change-of-character", "premium-and-discount"],
    ...marketMaker,
  },
  {
    slug: "unicorn-model",
    name: "Unicorn Model",
    aka: ["Unicorn setup"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "setup",
    summary:
      "A breaker block and a fair value gap that overlap: two zones at one price, which makes the overlap a favoured entry.",
    identify: [
      "Price sweeps a low (bullish case) and then displaces higher.",
      "The displacement breaks through the last up candle before the drop, turning it into a breaker.",
      "The same displacement leaves a fair value gap that overlaps the breaker.",
    ],
    psychology: [
      "Two independent reasons for price to react sit at the same level.",
      "Traders often find that confluence more reliable than either zone alone.",
    ],
    confirmation: ["A clear sweep before the displacement.", "A real overlap between the breaker and the gap."],
    trade: {
      entry: "In the overlap of the breaker and the FVG.",
      stopLoss: "Beyond the breaker, or beyond the sweep for more room.",
      target: "The next liquidity pool.",
    },
    invalidation: [
      "A close through both zones.",
      "Mistake: calling it a unicorn when the zones are merely near each other.",
    ],
    related: ["breaker-block", "fair-value-gap", "liquidity-sweep"],
    ...unicorn,
  },
  {
    slug: "change-in-state-of-delivery",
    name: "Change in State of Delivery",
    aka: ["CISD"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "structure",
    summary:
      "Price closes beyond the opening price of the candle run that drove the last move: delivery has switched direction, often before a structure break.",
    identify: [
      "Find the run of candles that drove the last move: consecutive red candles in a fall.",
      "Mark the opening price of the first candle in that run.",
      "A bullish CISD is a close above that opening price. Bearish is the mirror image.",
    ],
    psychology: [
      "The run of candles shows who was delivering price.",
      "Reclaiming its open shows the other side has erased that push.",
    ],
    confirmation: [
      "It follows a liquidity sweep or forms at a higher-timeframe zone.",
      "A strong body close, not a wick.",
    ],
    trade: {
      entry: "On a pullback toward the CISD level after the close through it.",
      stopLoss: "Beyond the extreme of the move before the CISD.",
      target: "The next opposing liquidity.",
    },
    invalidation: [
      "Price closes back through the CISD level.",
      "Mistake: treating it as a full trend change. It is an early signal; structure still needs to confirm.",
    ],
    related: ["change-of-character", "break-of-structure", "liquidity-sweep"],
    ...cisd,
  },
];
