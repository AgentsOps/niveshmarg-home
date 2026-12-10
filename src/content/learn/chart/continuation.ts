import { mirrorPath, pathChart } from "@/lib/candles";
import type { Pattern, Pt } from "@/content/learn/types";

/* ---------- Bull / Bear Flag ---------- */

const FLAG_PATH: Pt[] = [
  [0, 101],
  [2, 100],
  [9, 140],
  [12, 133],
  [14, 137],
  [17, 130],
  [19, 134],
  [22, 127],
  [25, 137],
  [34, 172],
];

const bullFlag = pathChart(
  FLAG_PATH,
  [
    { t: "arrow", from: [0.5, 100.5], to: [0.5, 139.5], tone: "muted", label: "Pole" },
    { t: "line", from: [9, 140], to: [24, 131], tone: "acc" },
    { t: "line", from: [12, 133], to: [24, 125.8], tone: "acc" },
    { t: "label", at: [16, 137], text: "Flag", tone: "acc" },
    { t: "arrow", from: [30, 131.5], to: [30, 170.5], tone: "bull", label: "Pole height" },
    { t: "level", y: 132, kind: "entry", from: 24 },
    { t: "level", y: 126.5, kind: "stop", from: 22 },
    { t: "level", y: 171, kind: "target", from: 24 },
  ],
  "A sharp rally (the pole) followed by a small channel sloping gently down (the flag), then a close above the flag and a rise equal to the pole's height.",
  { seed: 41, vol: 1.1 },
);

const bearFlag = mirrorPath(
  bullFlag,
  FLAG_PATH,
  272,
  {},
  "A sharp fall (the pole) followed by a small channel sloping gently up (the flag), then a close below the flag and a fall equal to the pole's height.",
  { seed: 43, vol: 1.1 },
);

/* ---------- Bull / Bear Pennant ---------- */

const PENNANT_PATH: Pt[] = [
  [0, 101],
  [2, 100],
  [9, 140],
  [11, 131],
  [13, 138],
  [15, 133],
  [17, 136.5],
  [19, 134],
  [21, 140],
  [30, 176],
];

const bullPennant = pathChart(
  PENNANT_PATH,
  [
    { t: "arrow", from: [0.5, 100.5], to: [0.5, 139.5], tone: "muted", label: "Pole" },
    { t: "line", from: [9, 140], to: [20, 135.6], tone: "acc" },
    { t: "line", from: [11, 131], to: [20, 134.4], tone: "acc" },
    { t: "label", at: [14, 140], text: "Pennant", tone: "acc" },
    { t: "arrow", from: [26, 136], to: [26, 175.5], tone: "bull", label: "Pole height" },
    { t: "level", y: 137, kind: "entry", from: 20 },
    { t: "level", y: 130.5, kind: "stop", from: 11 },
    { t: "level", y: 176, kind: "target", from: 20 },
  ],
  "A sharp rally (the pole) followed by a small triangle of converging lines (the pennant), then a close above the pennant and a rise equal to the pole's height.",
  { seed: 47, vol: 0.9 },
);

const bearPennant = mirrorPath(
  bullPennant,
  PENNANT_PATH,
  272,
  {},
  "A sharp fall (the pole) followed by a small triangle of converging lines (the pennant), then a close below the pennant and a fall equal to the pole's height.",
  { seed: 53, vol: 0.9 },
);

/* ---------- Ascending / Descending Triangle ---------- */

const AT_PATH: Pt[] = [
  [0, 108],
  [4, 124],
  [8, 140],
  [12, 122],
  [17, 140],
  [21, 128],
  [25, 140],
  [28, 133],
  [31, 147],
  [33, 141],
  [42, 160],
];

