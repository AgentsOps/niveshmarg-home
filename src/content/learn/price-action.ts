import { pair, pathChart, pathPair } from "@/lib/candles";
import type { Candle, Pattern } from "@/content/learn/types";

/* ---------- Wolfe wave ---------- */

const wolfe = pathPair(
  [
    [0, 152],
    [3, 140],
    [6, 148],
    [10, 130],
    [13, 138],
    [17, 121],
    [26, 139],
  ],
  [
    { t: "line", from: [3, 140], to: [18, 118.6], tone: "acc", label: "1–3 line", labelPos: "below" },
    { t: "line", from: [6, 148], to: [18, 134.3], tone: "acc" },
    { t: "line", from: [3, 140], to: [27, 135.2], tone: "bull", dash: true },
    { t: "label", at: [9, 138.8], text: "1–4 target line", tone: "bull" },
    { t: "label", at: [3, 140], text: "1", tone: "acc", pos: "below" },
    { t: "label", at: [6, 148], text: "2", tone: "acc" },
    { t: "label", at: [10, 130], text: "3", tone: "acc", pos: "below" },
    { t: "label", at: [13, 138], text: "4", tone: "acc" },
    { t: "label", at: [17, 121], text: "5", tone: "bull", pos: "below" },
    { t: "level", y: 122.5, kind: "entry", from: 17 },
    { t: "level", y: 117.5, kind: "stop", from: 17 },
    { t: "level", y: 136, kind: "target", from: 17 },
  ],
  "Five swing points form a falling wedge. Point 5 pokes below the line through points 1 and 3, then price rises toward the line drawn through points 1 and 4.",
  {
    axis: 270,
    rename: {},
    alt: "Five swing points form a rising wedge. Point 5 pokes above the line through points 1 and 3, then price falls toward the line drawn through points 1 and 4.",
  },
  { seed: 901, vol: 1 },
);

/* ---------- Ross hook ---------- */

const rossHook = pathPair(
  [
    [0, 122],
    [3, 110],
    [6, 118],
    [9, 113],
    [14, 130],
    [17, 124],
    [23, 142],
  ],
  [
    { t: "label", at: [3, 110], text: "1", tone: "acc", pos: "below" },
    { t: "label", at: [6, 118], text: "2", tone: "acc" },
    { t: "label", at: [9, 113], text: "3", tone: "acc", pos: "below" },
    { t: "label", at: [14, 130], text: "Ross hook", tone: "bull" },
    { t: "line", from: [14, 130], to: [20, 130], tone: "muted", dash: true },
    { t: "level", y: 130.5, kind: "entry", from: 18 },
    { t: "level", y: 123.5, kind: "stop", from: 17 },
    { t: "level", y: 142, kind: "target", from: 18 },
  ],
  "A 1-2-3 low starts an uptrend. Price breaks point 2 and makes a new high, then pulls back: that high is the hook. Price later breaks above the hook.",
  {
    axis: 260,
    rename: {},
    alt: "A 1-2-3 high starts a downtrend. Price breaks point 2 and makes a new low, then bounces: that low is the hook. Price later breaks below the hook.",
  },
  { seed: 903, vol: 1 },
);

/* ---------- Darvas box ---------- */

const darvas = pathPair(
  [
    [0, 100],
    [7, 130],
    [10, 122],
    [13, 129.5],
    [16, 123],
    [19, 129],
    [21, 124],
    [24, 138],
    [30, 150],
  ],
  [
    { t: "zone", x1: 7, x2: 22, y1: 122, y2: 130, tone: "acc", label: "Darvas box" },
    { t: "level", y: 130.5, kind: "entry", from: 22 },
    { t: "level", y: 121.5, kind: "stop", from: 22 },
    { t: "level", y: 150, kind: "target", from: 22 },
  ],
  "A rising stock makes a new high, then trades in a box between that high and a floor for several days. It breaks above the box and starts a new leg up.",
  {
    axis: 250,
    rename: {},
    alt: "A falling stock makes a new low, then trades in a box between that low and a ceiling for several days. It breaks below the box and starts a new leg down.",
  },
  { seed: 905, vol: 1 },
);

/* ---------- Opening range breakout ---------- */

const orb = pathPair(
  [
    [0, 120],
    [1, 124],
    [2, 118],
    [3, 123],
    [4, 119.5],
    [5, 122],
    [8, 126],
    [10, 124.5],
    [18, 136],
  ],
  [
    { t: "zone", x1: -0.5, x2: 4.5, y1: 118, y2: 124, tone: "acc", label: "Opening range" },
    { t: "line", from: [4.5, 124], to: [10, 124], tone: "muted", dash: true },
    { t: "level", y: 124.5, kind: "entry", from: 6 },
    { t: "level", y: 120.5, kind: "stop", from: 6 },
    { t: "level", y: 136, kind: "target", from: 6 },
  ],
  "The first candles of the session set a range. Price then breaks above the range high and trends up.",
  {
    axis: 254,
    rename: {},
    alt: "The first candles of the session set a range. Price then breaks below the range low and trends down.",
  },
  { seed: 907, vol: 0.8 },
);

