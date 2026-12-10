import { mirror, mirrorPath, pathChart } from "@/lib/candles";
import type { Diagram, Pattern, Pt } from "@/content/learn/types";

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

/* ---------- Breaker Block ---------- */

const bullishBreaker: Diagram = {
  candles: [
    [120, 124, 119, 123],
    [123, 128, 122, 127],
    [127, 131, 126, 130],
    [130, 130.5, 122, 123],
    [123, 124, 117, 118],
    [118, 119, 112, 113],
    [113, 120, 112.5, 119.5],
    [119.5, 127, 119, 126.5],
    [126.5, 134, 126, 133.5],
    [133.5, 137, 132.5, 136],
    [136, 136.5, 130.5, 131.5],
    [131.5, 138, 131, 137.5],
    [137.5, 143, 137, 142.5],
    [142.5, 147, 142, 146],
  ],
  alt: "The last green candle before a drop is a bearish order block. Price sweeps below the previous low, then rallies and closes above that block, turning it into a bullish breaker that price retests and bounces from.",
  marks: [
    { t: "zone", x1: 2, x2: 13, y1: 126, y2: 131, tone: "bull", label: "Bullish breaker" },
    { t: "label", at: [2, 131], text: "Old bearish OB", tone: "bear" },
    { t: "label", at: [5, 112], text: "New low", tone: "muted", pos: "below" },
    { t: "label", at: [8, 134], text: "Close above", tone: "bull" },
    { t: "level", y: 131, kind: "entry", from: 10 },
    { t: "level", y: 125.5, kind: "stop", from: 2 },
    { t: "level", y: 147, kind: "target", from: 10 },
  ],
};

const bearishBreaker = mirror(
  bullishBreaker,
  262,
  {
    "Bullish breaker": "Bearish breaker",
    "Old bearish OB": "Old bullish OB",
    "Close above": "Close below",
    "New low": "New high",
  },
  "The last red candle before a rally is a bullish order block. Price sweeps above the previous high, then falls and closes below that block, turning it into a bearish breaker that price retests and falls from.",
);

/* ---------- Mitigation Block ---------- */

const bullishMitigation: Diagram = {
  candles: [
    [132, 134, 126, 127],
    [127, 128, 120, 121],
    [121, 126, 120.5, 125.5],
    [125.5, 130, 125, 129.5],
    [129.5, 130, 124, 124.5],
    [124.5, 125, 121.5, 122.5],
    [122.5, 128, 122, 127.5],
    [127.5, 134, 127, 133.5],
    [133.5, 137, 132.5, 136.5],
    [136.5, 137, 129.5, 130.5],
    [130.5, 137, 130, 136.5],
    [136.5, 142, 136, 141.5],
    [141.5, 145, 140.5, 144.5],
  ],
  alt: "In a downtrend, price bounces to a lower high, then fails to make a new low. It breaks above the lower high, and the candles at that lower high become a bullish mitigation block that price retests and bounces from.",
  marks: [
    { t: "zone", x1: 3, x2: 12, y1: 125, y2: 130, tone: "bull", label: "Bullish mitigation" },
    { t: "label", at: [1, 120], text: "Low", tone: "muted", pos: "below" },
    { t: "label", at: [5, 121.5], text: "Higher low", tone: "bull", pos: "below" },
    { t: "label", at: [7, 134], text: "Break", tone: "bull" },
    { t: "level", y: 130, kind: "entry", from: 9 },
    { t: "level", y: 124.5, kind: "stop", from: 3 },
    { t: "level", y: 145, kind: "target", from: 9 },
  ],
};

const bearishMitigation = mirror(
  bullishMitigation,
  262,
  { "Bullish mitigation": "Bearish mitigation", Low: "High", "Higher low": "Lower high" },
  "In an uptrend, price dips to a higher low, then fails to make a new high. It breaks below the higher low, and the candles at that higher low become a bearish mitigation block that price retests and falls from.",
);

/* ---------- Inverse FVG ---------- */

