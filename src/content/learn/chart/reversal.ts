import { candlesFromPath, mirror, mirrorPath, pathChart } from "@/lib/candles";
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

/* ---------- Triple Top / Bottom ---------- */

const TT_PATH: Pt[] = [
  [0, 104],
  [5, 118],
  [10, 148],
  [14, 131],
  [18, 148],
  [22, 131],
  [26, 148],
  [30, 135],
  [32, 127],
  [34, 124],
  [37, 130],
  [45, 112],
];

const tripleTop = pathChart(
  TT_PATH,
  [
    { t: "label", at: [10, 148], text: "Top 1", tone: "acc" },
    { t: "label", at: [18, 148], text: "Top 2", tone: "acc" },
    { t: "label", at: [26, 148], text: "Top 3", tone: "acc" },
    { t: "line", from: [5, 148], to: [28, 148], tone: "muted", dash: true },
    { t: "line", from: [5, 131], to: [45, 131], tone: "acc", label: "Neckline" },
    { t: "arrow", from: [6, 147.5], to: [6, 131.5], tone: "muted", label: "Height" },
    { t: "label", at: [34, 124], text: "Break", tone: "bear", pos: "below" },
    { t: "arrow", from: [41, 130.5], to: [41, 114.5], tone: "bear", label: "Height" },
    { t: "level", y: 129, kind: "entry", from: 32 },
    { t: "level", y: 150, kind: "stop", from: 26 },
    { t: "level", y: 114, kind: "target", from: 32 },
  ],
  "Uptrend that stalls at the same high three times, with two pullbacks forming a flat neckline, then a close below the neckline and a fall equal to the pattern's height.",
  { seed: 13 },
);

const tripleBottom = mirrorPath(
  tripleTop,
  TT_PATH,
  252,
  { "Top 1": "Bottom 1", "Top 2": "Bottom 2", "Top 3": "Bottom 3", Break: "Breakout" },
  "Downtrend that holds at the same low three times, with two bounces forming a flat neckline, then a close above the neckline and a rise equal to the pattern's height.",
  { seed: 21 },
);

/* ---------- Rounding Top / Bottom ---------- */

const RT_PATH: Pt[] = [
  [0, 106],
  [4, 114],
  [8, 122],
  [12, 132],
  [16, 139],
  [20, 143],
  [24, 145],
  [28, 143],
  [32, 139],
  [36, 132],
  [40, 122],
  [43, 117],
  [45, 114],
  [48, 119],
  [56, 98],
];

const roundingTop = pathChart(
  RT_PATH,
  [
    { t: "label", at: [24, 145], text: "Rounded top", tone: "acc" },
    { t: "line", from: [7, 122], to: [56, 122], tone: "acc", label: "Support" },
    { t: "arrow", from: [24, 144.5], to: [24, 122.5], tone: "muted", label: "Height" },
    { t: "label", at: [43, 117], text: "Break", tone: "bear", pos: "below" },
    { t: "arrow", from: [52, 121.5], to: [52, 99.5], tone: "bear", label: "Height" },
    { t: "level", y: 120, kind: "entry", from: 42 },
    { t: "level", y: 133, kind: "stop", from: 36 },
    { t: "level", y: 100, kind: "target", from: 42 },
  ],
  "A slow, dome-shaped turn from rising to falling prices, then a close below the support level where the dome began and a fall equal to the dome's height.",
  { seed: 17, vol: 2.4 },
);

const roundingBottom = mirrorPath(
  roundingTop,
  RT_PATH,
  244,
  { "Rounded top": "Rounded bottom", Support: "Resistance", Break: "Breakout" },
  "A slow, bowl-shaped turn from falling to rising prices, then a close above the resistance level where the bowl began and a rise equal to the bowl's depth.",
  { seed: 23, vol: 2.4 },
);

/* ---------- Rising / Falling Wedge ---------- */

const RW_PATH: Pt[] = [
  [0, 108],
  [2, 103.2],
  [5, 127],
  [8, 112.8],
  [11, 130.6],
  [14, 122.4],
  [17, 134.2],
  [19, 128.5],
  [21, 122],
  [23, 126],
  [32, 102],
];

const risingWedge = pathChart(
  RW_PATH,
  [
    { t: "line", from: [2, 103.2], to: [20, 132], tone: "acc" },
    { t: "line", from: [5, 127], to: [20, 136], tone: "acc" },
    { t: "label", at: [12, 132], text: "Rising wedge", tone: "acc" },
    { t: "label", at: [21, 122], text: "Break", tone: "bear", pos: "below" },
    { t: "level", y: 129, kind: "entry", from: 19 },
    { t: "level", y: 135.5, kind: "stop", from: 17 },
    { t: "level", y: 104, kind: "target", from: 19 },
  ],
  "Price climbs between two rising lines that squeeze together, the lower one steeper, then closes below the lower line and falls back towards where the wedge began.",
  { seed: 29, vol: 1.1 },
);