/* ---------- Initial balance breakout ---------- */

const ib = pathPair(
  [
    [0, 120],
    [2, 126],
    [4, 117],
    [6, 125],
    [8, 119],
    [10, 124],
    [12, 121],
    [15, 130],
    [17, 128],
    [23, 136],
  ],
  [
    { t: "focus", from: 0, to: 11 },
    { t: "line", from: [0, 126], to: [23, 126], tone: "muted", dash: true, label: "IB high" },
    { t: "line", from: [0, 117], to: [23, 117], tone: "muted", dash: true, label: "IB low", labelPos: "below" },
    { t: "label", at: [5.5, 115], text: "Initial balance (first hour)", tone: "acc", pos: "below" },
    { t: "level", y: 126.5, kind: "entry", from: 14 },
    { t: "level", y: 121.5, kind: "stop", from: 14 },
    { t: "level", y: 135, kind: "target", from: 14, label: "1× IB" },
  ],
  "The first hour of trading sets the initial balance range. Price later breaks above its high and extends by about one range width.",
  {
    axis: 252,
    rename: { "IB high": "IB low", "IB low": "IB high" },
    alt: "The first hour of trading sets the initial balance range. Price later breaks below its low and extends by about one range width.",
  },
  { seed: 909, vol: 0.8 },
);

/* ---------- Narrow range (NR7) ---------- */

const nrCandles: Candle[] = [
  [110, 113, 109, 112.5],
  [112.5, 117, 112, 116],
  [116, 120.5, 115.5, 120],
  [120, 126, 118, 124],
  [124, 128, 121, 122],
  [122, 125, 117.5, 123.5],
  [123.5, 126.5, 120, 125],
  [125, 127, 121.5, 122.5],
  [122.5, 125.5, 120.5, 124],
  [124, 125, 123, 124.3],
  [124.5, 129, 124, 128.5],
  [128.5, 132, 127.5, 131.5],
  [131.5, 135, 130.5, 134],
];
const narrowRange = pair(
  {
    candles: nrCandles,
    alt: "After a run of wide candles, one candle has the smallest range of the last seven (NR7). The next candle breaks above its high and price moves up.",
    marks: [
      { t: "focus", from: 9, to: 9 },
      { t: "label", at: [9, 125], text: "NR7", tone: "acc" },
      { t: "line", from: [3, 126], to: [9, 126], tone: "muted", dash: true, label: "Last 7 candles", labelAt: "start" },
      { t: "level", y: 125.3, kind: "entry", from: 10 },
      { t: "level", y: 122.7, kind: "stop", from: 10 },
      { t: "level", y: 134, kind: "target", from: 10 },
    ],
  },
  {
    axis: 244,
    alt: "After a run of wide candles, one candle has the smallest range of the last seven (NR7). The next candle breaks below its low and price moves down.",
  },
);

/* ---------- Inside-inside ---------- */

const iiCandles: Candle[] = [
  [110, 114, 109, 113.5],
  [113.5, 118, 112.5, 117],
  [117, 121, 116, 120],
  [120, 130, 118, 128.5],
  [128, 129, 121, 122.5],
  [123, 127, 122, 125.5],
  [126, 133, 125.5, 132.5],
  [132.5, 137, 131.5, 136],
];
const insideInside = pair(
  {
    candles: iiCandles,
    alt: "A large candle is followed by an inside candle, then a second, smaller inside candle within the first. Price then breaks above the second inside candle's high.",
    marks: [
      { t: "focus", from: 3, to: 5 },
      { t: "label", at: [3, 130], text: "Mother", tone: "acc" },
      { t: "label", at: [4.5, 121], text: "Inside, inside", tone: "acc", pos: "below" },
      { t: "level", y: 127.3, kind: "entry", from: 6 },
      { t: "level", y: 121.7, kind: "stop", from: 6 },
      { t: "level", y: 136, kind: "target", from: 6 },
    ],
  },
  {
    axis: 246,
    alt: "A large candle is followed by an inside candle, then a second, smaller inside candle within the first. Price then breaks below the second inside candle's low.",
  },
);

/* ---------- Outside-inside ---------- */

const oiCandles: Candle[] = [
  [134, 135, 130, 131],
  [131, 132, 127, 128],
  [128, 129, 123.5, 124.5],
  [124, 131, 121, 130],
  [129.5, 130.5, 125.5, 127.5],
  [128, 134, 127.5, 133.5],
  [133.5, 138, 132.5, 137.5],
];
const outsideInside = pair(
  {
    candles: oiCandles,
    alt: "After a decline, an outside candle covers the whole range of the candle before it. An inside candle follows, then price breaks above the inside candle's high.",
    marks: [
      { t: "focus", from: 3, to: 4 },
      { t: "label", at: [3, 121], text: "Outside", tone: "acc", pos: "below" },
      { t: "label", at: [4, 130.5], text: "Inside", tone: "acc" },
      { t: "level", y: 130.8, kind: "entry", from: 5 },
      { t: "level", y: 125, kind: "stop", from: 5 },
      { t: "level", y: 138, kind: "target", from: 5 },
    ],
  },
  {
    axis: 258,
    rename: {},
    alt: "After a rise, an outside candle covers the whole range of the candle before it. An inside candle follows, then price breaks below the inside candle's low.",
  },
);