const bullishIfvg: Diagram = {
  candles: [
    [140, 141, 136, 137],
    [137, 138, 134, 135],
    [135, 135.5, 126, 127],
    [127, 129.5, 124, 125],
    [125, 127, 122, 126],
    [126, 131, 125.5, 130.5],
    [130.5, 137, 130, 136.5],
    [136.5, 139, 135.5, 138],
    [138, 138.5, 132.5, 133.5],
    [133.5, 140, 133, 139.5],
    [139.5, 144, 139, 143.5],
  ],
  alt: "A drop leaves a bearish fair value gap. Price later closes back above the whole gap, so it flips into a bullish inverse FVG; price returns to it from above and bounces.",
  marks: [
    { t: "zone", x1: 1, x2: 10, y1: 129.5, y2: 134, tone: "bull", label: "Inverse FVG" },
    { t: "label", at: [2, 126], text: "Bearish FVG forms", tone: "bear", pos: "below" },
    { t: "label", at: [6, 137], text: "Close through", tone: "bull" },
    { t: "level", y: 134, kind: "entry", from: 8 },
    { t: "level", y: 128.5, kind: "stop", from: 3 },
    { t: "level", y: 144, kind: "target", from: 8 },
  ],
};

const bearishIfvg = mirror(
  bullishIfvg,
  268,
  { "Bearish FVG forms": "Bullish FVG forms" },
  "A rally leaves a bullish fair value gap. Price later closes back below the whole gap, so it flips into a bearish inverse FVG; price returns to it from below and falls again.",
);

/* ---------- Premium & Discount ---------- */

const premiumDiscount = pathChart(
  [
    [0, 106],
    [3, 100],
    [9, 128],
    [11, 122],
    [14, 150],
    [18, 136],
    [20, 141],
    [24, 116],
    [28, 130],
    [30, 126],
    [34, 148],
  ],
  [
    { t: "zone", x1: 3, x2: 34, y1: 125, y2: 150, tone: "bear", label: "Premium" },
    { t: "zone", x1: 3, x2: 34, y1: 100, y2: 125, tone: "bull", label: "Discount" },
    {
      t: "line",
      from: [3, 125],
      to: [34, 125],
      tone: "muted",
      dash: true,
      label: "50%",
      labelAt: "end",
      labelPos: "below",
    },
    { t: "label", at: [3, 100], text: "Swing low", tone: "acc", pos: "below" },
    { t: "label", at: [14, 150], text: "Swing high", tone: "acc" },
    { t: "level", y: 120, kind: "entry", from: 24 },
    { t: "level", y: 99, kind: "stop", from: 3 },
    { t: "level", y: 150, kind: "target", from: 24 },
  ],
  "A swing from a low to a high is split at its 50% level: the upper half is the premium zone, the lower half the discount zone. In this uptrend, price pulls back into discount and then rallies.",
  { seed: 131, vol: 1.4 },
);

/* ---------- Optimal Trade Entry ---------- */

const OTE_PATH: Pt[] = [
  [0, 106],
  [3, 100],
  [14, 150],
  [18, 138],
  [20, 142],
  [25, 114],
  [29, 128],
  [31, 124],
  [37, 152],
];

const bullishOte = pathChart(
  OTE_PATH,
  [
    { t: "line", from: [3, 100], to: [14, 150], tone: "muted", dash: true },
    { t: "zone", x1: 14, x2: 37, y1: 110.5, y2: 119, tone: "bull", label: "OTE 62–79%" },
    { t: "line", from: [14, 114.75], to: [37, 114.75], tone: "bull", dash: true, label: "70.5%", labelAt: "start" },
    { t: "label", at: [3, 100], text: "Swing low", tone: "acc", pos: "below" },
    { t: "label", at: [14, 150], text: "Swing high", tone: "acc" },
    { t: "level", y: 115, kind: "entry", from: 23 },
    { t: "level", y: 99, kind: "stop", from: 3 },
    { t: "level", y: 150, kind: "target", from: 23 },
  ],
  "After a rally from a swing low to a swing high, price pulls back into the band between 62% and 79% of the rally, the optimal trade entry zone, and then rises again.",
  { seed: 137, vol: 1.4 },
);