const fallingWedge = mirrorPath(
  risingWedge,
  RW_PATH,
  236,
  { "Rising wedge": "Falling wedge", Break: "Breakout" },
  "Price falls between two falling lines that squeeze together, the upper one steeper, then closes above the upper line and rises back towards where the wedge began.",
  { seed: 31, vol: 1.1 },
);

export const REVERSAL: Pattern[] = [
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
  {
    slug: "triple-top",
    name: "Triple Top",
    category: "chart-patterns",
    bias: "bearish",
    kind: "reversal",
    summary:
      "Three peaks at about the same price: buyers fail three times at one level, a stronger warning than a double top.",
    identify: [
      "Appears after an uptrend.",
      "Three peaks at about the same price, with two pullbacks between them.",
      "The two pullback lows form the neckline.",
      "It takes longer to form than a double top, often months on a daily chart.",
    ],
    psychology: [
      "Each rally meets sellers at the same level, so supply there is large.",
      "Every failed attempt leaves more buyers waiting to sell at breakeven.",
      "The break of the neckline shows buyers have given up defending the pullbacks.",
    ],
    confirmation: [
      "A close below the neckline.",
      "Volume falling on each peak and rising on the break.",
      "A failed retest of the neckline from below.",
    ],
    trade: {
      entry: "Sell on the close below the neckline, or on the failed retest.",
      stopLoss: "Above the highest of the three peaks.",
      target: "Height from the peaks to the neckline, projected down from the break.",
    },
    invalidation: [
      "A close above all three peaks, which turns the pattern into a breakout.",
      "Price closes back above the neckline after breaking it.",
      "Mistake: shorting at the third peak. A third test of resistance often breaks it.",
    ],
    related: ["triple-bottom", "double-top", "head-and-shoulders"],
    diagram: tripleTop,
  },
  {
    slug: "triple-bottom",
    name: "Triple Bottom",
    category: "chart-patterns",
    bias: "bullish",
    kind: "reversal",
    summary: "Three lows at about the same price: sellers fail three times at one level and the downtrend may be over.",
    identify: [
      "Appears after a downtrend.",
      "Three lows at about the same price, with two bounces between them.",
      "The two bounce highs form the neckline.",
      "The lows can differ slightly; what matters is that none breaks clearly lower.",
    ],
    psychology: [
      "Each fall meets buyers at the same level, so demand there is large.",
      "Sellers run out of conviction after the third failure.",
      "A close above the neckline traps late sellers and forces them to buy back.",
    ],
    confirmation: [
      "A close above the neckline.",
      "Rising volume on the breakout.",
      "A pullback to the neckline that holds as support.",
    ],
    trade: {
      entry: "Buy on the close above the neckline, or on the retest that holds.",
      stopLoss: "Below the lowest of the three lows.",
      target: "Height from the lows to the neckline, projected up from the breakout.",
    },
    invalidation: [
      "A close below all three lows.",
      "Price falls back below the neckline after the breakout.",
      "Mistake: buying the third low before the neckline breaks.",
    ],
    related: ["triple-top", "double-bottom", "inverse-head-and-shoulders"],
    diagram: tripleBottom,
  },
  {
    slug: "rounding-top",
    name: "Rounding Top",
    aka: ["Inverted saucer"],
    category: "chart-patterns",
    bias: "bearish",
    kind: "reversal",
    summary: "A slow, dome-shaped turn from up to down: buying fades gradually rather than in one sharp reversal.",
    identify: [
      "Appears after an uptrend.",
      "Price rises more and more slowly, flattens, then starts to fall more and more quickly.",
      "No single sharp peak. The top looks like an upside-down bowl.",
      "Support is the price where the dome started on the left side.",
    ],
    psychology: [
      "Buyers lose interest gradually instead of all at once.",
      "Sellers take over slowly as the rally runs out of new money.",
      "Breaking the starting level shows the whole advance has been given back.",
    ],
    confirmation: [
      "A close below the support where the dome began.",
      "Volume often rises as the right side falls.",
      "A failed retest of the support from below.",
    ],
    trade: {
      entry: "Sell on the close below support.",
      stopLoss: "Above the most recent swing high on the right side of the dome.",
      target: "Height of the dome, projected down from the break.",
    },
    invalidation: [
      "Price turns back up and makes a new high above the dome.",
      "Mistake: calling a top while the right side is still flat. The pattern needs time to complete.",
    ],
    related: ["rounding-bottom", "head-and-shoulders"],
    diagram: roundingTop,
  },
  {
    slug: "rounding-bottom",
    name: "Rounding Bottom",
    aka: ["Saucer bottom", "Saucer"],
    category: "chart-patterns",
    bias: "bullish",
    kind: "reversal",
    summary:
      "A slow, bowl-shaped turn from down to up: selling fades gradually and buyers take over over weeks or months.",
    identify: [
      "Appears after a downtrend.",
      "Price falls more and more slowly, flattens, then starts to rise more and more quickly.",
      "No single sharp low. The bottom looks like a bowl or saucer.",
      "Resistance is the price where the bowl started on the left side.",
    ],
    psychology: [
      "Sellers lose interest gradually and the fall slows.",
      "Long-term buyers accumulate quietly at the bottom.",
      "Breaking the starting level shows the whole decline has been recovered.",
    ],
    confirmation: [
      "A close above the resistance where the bowl began.",
      "Volume often low at the bottom and rising on the right side.",
      "A pullback to the old resistance that holds as support.",
    ],
    trade: {
      entry: "Buy on the close above resistance, or on the retest that holds.",
      stopLoss: "Below the most recent swing low on the right side of the bowl.",
      target: "Depth of the bowl, projected up from the breakout.",
    },
    invalidation: [
      "Price turns back down and makes a new low below the bowl.",
      "Mistake: buying in the flat middle of the bowl. It can stay flat for a long time.",
    ],
    related: ["rounding-top", "cup-and-handle", "double-bottom"],
    diagram: roundingBottom,
  },
  {
    slug: "rising-wedge",
    name: "Rising Wedge",
    aka: ["Ascending wedge", "Bearish rising wedge"],
    category: "chart-patterns",
    bias: "bearish",
    kind: "reversal",
    summary:
      "Price climbs between two rising lines that converge: each push higher gains less, and a break down is likely.",
    identify: [
      "Two trendlines, both sloping up, that move closer together.",
      "The lower line (joining the lows) is steeper than the upper line.",
      "Each new high is only slightly above the last one.",
      "Most often found at the end of an uptrend, or as a bounce inside a downtrend.",
    ],
    psychology: [
      "Buyers are still pushing price up, but with less and less effect.",
      "Sellers step in earlier on every rally, squeezing the range.",
      "When the lower line breaks, buyers who bought the higher lows exit together.",
    ],
    confirmation: [
      "A close below the lower trendline.",
      "Volume shrinking as the wedge forms, then rising on the break.",
      "Momentum indicators such as RSI making lower highs while price makes higher highs.",
    ],
    trade: {
      entry: "Sell on the close below the lower trendline.",
      stopLoss: "Above the last high inside the wedge.",
      target: "The price where the wedge began.",
    },
    invalidation: [
      "A close above the upper trendline.",
      "Mistake: drawing a wedge from only two touches on each line. Wait for at least three in total.",
    ],
    related: ["falling-wedge", "bear-flag", "symmetrical-triangle"],
    diagram: risingWedge,
  },
  {
    slug: "falling-wedge",
    name: "Falling Wedge",
    aka: ["Descending wedge", "Bullish falling wedge"],
    category: "chart-patterns",
    bias: "bullish",
    kind: "reversal",
    summary:
      "Price falls between two falling lines that converge: each push lower gains less, and a break up is likely.",
    identify: [
      "Two trendlines, both sloping down, that move closer together.",
      "The upper line (joining the highs) is steeper than the lower line.",
      "Each new low is only slightly below the last one.",
      "Most often found at the end of a downtrend, or as a pullback inside an uptrend.",
    ],
    psychology: [
      "Sellers are still pushing price down, but with less and less effect.",
      "Buyers step in earlier on every fall, squeezing the range.",
      "When the upper line breaks, short sellers rush to buy back.",
    ],
    confirmation: [
      "A close above the upper trendline.",
      "Volume shrinking as the wedge forms, then rising on the breakout.",
      "RSI making higher lows while price makes lower lows (bullish divergence).",
    ],
    trade: {
      entry: "Buy on the close above the upper trendline.",
      stopLoss: "Below the last low inside the wedge.",
      target: "The price where the wedge began.",
    },
    invalidation: [
      "A close below the lower trendline.",
      "Mistake: buying before the breakout because the wedge looks nearly finished.",
    ],
    related: ["rising-wedge", "bull-flag", "symmetrical-triangle"],
    diagram: fallingWedge,
  },
];