/* ---------- VCP ---------- */

const vcp = pathChart(
  [
    [0, 100],
    [8, 140],
    [12, 122],
    [16, 138],
    [19, 128],
    [22, 137],
    [24, 132.5],
    [26, 138.5],
    [28, 136.5],
    [34, 155],
  ],
  [
    { t: "line", from: [8, 140], to: [29, 140], tone: "muted", dash: true, label: "Pivot" },
    { t: "label", at: [12, 122], text: "−13%", tone: "acc", pos: "below" },
    { t: "label", at: [19, 128], text: "−7%", tone: "acc", pos: "below" },
    { t: "label", at: [24, 132.5], text: "−3%", tone: "acc", pos: "below" },
    { t: "level", y: 140.5, kind: "entry", from: 28 },
    { t: "level", y: 132, kind: "stop", from: 28 },
    { t: "level", y: 155, kind: "target", from: 28 },
  ],
  "After a strong advance, price pulls back three times, each pullback smaller than the last (13%, 7%, 3%). The range tightens, then price breaks above the pivot high.",
  { seed: 911, vol: 0.9 },
);

/* ---------- Bull and bear trap ---------- */

const trap = pathPair(
  [
    [0, 130],
    [3, 124],
    [6, 131],
    [9, 124],
    [12, 130.5],
    [15, 124.5],
    [17, 118],
    [19, 126],
    [25, 138],
  ],
  [
    {
      t: "line",
      from: [2, 123.5],
      to: [20, 123.5],
      tone: "muted",
      dash: true,
      label: "Support",
      labelAt: "start",
      labelPos: "below",
    },
    { t: "label", at: [17, 118], text: "Bear trap", tone: "bull", pos: "below" },
    { t: "level", y: 125, kind: "entry", from: 19 },
    { t: "level", y: 117, kind: "stop", from: 19 },
    { t: "level", y: 138, kind: "target", from: 19 },
  ],
  "Price breaks below support, pulling in sellers, then quickly climbs back above it. The trapped sellers have to buy back, and price rises.",
  {
    axis: 256,
    rename: { Support: "Resistance", "Bear trap": "Bull trap" },
    alt: "Price breaks above resistance, pulling in buyers, then quickly falls back below it. The trapped buyers have to sell, and price falls.",
  },
  { seed: 913, vol: 1 },
);

/* ---------- Breakout and retest ---------- */

const retest = pathPair(
  [
    [0, 120],
    [3, 130],
    [6, 122],
    [9, 130.5],
    [12, 123],
    [15, 130],
    [18, 138],
    [21, 131.5],
    [27, 148],
  ],
  [
    { t: "line", from: [3, 130.5], to: [23, 130.5], tone: "muted", dash: true, label: "Resistance", labelAt: "start" },
    { t: "label", at: [17, 136], text: "Breakout", tone: "bull" },
    { t: "label", at: [21, 131.5], text: "Retest", tone: "bull", pos: "below" },
    { t: "level", y: 133, kind: "entry", from: 22 },
    { t: "level", y: 128, kind: "stop", from: 22 },
    { t: "level", y: 148, kind: "target", from: 22 },
  ],
  "Price breaks above resistance, pulls back to test the old resistance from above, holds, and continues higher.",
  {
    axis: 266,
    rename: { Resistance: "Support", Breakout: "Breakdown" },
    alt: "Price breaks below support, bounces to test the old support from below, fails there, and continues lower.",
  },
  { seed: 915, vol: 1 },
);

/* ---------- Support/resistance flip ---------- */

const flip = pathPair(
  [
    [0, 115],
    [3, 130],
    [6, 121],
    [10, 130.3],
    [13, 123],
    [16, 137],
    [19, 131],
    [22, 140],
    [25, 131.2],
    [30, 150],
  ],
  [
    { t: "line", from: [0, 130.3], to: [15, 130.3], tone: "bear", dash: true, label: "Resistance", labelAt: "start" },
    {
      t: "line",
      from: [15, 130.3],
      to: [30, 130.3],
      tone: "bull",
      dash: true,
      label: "Now support",
      labelPos: "below",
    },
    { t: "level", y: 132.5, kind: "entry", from: 25 },
    { t: "level", y: 128, kind: "stop", from: 25 },
    { t: "level", y: 150, kind: "target", from: 25 },
  ],
  "A price level stops two rallies as resistance. Once price breaks above it, the same level holds two pullbacks as support.",
  {
    axis: 266,
    rename: { Resistance: "Support", "Now support": "Now resistance" },
    alt: "A price level stops two declines as support. Once price breaks below it, the same level stops two bounces as resistance.",
  },
  { seed: 917, vol: 1 },
);

/* ---------- Trendline break ---------- */