const ascendingTriangle = pathChart(
  AT_PATH,
  [
    { t: "line", from: [6, 140], to: [32, 140], tone: "acc" },
    { t: "line", from: [12, 122], to: [30, 135.4], tone: "acc" },
    { t: "label", at: [17, 140], text: "Flat resistance", tone: "acc" },
    { t: "label", at: [21, 128], text: "Higher lows", tone: "acc", pos: "below" },
    { t: "arrow", from: [10, 139.5], to: [10, 122.5], tone: "muted", label: "Height" },
    { t: "arrow", from: [37, 140.5], to: [37, 157.5], tone: "bull", label: "Height" },
    { t: "level", y: 142, kind: "entry", from: 30 },
    { t: "level", y: 132, kind: "stop", from: 28 },
    { t: "level", y: 158, kind: "target", from: 30 },
  ],
  "Price keeps hitting the same high while each pullback ends higher, squeezing into a triangle with a flat top, then closes above the flat top and rises by the triangle's height.",
  { seed: 59, vol: 1.2 },
);

const descendingTriangle = mirrorPath(
  ascendingTriangle,
  AT_PATH,
  260,
  { "Flat resistance": "Flat support", "Higher lows": "Lower highs" },
  "Price keeps hitting the same low while each bounce ends lower, squeezing into a triangle with a flat bottom, then closes below the flat bottom and falls by the triangle's height.",
  { seed: 61, vol: 1.2 },
);

/* ---------- Ascending / Descending Channel ---------- */

const CH_PATH: Pt[] = [
  [0, 104],
  [2, 102.4],
  [7, 124.4],
  [12, 114.4],
  [17, 136.4],
  [22, 126.4],
  [27, 148.4],
  [32, 138.4],
  [36, 156],
];

const ascendingChannel = pathChart(
  CH_PATH,
  [
    { t: "line", from: [2, 102.4], to: [36, 143.2], tone: "acc" },
    { t: "line", from: [7, 124.4], to: [36, 159.2], tone: "acc" },
    { t: "label", at: [17, 136.4], text: "Higher high", tone: "acc" },
    { t: "label", at: [22, 126.4], text: "Higher low", tone: "acc", pos: "below" },
    { t: "level", y: 139.5, kind: "entry", from: 32 },
    { t: "level", y: 134, kind: "stop", from: 32 },
    { t: "level", y: 156, kind: "target", from: 32 },
  ],
  "Price rises between two parallel upward-sloping lines, bouncing off the lower line and stalling at the upper one; the example buys a touch of the lower line and targets the upper line.",
  { seed: 67, vol: 1.2 },
);

const descendingChannel = mirrorPath(
  ascendingChannel,
  CH_PATH,
  262,
  { "Higher high": "Lower low", "Higher low": "Lower high" },
  "Price falls between two parallel downward-sloping lines, turning down at the upper line and bouncing at the lower one; the example sells a touch of the upper line and targets the lower line.",
  { seed: 71, vol: 1.2 },
);

/* ---------- Cup and Handle ---------- */

const CUP_PATH: Pt[] = [
  [0, 130],
  [3, 140],
  [6, 128],
  [9, 118],
  [12, 112],
  [15, 110],
  [18, 112],
  [21, 118],
  [24, 128],
  [27, 140],
  [29, 134],
  [31, 131],
  [33, 138],
  [35, 146],
  [37, 142],
  [46, 171],
];

const cupAndHandle = pathChart(
  CUP_PATH,
  [
    { t: "line", from: [3, 140], to: [40, 140], tone: "acc", label: "Rim", labelAt: "start" },
    { t: "label", at: [15, 110], text: "Cup", tone: "acc", pos: "below" },
    { t: "label", at: [31, 131], text: "Handle", tone: "acc", pos: "below" },
    { t: "arrow", from: [15, 110.5], to: [15, 139.5], tone: "muted", label: "Depth" },
    { t: "arrow", from: [42, 140.5], to: [42, 169.5], tone: "bull", label: "Depth" },
    { t: "level", y: 142, kind: "entry", from: 33 },
    { t: "level", y: 130, kind: "stop", from: 31 },
    { t: "level", y: 170, kind: "target", from: 33 },
  ],
  "A rounded U-shaped dip and recovery back to the old high (the cup), a short shallow pullback (the handle), then a close above the rim and a rise equal to the cup's depth.",
  { seed: 73, vol: 2 },
);