const bearishOte = mirrorPath(
  bullishOte,
  OTE_PATH,
  252,
  { "Swing low": "Swing high", "Swing high": "Swing low" },
  "After a fall from a swing high to a swing low, price bounces into the band between 62% and 79% of the fall, the optimal trade entry zone, and then falls again.",
  { seed: 139, vol: 1.4 },
);

export const ZONES: Pattern[] = [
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
    related: ["fair-value-gap", "breaker-block", "mitigation-block", "break-of-structure"],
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
    related: ["order-block", "inverse-fvg", "displacement", "optimal-trade-entry"],
    diagram: bullishFvg,
    altDiagram: bearishFvg,
    inEdge: {
      text: "The Chart Workspace's SMC overlay shades fair value gaps as boxes and tracks how much of each gap price has filled.",
      href: "/charts",
      label: "See the Chart Workspace",
    },
  },
  {
    slug: "breaker-block",
    name: "Breaker Block",
    aka: ["Breaker"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "zone",
    summary:
      "An order block that failed: after a liquidity sweep, price breaks through it, and the old zone flips to act from the other side.",
    identify: [
      "Bullish breaker: a bearish order block (last green candle before a drop) that price later closes above.",
      "Before the break, price usually sweeps a previous low, taking sell-side liquidity.",
      "After the break, the old block is expected to act as support.",
      "Bearish breaker: the mirror image, a failed bullish order block that becomes resistance.",
    ],
    psychology: [
      "Traders who sold at the old block are now losing money.",
      "When price returns to it, many of them buy back to exit at breakeven, adding support.",
      "The sweep beforehand shows the low was a trap, not a real breakdown.",
    ],
    confirmation: [
      "A liquidity sweep of the previous low (or high) came first.",
      "The break through the block is strong and closes beyond it.",
      "The retest holds with a reaction on a lower timeframe.",
    ],
    trade: {
      entry: "On the first retest of the breaker zone.",
      stopLoss: "Beyond the far side of the breaker.",
      target: "The next liquidity, such as the most recent swing high.",
    },
    invalidation: [
      "Price closes back through the breaker in the original direction.",
      "Mistake: calling a block a breaker without the earlier sweep. Then it may be a mitigation block or nothing.",
    ],
    related: ["order-block", "mitigation-block", "liquidity-sweep", "change-of-character"],
    diagram: bullishBreaker,
    altDiagram: bearishBreaker,
  },
  {
    slug: "mitigation-block",
    name: "Mitigation Block",
    category: "smart-money-concepts",
    bias: "both",
    kind: "zone",
    summary:
      "A zone formed when price fails to make a new extreme, then breaks structure: like a breaker, but without the liquidity sweep.",
    identify: [
      "Bullish: in a downtrend, price bounces to a lower high, then drops but fails to make a new low (a higher low).",
      "Price then breaks above that lower high.",
      "The candles at the lower high become the mitigation block and are expected to act as support.",
      "Bearish: the mirror image, after a failure to make a new high.",
    ],
    psychology: [
      "Sellers who sold at the lower high are trapped when price breaks above it.",
      "When price returns, they buy back to reduce their losses: they 'mitigate' them.",
      "That buying can turn price up again.",
    ],
    confirmation: [
      "A clear failure swing: the higher low (or lower high) is visible.",
      "A body close above the lower high (or below the higher low).",
    ],
    trade: {
      entry: "On the first retest of the mitigation block.",
      stopLoss: "Beyond the far side of the block.",
      target: "The next swing high or low, or the next liquidity pool.",
    },
    invalidation: [
      "Price closes back through the block.",
      "Mistake: mixing it up with a breaker. A breaker needs a sweep to a new extreme first; a mitigation block forms after a failure to reach one.",
    ],
    related: ["breaker-block", "order-block", "change-of-character"],
    diagram: bullishMitigation,
    altDiagram: bearishMitigation,
  },
  {
    slug: "inverse-fvg",
    name: "Inverse Fair Value Gap",
    aka: ["IFVG", "Inversion FVG"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "zone",
    summary:
      "A fair value gap that price closed straight through: it flips sides and now acts as support (or resistance) instead.",
    identify: [
      "Bullish IFVG: a bearish fair value gap that a candle later closes fully above.",
      "Bearish IFVG: a bullish fair value gap that a candle later closes fully below.",
      "After the close through, the gap's zone is expected to act from the other side.",
    ],
    psychology: [
      "A gap that should have pushed price away failed to hold.",
      "The side that relied on it is trapped, and the other side now defends the same zone.",
    ],
    confirmation: [
      "A strong body close beyond the whole gap, not just a wick into it.",
      "The flip happens in the direction of the higher-timeframe trend.",
    ],
    trade: {
      entry: "On the first return into the inverted gap.",
      stopLoss: "Beyond the far side of the gap.",
      target: "The next swing high or low, or the next liquidity pool.",
    },
    invalidation: [
      "Price closes back through the gap in its original direction.",
      "Mistake: inverting every small gap on a low timeframe. Most of them are noise.",
    ],
    related: ["fair-value-gap", "breaker-block", "displacement"],
    diagram: bullishIfvg,
    altDiagram: bearishIfvg,
  },
  {
    slug: "premium-and-discount",
    name: "Premium and Discount",
    aka: ["Equilibrium", "Dealing range"],
    category: "smart-money-concepts",
    bias: "neutral",
    kind: "zone",
    summary:
      "Split any swing at its 50% level: above is 'premium' (expensive), below is 'discount' (cheap). Buy in discount, sell in premium.",
    identify: [
      "Pick a clear swing: from a swing low to a swing high (or the reverse).",
      "The 50% level of that swing is the equilibrium.",
      "Above equilibrium is the premium zone; below it is the discount zone.",
    ],
    psychology: [
      "Large buyers prefer to buy at a discount to the recent range, not at its top.",
      "Large sellers prefer to sell at a premium.",
      "Waiting for the right half of the range improves the price you get.",
    ],
    confirmation: [
      "In an uptrend, look for longs only once price is back in discount.",
      "In a downtrend, look for shorts only once price is back in premium.",
      "Combine with a zone inside that half, such as an order block or fair value gap.",
    ],
    trade: {
      entry: "Buy setups in the discount half of the range (uptrend); sell setups in the premium half (downtrend).",
      stopLoss: "Beyond the swing low (for buys) or swing high (for sells) that defines the range.",
      target: "The opposite end of the range.",
    },
    invalidation: [
      "Price breaks the swing that defines the range. Then a new range must be drawn.",
      "Mistake: drawing the range from minor swings. Use the swing that caused the last break of structure.",
    ],
    related: ["optimal-trade-entry", "market-structure", "order-block"],
    diagram: premiumDiscount,
  },
  {
    slug: "optimal-trade-entry",
    name: "Optimal Trade Entry",
    aka: ["OTE"],
    category: "smart-money-concepts",
    bias: "both",
    kind: "zone",
    summary:
      "The band between 62% and 79% of a swing, measured with Fibonacci: a deep pullback zone where trend entries are often taken.",
    identify: [
      "Draw a Fibonacci retracement over the swing that broke structure: low to high for a bullish setup.",
      "The OTE zone runs from the 62% to the 79% retracement.",
      "The 70.5% level in the middle is often used as the exact entry.",
    ],
    psychology: [
      "A deep pullback lets late buyers exit and shakes out weak hands.",
      "It offers trend traders a better price and a tighter stop than buying the high.",
      "It lies in the discount half of the swing, where large buyers prefer to act.",
    ],
    confirmation: [
      "The OTE zone overlaps an order block or fair value gap.",
      "Price reacts there with a lower-timeframe change of character.",
    ],
    trade: {
      entry: "Inside the 62–79% zone, often at 70.5%.",
      stopLoss: "Beyond the swing low (bullish) or swing high (bearish) that the Fibonacci is drawn from.",
      target: "The swing high (or low), or a Fibonacci extension beyond it.",
    },
    invalidation: [
      "Price closes beyond the swing the Fibonacci was drawn from.",
      "Mistake: drawing the Fibonacci on a swing that did not break structure.",
    ],
    related: ["premium-and-discount", "order-block", "fair-value-gap"],
    diagram: bullishOte,
    altDiagram: bearishOte,
  },
];