const trendlineBreak = pathPair(
  [
    [0, 150],
    [4, 138],
    [6, 145],
    [10, 132],
    [12, 138.5],
    [16, 125],
    [18, 131.5],
    [21, 122],
    [24, 134],
    [26, 130],
    [32, 142],
  ],
  [
    { t: "line", from: [6, 145], to: [27, 122.25], tone: "bear", label: "Trendline", labelAt: "start" },
    { t: "label", at: [24, 134], text: "Break", tone: "bull" },
    { t: "level", y: 131, kind: "entry", from: 26 },
    { t: "level", y: 121.5, kind: "stop", from: 26 },
    { t: "level", y: 142, kind: "target", from: 26 },
  ],
  "A falling trendline connects three lower highs. Price breaks above it, holds a retest, and turns up.",
  {
    axis: 272,
    rename: {},
    alt: "A rising trendline connects three higher lows. Price breaks below it, fails on the retest, and turns down.",
  },
  { seed: 919, vol: 1 },
);

/* ---------- Compression breakout ---------- */

const compression = pathPair(
  [
    [0, 105],
    [8, 128],
    [10, 125],
    [12, 128.5],
    [14, 126],
    [16, 128],
    [18, 126.5],
    [20, 127.8],
    [22, 127],
    [23, 128.2],
    [28, 142],
  ],
  [
    { t: "zone", x1: 8.5, x2: 23.5, y1: 124.5, y2: 129.3, tone: "acc", label: "Compression" },
    { t: "level", y: 129.5, kind: "entry", from: 23 },
    { t: "level", y: 124.2, kind: "stop", from: 23 },
    { t: "level", y: 142, kind: "target", from: 23 },
  ],
  "After a rise, price moves sideways in smaller and smaller candles, coiling in a tight range. It then breaks out higher with a wide candle.",
  {
    axis: 248,
    rename: {},
    alt: "After a fall, price moves sideways in smaller and smaller candles, coiling in a tight range. It then breaks down with a wide candle.",
  },
  { seed: 921, vol: 0.7 },
);

/* ---------- First pullback ---------- */

const firstPullback = pathPair(
  [
    [0, 120],
    [3, 118],
    [6, 121.5],
    [9, 118.5],
    [13, 135],
    [16, 128],
    [22, 145],
  ],
  [
    { t: "line", from: [0, 121.8], to: [12, 121.8], tone: "muted", dash: true, label: "Old range", labelAt: "start" },
    { t: "label", at: [12, 133], text: "Breakout", tone: "bull" },
    { t: "label", at: [16, 128], text: "First pullback", tone: "bull", pos: "below" },
    { t: "level", y: 130, kind: "entry", from: 17 },
    { t: "level", y: 126.5, kind: "stop", from: 17 },
    { t: "level", y: 145, kind: "target", from: 17 },
  ],
  "Price breaks out of a range with a strong move, then makes its first shallow pullback. Buyers step in, and the new uptrend continues.",
  {
    axis: 260,
    rename: { Breakout: "Breakdown", "First pullback": "First bounce" },
    alt: "Price breaks down from a range with a strong move, then makes its first weak bounce. Sellers step in, and the new downtrend continues.",
  },
  { seed: 923, vol: 1 },
);

/* ---------- Second entry ---------- */

const secondEntry = pathPair(
  [
    [0, 110],
    [6, 135],
    [9, 127],
    [11, 131.5],
    [14, 125.5],
    [20, 143],
  ],
  [
    { t: "label", at: [9, 127], text: "Leg 1", tone: "acc", pos: "below" },
    { t: "label", at: [11, 131.5], text: "1st entry fails", tone: "bear" },
    { t: "label", at: [14, 125.5], text: "2nd entry", tone: "bull", pos: "below" },
    { t: "level", y: 128, kind: "entry", from: 15 },
    { t: "level", y: 124.5, kind: "stop", from: 15 },
    { t: "level", y: 143, kind: "target", from: 15 },
  ],
  "In an uptrend, price pulls back in two legs. The first attempt to resume the trend fails; the second attempt, after the second leg down, works.",
  {
    axis: 252,
    rename: {},
    alt: "In a downtrend, price bounces in two legs. The first attempt to resume the trend fails; the second attempt, after the second leg up, works.",
  },
  { seed: 925, vol: 0.9 },
);

/* ---------- Three pushes ---------- */

const threePushes = pathPair(
  [
    [0, 152],
    [4, 138],
    [6, 143],
    [10, 131],
    [12, 136],
    [16, 126],
    [22, 143],
  ],
  [
    { t: "line", from: [4, 138], to: [17, 124], tone: "acc", dash: true },
    { t: "label", at: [4, 138], text: "Push 1", tone: "acc", pos: "below" },
    { t: "label", at: [10, 131], text: "Push 2", tone: "acc", pos: "below" },
    { t: "label", at: [16, 126], text: "Push 3", tone: "bull", pos: "below" },
    { t: "level", y: 130, kind: "entry", from: 17 },
    { t: "level", y: 124.5, kind: "stop", from: 17 },
    { t: "level", y: 143, kind: "target", from: 17 },
  ],
  "Price makes three pushes down, each a new low but with less force. After the third push it reverses up.",
  {
    axis: 268,
    rename: {},
    alt: "Price makes three pushes up, each a new high but with less force. After the third push it reverses down.",
  },
  { seed: 927, vol: 1 },
);