export const CONTINUATION: Pattern[] = [
  {
    slug: "cup-and-handle",
    name: "Cup and Handle",
    category: "chart-patterns",
    bias: "bullish",
    kind: "continuation",
    summary:
      "A rounded U-shaped dip back to the old high, then a short shallow pullback: a pause before the uptrend continues.",
    identify: [
      "Appears in an uptrend.",
      "Cup: a rounded U-shaped decline and recovery back to the previous high (the rim). A sharp V is weaker.",
      "Handle: a short pullback near the rim, usually no deeper than a third of the cup.",
      "The handle is much shorter in time than the cup.",
    ],
    psychology: [
      "The cup shakes out weak holders while longer-term buyers accumulate.",
      "At the rim, holders from the old high sell to break even, creating the handle.",
      "Once that supply is absorbed, a break above the rim meets little resistance.",
    ],
    confirmation: [
      "A close above the rim.",
      "Volume drying up in the handle and expanding on the breakout.",
      "The handle stays in the upper half of the cup.",
    ],
    trade: {
      entry: "Buy on the close above the rim, or above the handle's high.",
      stopLoss: "Below the low of the handle.",
      target: "Depth of the cup, projected up from the rim.",
    },
    invalidation: [
      "The handle falls into the lower half of the cup.",
      "Price breaks the rim and closes back below it within a few candles.",
      "Mistake: buying in the handle before the breakout.",
    ],
    related: ["rounding-bottom", "bull-flag", "ascending-triangle"],
    diagram: cupAndHandle,
  },
  {
    slug: "bull-flag",
    name: "Bull Flag",
    aka: ["Bullish flag"],
    category: "chart-patterns",
    bias: "bullish",
    kind: "continuation",
    summary: "A sharp rally followed by a small downward-sloping channel: buyers rest briefly before the next leg up.",
    identify: [
      "Pole: a fast, near-vertical rally on strong volume.",
      "Flag: a small channel of parallel lines sloping gently down or sideways.",
      "The flag gives back only a small part of the pole, often less than half.",
      "The flag is short, a few candles to a few weeks.",
    ],
    psychology: [
      "Early buyers take some profit after the sharp move.",
      "Few sellers are willing to push price down hard, so the pullback is orderly.",
      "New buyers waiting for a dip step in, and the trend resumes.",
    ],
    confirmation: [
      "A close above the upper line of the flag.",
      "Volume low during the flag and rising on the breakout.",
      "The flag holds above the middle of the pole.",
    ],
    trade: {
      entry: "Buy on the close above the flag's upper line.",
      stopLoss: "Below the lowest point of the flag.",
      target: "Height of the pole, projected up from the breakout.",
    },
    invalidation: [
      "The flag falls below the middle of the pole.",
      "The flag lasts much longer than the pole took to form.",
      "Mistake: calling any pullback a flag. Without a sharp pole, it is just a pullback.",
    ],
    related: ["bear-flag", "bull-pennant", "cup-and-handle"],
    diagram: bullFlag,
  },
  {
    slug: "bear-flag",
    name: "Bear Flag",
    aka: ["Bearish flag"],
    category: "chart-patterns",
    bias: "bearish",
    kind: "continuation",
    summary: "A sharp fall followed by a small upward-sloping channel: sellers rest briefly before the next leg down.",
    identify: [
      "Pole: a fast, near-vertical fall on strong volume.",
      "Flag: a small channel of parallel lines sloping gently up or sideways.",
      "The flag recovers only a small part of the pole.",
      "The flag is short compared with the pole.",
    ],
    psychology: [
      "Short sellers take some profit after the sharp fall, causing a weak bounce.",
      "Buyers lack conviction, so the bounce is shallow and slow.",
      "Sellers return at higher prices and the fall resumes.",
    ],
    confirmation: [
      "A close below the lower line of the flag.",
      "Volume low during the flag and rising on the break.",
      "The flag stays below the middle of the pole.",
    ],
    trade: {
      entry: "Sell on the close below the flag's lower line.",
      stopLoss: "Above the highest point of the flag.",
      target: "Height of the pole, projected down from the break.",
    },
    invalidation: [
      "The flag rises above the pole's midpoint.",
      "Price closes back inside the flag soon after the break.",
      "Mistake: shorting a bounce that has no sharp pole before it.",
    ],
    related: ["bull-flag", "bear-pennant", "descending-triangle"],
    diagram: bearFlag,
  },
  {
    slug: "bull-pennant",
    name: "Bull Pennant",
    aka: ["Bullish pennant"],
    category: "chart-patterns",
    bias: "bullish",
    kind: "continuation",
    summary:
      "A sharp rally followed by a small triangle of converging lines: a brief pause before the uptrend continues.",
    identify: [
      "Pole: a fast, near-vertical rally.",
      "Pennant: a small symmetrical triangle, with lower highs and higher lows.",
      "The pennant is small next to the pole and short in time.",
      "Like a flag, but the lines converge instead of running parallel.",
    ],
    psychology: [
      "After the sharp move, buyers and sellers briefly agree on price.",
      "The range tightens as both sides wait.",
      "Buyers, still in control, push price out of the top.",
    ],
    confirmation: [
      "A close above the pennant's upper line.",
      "Volume shrinking inside the pennant and rising on the breakout.",
    ],
    trade: {
      entry: "Buy on the close above the upper line.",
      stopLoss: "Below the lowest point of the pennant.",
      target: "Height of the pole, projected up from the breakout.",
    },
    invalidation: [
      "A close below the pennant's lower line.",
      "The pennant drags on until the lines meet without a breakout.",
      "Mistake: confusing it with a large symmetrical triangle that has no pole.",
    ],
    related: ["bear-pennant", "bull-flag", "symmetrical-triangle"],
    diagram: bullPennant,
  },
  {
    slug: "bear-pennant",
    name: "Bear Pennant",
    aka: ["Bearish pennant"],
    category: "chart-patterns",
    bias: "bearish",
    kind: "continuation",
    summary:
      "A sharp fall followed by a small triangle of converging lines: a brief pause before the downtrend continues.",
    identify: [
      "Pole: a fast, near-vertical fall.",
      "Pennant: a small symmetrical triangle, with lower highs and higher lows.",
      "The pennant is small next to the pole and short in time.",
    ],
    psychology: [
      "After the sharp fall, the market pauses as both sides reassess.",
      "Buyers cannot lift price meaningfully, so the range just tightens.",
      "Sellers, still in control, push price out of the bottom.",
    ],
    confirmation: [
      "A close below the pennant's lower line.",
      "Volume shrinking inside the pennant and rising on the break.",
    ],
    trade: {
      entry: "Sell on the close below the lower line.",
      stopLoss: "Above the highest point of the pennant.",
      target: "Height of the pole, projected down from the break.",
    },
    invalidation: ["A close above the pennant's upper line.", "Mistake: shorting inside the pennant before it breaks."],
    related: ["bull-pennant", "bear-flag", "symmetrical-triangle"],
    diagram: bearPennant,
  },
  {
    slug: "ascending-triangle",
    name: "Ascending Triangle",
    category: "chart-patterns",
    bias: "bullish",
    kind: "continuation",
    summary: "A flat top with rising lows: buyers keep pressing against one price until it gives way.",
    identify: [
      "A horizontal resistance line touched at least twice.",
      "A rising support line joining at least two higher lows.",
      "The two lines squeeze price into a narrowing triangle.",
      "Usually forms in an uptrend.",
    ],
    psychology: [
      "Sellers defend one fixed price.",
      "Buyers step in at higher and higher prices on every dip, showing growing demand.",
      "Eventually the sellers at resistance are used up and price breaks out.",
    ],
    confirmation: [
      "A close above the flat resistance.",
      "Rising volume on the breakout.",
      "Old resistance holding as support on a retest.",
    ],
    trade: {
      entry: "Buy on the close above resistance, or on the retest that holds.",
      stopLoss: "Below the last higher low.",
      target: "Height of the triangle at its widest, projected up from the breakout.",
    },
    invalidation: ["A close below the rising support line.", "Mistake: buying at resistance before the breakout."],
    related: ["descending-triangle", "symmetrical-triangle", "bull-flag"],
    diagram: ascendingTriangle,
  },
  {
    slug: "descending-triangle",
    name: "Descending Triangle",
    category: "chart-patterns",
    bias: "bearish",
    kind: "continuation",
    summary: "A flat bottom with falling highs: sellers keep pressing against one price until it gives way.",
    identify: [
      "A horizontal support line touched at least twice.",
      "A falling resistance line joining at least two lower highs.",
      "The two lines squeeze price into a narrowing triangle.",
      "Usually forms in a downtrend.",
    ],
    psychology: [
      "Buyers defend one fixed price.",
      "Sellers accept lower and lower prices on every bounce, showing growing supply.",
      "Eventually the buyers at support are used up and price breaks down.",
    ],
    confirmation: [
      "A close below the flat support.",
      "Rising volume on the break.",
      "Old support acting as resistance on a retest.",
    ],
    trade: {
      entry: "Sell on the close below support, or on the failed retest.",
      stopLoss: "Above the last lower high.",
      target: "Height of the triangle at its widest, projected down from the break.",
    },
    invalidation: [
      "A close above the falling resistance line.",
      "Mistake: assuming support will hold just because it has held before.",
    ],
    related: ["ascending-triangle", "symmetrical-triangle", "bear-flag"],
    diagram: descendingTriangle,
  },
  {
    slug: "ascending-channel",
    name: "Ascending Channel",
    aka: ["Rising channel", "Up channel", "Ascending channel continuation"],
    category: "chart-patterns",
    bias: "bullish",
    kind: "continuation",
    summary: "Price rises between two parallel upward-sloping lines: a steady uptrend with predictable pullbacks.",
    identify: [
      "A lower trendline joining at least two higher lows.",
      "A parallel upper line joining at least two higher highs.",
      "Price keeps bouncing between the two lines.",
    ],
    psychology: [
      "Buyers step in at the lower line, where price looks cheap within the trend.",
      "Profit-taking appears at the upper line.",
      "The rhythm holds until one side gives up.",
    ],
    confirmation: [
      "A bullish candle at the lower line, such as a hammer or engulfing candle.",
      "Each touch of the lower line holding on a closing basis.",
    ],
    trade: {
      entry: "Buy near the lower line once price bounces from it.",
      stopLoss: "Just below the lower line.",
      target: "The upper line of the channel.",
    },
    invalidation: [
      "A close below the lower line ends the channel. It often leads to a deeper fall.",
      "Price failing to reach the upper line is an early warning that buyers are weakening.",
      "Mistake: shorting at the upper line against the trend.",
    ],
    related: ["descending-channel", "rising-wedge", "bull-flag"],
    diagram: ascendingChannel,
  },
  {
    slug: "descending-channel",
    name: "Descending Channel",
    aka: ["Falling channel", "Down channel", "Descending channel continuation"],
    category: "chart-patterns",
    bias: "bearish",
    kind: "continuation",
    summary: "Price falls between two parallel downward-sloping lines: a steady downtrend with predictable bounces.",
    identify: [
      "An upper trendline joining at least two lower highs.",
      "A parallel lower line joining at least two lower lows.",
      "Price keeps turning between the two lines.",
    ],
    psychology: [
      "Sellers return at the upper line, where price looks expensive within the trend.",
      "Short sellers take profit at the lower line, causing bounces.",
      "The rhythm holds until one side gives up.",
    ],
    confirmation: [
      "A bearish candle at the upper line, such as a shooting star or bearish engulfing.",
      "Each touch of the upper line holding on a closing basis.",
    ],
    trade: {
      entry: "Sell near the upper line once price turns down from it.",
      stopLoss: "Just above the upper line.",
      target: "The lower line of the channel.",
    },
    invalidation: [
      "A close above the upper line ends the channel.",
      "Price failing to reach the lower line is an early warning that sellers are weakening.",
      "Mistake: buying at the lower line against the trend.",
    ],
    related: ["ascending-channel", "falling-wedge", "bear-flag"],
    diagram: descendingChannel,
  },
];