const base = { category: "price-action" } as const;

export const PRICE_ACTION: Pattern[] = [
  {
    ...base,
    slug: "breakout-and-retest",
    name: "Breakout and Retest",
    aka: ["Breakdown and retest", "Break and retest"],
    bias: "both",
    kind: "continuation",
    summary:
      "Price breaks a key level, comes back to test it from the other side, and holds: a safer entry than chasing the breakout.",
    identify: [
      "A clear level tested several times.",
      "A decisive break through it.",
      "A pullback to the broken level.",
      "The level holds, with price rejecting it.",
    ],
    psychology: [
      "Traders who missed the breakout wait for a better price.",
      "Those trapped on the wrong side exit near break-even at the level, adding to the push.",
    ],
    confirmation: ["A rejection candle at the retest.", "Lighter volume on the pullback than on the breakout."],
    trade: {
      entry: "As price turns away from the retested level.",
      stopLoss: "Back through the level, beyond the retest's extreme.",
      target: "The pattern's measured move, or the next major level.",
    },
    invalidation: [
      "Price closes back through the level and stays there.",
      "Mistake: waiting for a retest that never comes. Strong breakouts often do not retest.",
    ],
    related: ["support-resistance-flip", "bull-and-bear-trap", "first-pullback"],
    ...retest,
  },
  {
    ...base,
    slug: "support-resistance-flip",
    name: "Support and Resistance Flip",
    aka: ["Support resistance flip", "Role reversal", "Polarity principle", "S/R flip"],
    bias: "both",
    kind: "continuation",
    summary: "Once broken, old resistance tends to become support, and old support tends to become resistance.",
    identify: [
      "A level that stopped price several times.",
      "A clean break through it.",
      "Later, the same level stops price from the other side.",
    ],
    psychology: [
      "Sellers who sold at resistance are now losing; they buy back at break-even.",
      "Buyers who missed the breakout buy the first pullback to the level.",
    ],
    confirmation: ["More than one touch on each side of the level.", "Rejection candles where the level is retested."],
    trade: {
      entry: "On a rejection from the flipped level.",
      stopLoss: "Back through the level, beyond the latest swing.",
      target: "The next major level in the trend's direction.",
    },
    invalidation: [
      "Price slices back through the level without hesitation.",
      "Mistake: drawing levels as exact lines. Treat them as zones.",
    ],
    related: ["breakout-and-retest", "market-structure", "rectangle"],
    ...flip,
  },
  {
    ...base,
    slug: "trendline-break",
    name: "Trendline Break",
    aka: ["Trendline breakout", "Trendline breakdown"],
    bias: "both",
    kind: "reversal",
    summary:
      "Price breaks through a trendline that held several touches: an early sign that the trend is weakening or ending.",
    identify: [
      "A trendline with at least three touches.",
      "A close through the line.",
      "Often a retest of the line from the other side.",
    ],
    psychology: [
      "The rhythm of the trend is broken.",
      "Trend traders take profit, and early counter-trend traders step in.",
    ],
    confirmation: [
      "A close beyond the line, not just a wick.",
      "A break of the last swing point (market structure) confirms further.",
    ],
    trade: {
      entry: "On the retest of the broken trendline, or on the break of the last swing.",
      stopLoss: "Beyond the last swing extreme before the break.",
      target: "The previous swing high (or low), then beyond.",
    },
    invalidation: [
      "Price returns to the trend's side of the line and resumes the trend.",
      "Mistake: redrawing the trendline to fit every new candle.",
    ],
    related: ["break-of-structure", "change-of-character", "breakout-and-retest"],
    ...trendlineBreak,
  },
  {
    ...base,
    slug: "bull-and-bear-trap",
    name: "Bull and Bear Trap",
    aka: ["Bull trap", "Bear trap", "Failed breakout", "Failed breakdown"],
    bias: "both",
    kind: "reversal",
    summary: "A breakout (or breakdown) that quickly fails and reverses, trapping traders who acted on it.",
    identify: [
      "Bear trap: price breaks below support, then closes back above it.",
      "Bull trap: price breaks above resistance, then closes back below it.",
      "The failure happens within a few candles.",
    ],
    psychology: [
      "Breakout traders and stop orders at the level supply the fuel.",
      "When price reverses, trapped traders must exit, pushing it further the other way.",
    ],
    confirmation: ["A close back inside the range.", "Little or no follow-through beyond the level."],
    trade: {
      entry: "When price closes back inside the range.",
      stopLoss: "Beyond the trap's extreme.",
      target: "The other side of the range, then beyond.",
    },
    invalidation: [
      "Price breaks out again and holds beyond the level.",
      "Mistake: assuming every break will fail. Most trend moves start with a break.",
    ],
    related: ["liquidity-sweep", "swing-failure-pattern", "wyckoff-spring"],
    ...trap,
  },
  {
    ...base,
    slug: "wolfe-wave",
    name: "Wolfe Wave",
    aka: ["Bullish Wolfe wave", "Bearish Wolfe wave"],
    bias: "both",
    kind: "reversal",
    summary:
      "A five-point wedge where point 5 overshoots the 1–3 line. The target is the line drawn through points 1 and 4.",
    identify: [
      "Points 1 to 4 form a wedge (converging lines through 1–3 and 2–4).",
      "Point 3 goes beyond point 1, and point 4 goes beyond point 1's level.",
      "Point 5 overshoots the 1–3 line.",
      "The line through points 1 and 4 projects the target and timing.",
    ],
    psychology: [
      "The overshoot at point 5 traps late traders in the wedge's direction.",
      "Price then swings back to its balance line.",
    ],
    confirmation: ["A reversal candle at point 5.", "Price moves back inside the wedge."],
    trade: {
      entry: "At point 5, after a reversal signal.",
      stopLoss: "Beyond point 5's extreme.",
      target: "The 1–4 line.",
    },
    invalidation: ["Price keeps going well past point 5.", "Mistake: forcing five points onto random swings."],
    related: ["falling-wedge", "rising-wedge", "ending-diagonal"],
    ...wolfe,
  },
  {
    ...base,
    slug: "ross-hook",
    name: "Ross Hook",
    bias: "both",
    kind: "continuation",
    summary:
      "Joe Ross's setup: the first pullback after a new trend breaks point 2 of a 1-2-3 formation. The high before that pullback is the hook.",
    identify: [
      "A 1-2-3 low (or high) starts a trend.",
      "Price breaks point 2 and makes a new extreme.",
      "The first failure to make a further extreme forms the hook.",
    ],
    psychology: ["Early profit-taking creates the hook.", "A break of the hook shows the trend has resumed."],
    confirmation: ["A break of the hook with momentum."],
    trade: {
      entry: "On the break of the hook.",
      stopLoss: "Beyond the pullback's extreme.",
      target: "A multiple of the risk, or the next major level.",
    },
    invalidation: ["The pullback breaks point 3.", "Mistake: entering before the hook breaks."],
    related: ["one-two-three-reversal", "first-pullback", "market-structure"],
    ...rossHook,
  },
  {
    ...base,
    slug: "darvas-box",
    name: "Darvas Box",
    aka: ["Darvas box breakout"],
    bias: "both",
    kind: "continuation",
    summary:
      "Nicolas Darvas's method: a trending stock pauses in a box between a new high and a floor. A break above the box starts the next leg.",
    identify: [
      "A stock in a strong uptrend makes a new high.",
      "The high holds for at least three days, forming the box top.",
      "A low that holds for at least three days forms the box bottom.",
      "Price breaks above the box top.",
    ],
    psychology: [
      "The box is a pause while new buyers absorb profit-taking.",
      "The breakout shows demand has taken over again.",
    ],
    confirmation: ["Rising volume on the breakout."],
    trade: {
      entry: "On the break above the box top.",
      stopLoss: "Just below the box bottom.",
      target: "Trail the stop to each new box as the trend continues.",
    },
    invalidation: [
      "Price breaks below the box bottom.",
      "Mistake: drawing boxes in a sideways market. The method needs a strong trend.",
    ],
    related: ["rectangle", "volatility-contraction-pattern", "staircase"],
    ...darvas,
  },
  {
    ...base,
    slug: "opening-range-breakout",
    name: "Opening Range Breakout",
    aka: ["ORB", "Opening range breakdown"],
    bias: "both",
    kind: "setup",
    summary:
      "An intraday setup: mark the high and low of the first few minutes of the session, then trade the break of that range.",
    identify: [
      "Mark the range of the first 5, 15 or 30 minutes.",
      "Wait for a candle to close beyond the range high or low.",
      "Works best on days with a clear catalyst or trend.",
    ],
    psychology: [
      "The opening range captures the market's first reaction to overnight news.",
      "A break shows which side won the opening battle.",
    ],
    confirmation: ["A close beyond the range, not just a wick.", "Volume rising on the break."],
    trade: {
      entry: "On the close beyond the opening range.",
      stopLoss: "The middle or the other side of the range.",
      target: "One to two times the range height, or the previous day's high or low.",
    },
    invalidation: ["Price returns inside the range.", "Mistake: trading the ORB on quiet, rangebound days."],
    related: ["initial-balance-breakout", "gap-and-go", "rectangle"],
    ...orb,
  },
  {
    ...base,
    slug: "initial-balance-breakout",
    name: "Initial Balance Breakout",
    aka: ["IB breakout", "Initial balance extension"],
    bias: "both",
    kind: "setup",
    summary:
      "From market profile: the first hour's range is the initial balance (IB). A break beyond it often extends about one IB width.",
    identify: [
      "Mark the high and low of the session's first hour.",
      "A narrow IB often leads to a range extension later in the day.",
      "Wait for price to break and hold beyond the IB high or low.",
    ],
    psychology: [
      "Early traders set the day's initial value area.",
      "A break beyond it shows that longer-term traders are taking over.",
    ],
    confirmation: ["Acceptance beyond the IB: price holds there for several candles."],
    trade: {
      entry: "On a hold beyond the IB high (or low).",
      stopLoss: "Back inside the IB.",
      target: "One times the IB width beyond the break (1.5× and 2× for strong days).",
    },
    invalidation: [
      "Price returns quickly inside the IB.",
      "Mistake: using a wide IB. Wide first hours often mean a range day.",
    ],
    related: ["opening-range-breakout", "rectangle", "narrow-range"],
    ...ib,
  },
  {
    ...base,
    slug: "narrow-range",
    name: "Narrow Range (NR4 and NR7)",
    aka: ["NR4", "NR7", "Narrow range 4", "Narrow range 7", "Narrow range bar"],
    bias: "both",
    kind: "setup",
    summary:
      "A candle with the smallest high-to-low range of the last 4 (NR4) or 7 (NR7) candles: a quiet moment that often comes before a bigger move.",
    identify: [
      "NR4: the narrowest range of the last four candles.",
      "NR7: the narrowest range of the last seven candles.",
      "Combined with an inside bar (NR7 inside), it is an even tighter setup.",
    ],
    psychology: [
      "Volatility shrinks, and it tends to expand again afterwards.",
      "The breakout from the narrow candle shows which side moves first.",
    ],
    confirmation: ["A break of the narrow candle's high or low."],
    trade: {
      entry: "On the break of the narrow candle's high (or low).",
      stopLoss: "The other side of the narrow candle.",
      target: "Two to three times the risk, or the next level.",
    },
    invalidation: [
      "Price breaks out one way, then reverses through the other side.",
      "Mistake: taking every NR7 without the trend's direction in mind.",
    ],
    related: ["inside-bar", "inside-inside", "compression-breakout"],
    ...narrowRange,
  },
  {
    ...base,
    slug: "inside-inside",
    name: "Inside-Inside",
    aka: ["Inside-inside pattern", "Double inside bar", "ii pattern"],
    bias: "both",
    kind: "setup",
    summary:
      "Two inside bars in a row, the second inside the first: a tight coil that often leads to a sharp breakout.",
    identify: [
      "A mother candle with a wide range.",
      "An inside candle within it.",
      "A second inside candle within the first inside candle.",
    ],
    psychology: [
      "Two quiet candles in a row show indecision is building up.",
      "The breakout releases that energy quickly.",
    ],
    confirmation: ["A break of the second inside candle's high or low."],
    trade: {
      entry: "On the break of the second inside candle.",
      stopLoss: "The other side of the second inside candle (or the first).",
      target: "The mother candle's extreme, then a multiple of the risk.",
    },
    invalidation: [
      "A false break that reverses through the other side.",
      "Mistake: setting the stop beyond the mother candle, which makes the risk too large.",
    ],
    related: ["inside-bar", "narrow-range", "outside-inside"],
    ...insideInside,
  },
  {
    ...base,
    slug: "outside-inside",
    name: "Outside-Inside",
    aka: ["Outside-inside pattern", "Outside then inside bar"],
    bias: "both",
    kind: "setup",
    summary:
      "An outside bar followed by an inside bar: a burst of volatility, then a pause. Trade the break of the inside bar.",
    identify: [
      "An outside candle whose range covers the previous candle.",
      "An inside candle within the outside candle.",
      "Price breaks the inside candle's high or low.",
    ],
    psychology: [
      "The outside bar shows a fight between buyers and sellers.",
      "The inside bar shows a pause before the winner is clear.",
    ],
    confirmation: ["A close beyond the inside candle, ideally in the outside bar's direction."],
    trade: {
      entry: "On the break of the inside candle.",
      stopLoss: "The other side of the inside candle.",
      target: "Beyond the outside candle's extreme.",
    },
    invalidation: [
      "Price breaks one way, then reverses through the other side.",
      "Mistake: ignoring the outside bar's direction and the trend.",
    ],
    related: ["outside-bar", "inside-bar", "inside-inside"],
    ...outsideInside,
  },
  {
    ...base,
    slug: "volatility-contraction-pattern",
    name: "Volatility Contraction Pattern",
    aka: ["VCP"],
    bias: "bullish",
    kind: "continuation",
    summary:
      "Mark Minervini's base: after a strong advance, two to four pullbacks, each smaller than the last, before a breakout through the pivot.",
    identify: [
      "A prior uptrend.",
      "Two to four contractions, each shallower (e.g. 25%, 12%, 6%, 3%).",
      "Volume dries up as the contractions tighten.",
      "A pivot high just above the last contraction.",
    ],
    psychology: [
      "Each pullback shakes out fewer sellers.",
      "When supply is exhausted, a small amount of demand can push price through the pivot.",
    ],
    confirmation: ["Volume very low in the last contraction.", "Volume surges on the break through the pivot."],
    trade: {
      entry: "On the break above the pivot.",
      stopLoss: "Below the last contraction's low.",
      target: "Trail the stop, or a multiple of the risk.",
    },
    invalidation: [
      "Price breaks below the last contraction's low.",
      "Mistake: buying before the contractions have tightened.",
    ],
    related: ["cup-and-handle", "darvas-box", "compression-breakout"],
    diagram: vcp,
  },
  {
    ...base,
    slug: "compression-breakout",
    name: "Compression Breakout",
    aka: ["Squeeze breakout", "Coil breakout", "Tight range breakout"],
    bias: "both",
    kind: "continuation",
    summary:
      "Price coils in a tight range with shrinking candles, then breaks out with a wide candle in the trend's direction.",
    identify: [
      "A prior trend.",
      "A tight range of small, overlapping candles.",
      "Volume and volatility fall during the coil.",
      "A wide candle breaks out of the range.",
    ],
    psychology: [
      "Neither side wants to commit, so price coils.",
      "Low volatility tends to be followed by high volatility.",
    ],
    confirmation: ["A strong close beyond the range.", "Volume returns on the breakout."],
    trade: {
      entry: "On the breakout candle's close.",
      stopLoss: "The other side of the compression range.",
      target: "The size of the prior trend leg, or a multiple of the risk.",
    },
    invalidation: [
      "Price returns into the range after the break.",
      "Mistake: taking breakouts against the main trend.",
    ],
    related: ["narrow-range", "volatility-contraction-pattern", "bull-pennant"],
    ...compression,
  },
  {
    ...base,
    slug: "first-pullback",
    name: "First Pullback",
    aka: ["First pullback after breakout"],
    bias: "both",
    kind: "continuation",
    summary:
      "The first pullback after a breakout or new trend is often the best one to buy (or sell): the trend is fresh, and many traders are waiting to join.",
    identify: [
      "A strong breakout or impulse move starts a new trend.",
      "The first pullback is shallow and orderly.",
      "It usually holds above the breakout level or a short moving average.",
    ],
    psychology: [
      "Traders who missed the breakout wait for a dip.",
      "Fresh trends rarely reverse at the first pullback.",
    ],
    confirmation: ["A reversal candle at the end of the pullback."],
    trade: {
      entry: "As the pullback turns back in the trend's direction.",
      stopLoss: "Beyond the pullback's extreme.",
      target: "The breakout's high (or low), then a measured move.",
    },
    invalidation: [
      "The pullback falls back into the old range.",
      "Mistake: treating the third or fourth pullback as fresh. Later pullbacks are riskier.",
    ],
    related: ["breakout-and-retest", "second-entry", "bull-flag"],
    ...firstPullback,
  },
  {
    ...base,
    slug: "second-entry",
    name: "Second Entry",
    aka: ["Second entry pattern", "H2", "L2", "ABC pullback"],
    bias: "both",
    kind: "continuation",
    summary:
      "Price-action traders' rule: when the first attempt to resume a trend fails, the second attempt after a two-legged pullback is more reliable.",
    identify: [
      "A trend makes a two-legged pullback.",
      "The first attempt to resume the trend (first entry) fails.",
      "The second leg ends, and a second entry signal forms.",
      "In an uptrend this is called a high 2 (H2); in a downtrend, a low 2 (L2).",
    ],
    psychology: [
      "Counter-trend traders get two chances and fail both times.",
      "After the second failure, they give up and the trend resumes.",
    ],
    confirmation: ["A strong signal candle at the end of the second leg."],
    trade: {
      entry: "Above the signal candle's high (or below its low).",
      stopLoss: "Beyond the second leg's extreme.",
      target: "The trend's previous extreme, then beyond.",
    },
    invalidation: [
      "The second entry also fails, which may mean the trend is reversing.",
      "Mistake: counting legs in a sideways market.",
    ],
    related: ["first-pullback", "abc-correction", "ross-hook"],
    ...secondEntry,
  },
  {
    ...base,
    slug: "three-pushes",
    name: "Three Pushes",
    aka: ["Three pushes up", "Three pushes down", "Three-push pattern"],
    bias: "both",
    kind: "reversal",
    summary:
      "Three pushes to new extremes, each with less force, often forming a wedge. After the third push, the trend usually reverses.",
    identify: [
      "Three pushes in the trend's direction, each a new high (or low).",
      "The pushes lose momentum, often forming a wedge.",
      "The pullbacks between pushes are similar in size.",
    ],
    psychology: [
      "Each push draws in fewer new traders.",
      "After the third push, trend traders take profit and the move reverses.",
    ],
    confirmation: ["Momentum divergence on the third push.", "A reversal candle after the third push."],
    trade: {
      entry: "On a reversal signal after the third push.",
      stopLoss: "Beyond the third push's extreme.",
      target: "The start of the second push, then the start of the pattern.",
    },
    invalidation: ["A fourth strong push.", "Mistake: counting pushes without the loss of momentum."],
    related: ["three-drives", "falling-wedge", "rising-wedge"],
    ...threePushes,
  },
];
