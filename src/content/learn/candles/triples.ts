import { DOWN, UP, downLine, twin, upLine } from "@/content/learn/candles/context";
import type { Diagram, Pattern } from "@/content/learn/types";

/* ---------- Morning / Evening Star ---------- */

const morningStar: Diagram = {
  candles: [...DOWN, [125, 126, 115, 116], [113.5, 115, 111, 113], [114, 123.5, 113.5, 123], [123, 127, 122, 126.5]],
  alt: "Downtrend, then a long red candle, a small candle that opens lower, and a long green candle that closes above the middle of the red candle.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 7 },
    { t: "label", at: [5, 126], text: "1", tone: "bear" },
    { t: "label", at: [6, 111], text: "2 Star", tone: "acc", pos: "below" },
    { t: "label", at: [7, 123.5], text: "3", tone: "bull" },
    { t: "level", y: 124, kind: "entry", from: 7 },
    { t: "level", y: 110.5, kind: "stop", from: 6 },
    { t: "level", y: 132, kind: "target", from: 7 },
  ],
};

const eveningStar = twin(
  morningStar,
  {},
  "Uptrend, then a long green candle, a small candle that opens higher, and a long red candle that closes below the middle of the green candle.",
);

const morningDojiStar: Diagram = {
  candles: [
    ...DOWN,
    [125, 126, 115, 116],
    [113, 114.5, 111.5, 113.05],
    [114, 123.5, 113.5, 123],
    [123, 127, 122, 126.5],
  ],
  alt: "Downtrend, then a long red candle, a doji that opens lower, and a long green candle that closes above the middle of the red candle.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 7 },
    { t: "label", at: [5, 126], text: "1", tone: "bear" },
    { t: "label", at: [6, 111.5], text: "2 Doji", tone: "acc", pos: "below" },
    { t: "label", at: [7, 123.5], text: "3", tone: "bull" },
    { t: "level", y: 124, kind: "entry", from: 7 },
    { t: "level", y: 111, kind: "stop", from: 6 },
    { t: "level", y: 132, kind: "target", from: 7 },
  ],
};

const eveningDojiStar = twin(
  morningDojiStar,
  {},
  "Uptrend, then a long green candle, a doji that opens higher, and a long red candle that closes below the middle of the green candle.",
);

/* ---------- Three White Soldiers / Black Crows ---------- */

const threeWhiteSoldiers: Diagram = {
  candles: [
    ...DOWN,
    [124, 130, 123.5, 129.5],
    [128.5, 135, 128, 134.5],
    [133.5, 140, 133, 139.5],
    [139.5, 142, 137.5, 141],
  ],
  alt: "After a decline, three long green candles in a row, each opening inside the previous body and closing near its high.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 7 },
    { t: "label", at: [5, 123.5], text: "1", tone: "bull", pos: "below" },
    { t: "label", at: [6, 128], text: "2", tone: "bull", pos: "below" },
    { t: "label", at: [7, 133], text: "3", tone: "bull", pos: "below" },
    { t: "level", y: 140, kind: "entry", from: 7 },
    { t: "level", y: 127.5, kind: "stop", from: 6 },
    { t: "level", y: 150, kind: "target", from: 7 },
  ],
};

const threeBlackCrows = twin(
  threeWhiteSoldiers,
  {},
  "After a rise, three long red candles in a row, each opening inside the previous body and closing near its low.",
);

/* ---------- Three Inside Up / Down ---------- */

const threeInsideUp: Diagram = {
  candles: [
    ...DOWN,
    [126, 127, 115, 116],
    [118, 122, 117.5, 121.5],
    [121.5, 128, 121, 127.5],
    [127.5, 131, 126.5, 130.5],
  ],
  alt: "Downtrend, then a long red candle, a small green candle inside it, and a green candle that closes above the red candle's high.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 7 },
    { t: "label", at: [5, 127], text: "1", tone: "bear" },
    { t: "label", at: [6, 117.5], text: "2", tone: "bull", pos: "below" },
    { t: "label", at: [7, 128], text: "3", tone: "bull" },
    { t: "level", y: 128.5, kind: "entry", from: 7 },
    { t: "level", y: 114.5, kind: "stop", from: 5 },
    { t: "level", y: 136, kind: "target", from: 7 },
  ],
};

const threeInsideDown = twin(
  threeInsideUp,
  {},
  "Uptrend, then a long green candle, a small red candle inside it, and a red candle that closes below the green candle's low.",
);

/* ---------- Rising / Falling Three Methods ---------- */

const risingThree: Diagram = {
  candles: [
    ...UP,
    [130, 140, 129.5, 139.5],
    [139, 140, 136.5, 137],
    [137, 138.5, 134.5, 135],
    [135, 136.5, 132.5, 133],
    [133.5, 144, 133, 143.5],
    [143.5, 147, 142.5, 146],
  ],
  alt: "In an uptrend, a long green candle, three small red candles that stay inside its range, then another long green candle that closes at a new high.",
  marks: [
    upLine,
    { t: "zone", x1: 5, x2: 8, y1: 129.5, y2: 140, tone: "acc" },
    { t: "label", at: [7, 134.5], text: "Pullback", tone: "muted", pos: "below" },
    { t: "label", at: [9, 144], text: "Breakout", tone: "bull" },
    { t: "level", y: 144.5, kind: "entry", from: 9 },
    { t: "level", y: 132, kind: "stop", from: 8 },
    { t: "level", y: 153, kind: "target", from: 9 },
  ],
};

const fallingThree = twin(
  risingThree,
  { Pullback: "Bounce", Breakout: "Breakdown" },
  "In a downtrend, a long red candle, three small green candles that stay inside its range, then another long red candle that closes at a new low.",
);

export const TRIPLES: Pattern[] = [
  {
    slug: "morning-star",
    name: "Morning Star",
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 3,
    summary:
      "A long red candle, a small 'star' that opens lower, then a long green candle: a three-step turn from selling to buying.",
    identify: [
      "Appears after a decline.",
      "Candle 1: a long red candle.",
      "Candle 2: a small body of either colour that opens below candle 1's close.",
      "Candle 3: a long green candle that closes well into candle 1's body, ideally above its midpoint.",
    ],
    psychology: [
      "Candle 1: sellers are firmly in control.",
      "Candle 2: the selling stalls and neither side wins.",
      "Candle 3: buyers take over and recover much of the loss.",
    ],
    confirmation: ["Candle 3 closes above candle 1's midpoint.", "Higher volume on candle 3.", "Forms at support."],
    trade: {
      entry: "Buy on candle 3's close or above its high.",
      stopLoss: "Below the low of the star (candle 2).",
      target: "The nearest resistance or previous swing high.",
    },
    invalidation: [
      "A close below the star's low.",
      "Mistake: accepting a small candle 3 that barely enters candle 1's body.",
    ],
    related: ["evening-star", "morning-doji-star", "bullish-engulfing", "piercing-line"],
    diagram: morningStar,
  },
  {
    slug: "evening-star",
    name: "Evening Star",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 3,
    summary:
      "A long green candle, a small 'star' that opens higher, then a long red candle: a three-step turn from buying to selling.",
    identify: [
      "Appears after a rise.",
      "Candle 1: a long green candle.",
      "Candle 2: a small body of either colour that opens above candle 1's close.",
      "Candle 3: a long red candle that closes well into candle 1's body, ideally below its midpoint.",
    ],
    psychology: [
      "Candle 1: buyers are firmly in control.",
      "Candle 2: the buying stalls and neither side wins.",
      "Candle 3: sellers take over and erase much of the gain.",
    ],
    confirmation: ["Candle 3 closes below candle 1's midpoint.", "Higher volume on candle 3.", "Forms at resistance."],
    trade: {
      entry: "Sell on candle 3's close or below its low.",
      stopLoss: "Above the high of the star (candle 2).",
      target: "The nearest support or previous swing low.",
    },
    invalidation: [
      "A close above the star's high.",
      "Mistake: accepting a small candle 3 that barely enters candle 1's body.",
    ],
    related: ["morning-star", "evening-doji-star", "bearish-engulfing", "dark-cloud-cover"],
    diagram: eveningStar,
  },
  {
    slug: "morning-doji-star",
    name: "Morning Doji Star",
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 3,
    summary: "A morning star whose middle candle is a doji: the pause in selling is even clearer.",
    identify: [
      "Appears after a decline.",
      "Candle 1: a long red candle.",
      "Candle 2: a doji (open and close about equal) that opens below candle 1's close.",
      "Candle 3: a long green candle that closes above candle 1's midpoint.",
    ],
    psychology: [
      "The doji shows complete indecision right after strong selling.",
      "Candle 3 shows buyers have taken over.",
    ],
    confirmation: ["Candle 3 closes above candle 1's midpoint.", "Forms at support."],
    trade: {
      entry: "Buy on candle 3's close or above its high.",
      stopLoss: "Below the doji's low.",
      target: "The nearest resistance or previous swing high.",
    },
    invalidation: ["A close below the doji's low.", "Mistake: trading the doji itself before candle 3 forms."],
    related: ["morning-star", "evening-doji-star", "doji"],
    diagram: morningDojiStar,
  },
  {
    slug: "evening-doji-star",
    name: "Evening Doji Star",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 3,
    summary: "An evening star whose middle candle is a doji: the pause in buying is even clearer.",
    identify: [
      "Appears after a rise.",
      "Candle 1: a long green candle.",
      "Candle 2: a doji (open and close about equal) that opens above candle 1's close.",
      "Candle 3: a long red candle that closes below candle 1's midpoint.",
    ],
    psychology: [
      "The doji shows complete indecision right after strong buying.",
      "Candle 3 shows sellers have taken over.",
    ],
    confirmation: ["Candle 3 closes below candle 1's midpoint.", "Forms at resistance."],
    trade: {
      entry: "Sell on candle 3's close or below its low.",
      stopLoss: "Above the doji's high.",
      target: "The nearest support or previous swing low.",
    },
    invalidation: ["A close above the doji's high.", "Mistake: trading the doji itself before candle 3 forms."],
    related: ["evening-star", "morning-doji-star", "doji"],
    diagram: eveningDojiStar,
  },
  {
    slug: "three-white-soldiers",
    name: "Three White Soldiers",
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 3,
    summary:
      "Three long green candles in a row, each opening inside the previous body and closing near its high: steady, strong buying.",
    identify: [
      "Appears after a decline or a flat base.",
      "Three long green candles in a row, each closing higher.",
      "Each opens inside the previous candle's body.",
      "Each closes near its high, with small upper wicks.",
    ],
    psychology: ["Buyers are in control for three sessions in a row.", "Every dip at the open is bought."],
    confirmation: [
      "Volume rising across the three candles.",
      "The third candle is about as large as the others. Shrinking bodies or long upper wicks show the advance is stalling.",
    ],
    trade: {
      entry: "Buy on the third candle's close, or on a small pullback after it.",
      stopLoss: "Below the low of the second candle.",
      target: "The next resistance. The move is often already stretched, so size the trade with care.",
    },
    invalidation: [
      "A close below the second candle's low.",
      "Mistake: buying three soldiers at the top of a long rally, where they can mark exhaustion.",
    ],
    related: ["three-black-crows", "bullish-marubozu", "three-inside-up"],
    diagram: threeWhiteSoldiers,
  },
  {
    slug: "three-black-crows",
    name: "Three Black Crows",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 3,
    summary:
      "Three long red candles in a row, each opening inside the previous body and closing near its low: steady, strong selling.",
    identify: [
      "Appears after a rise or a flat top.",
      "Three long red candles in a row, each closing lower.",
      "Each opens inside the previous candle's body.",
      "Each closes near its low, with small lower wicks.",
    ],
    psychology: ["Sellers are in control for three sessions in a row.", "Every bounce at the open is sold."],
    confirmation: [
      "Volume rising across the three candles.",
      "The third candle is about as large as the others. Shrinking bodies or long lower wicks show the decline is stalling.",
    ],
    trade: {
      entry: "Sell on the third candle's close, or on a small bounce after it.",
      stopLoss: "Above the high of the second candle.",
      target: "The next support. The move is often already stretched, so size the trade with care.",
    },
    invalidation: [
      "A close above the second candle's high.",
      "Mistake: shorting three crows at the bottom of a long fall, where they can mark exhaustion.",
    ],
    related: ["three-white-soldiers", "bearish-marubozu", "three-inside-down"],
    diagram: threeBlackCrows,
  },
  {
    slug: "three-inside-up",
    name: "Three Inside Up",
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 3,
    summary:
      "A bullish harami followed by a green candle that closes above the first candle: the confirmed version of the harami.",
    identify: [
      "Appears after a decline.",
      "Candle 1: a long red candle.",
      "Candle 2: a small green candle inside candle 1's body (a bullish harami).",
      "Candle 3: a green candle that closes above candle 1's high.",
    ],
    psychology: [
      "Candle 2 shows the selling has stalled.",
      "Candle 3 shows buyers have taken over and cleared the whole of candle 1.",
    ],
    confirmation: ["Candle 3 closes above candle 1's high.", "Forms at support."],
    trade: {
      entry: "Buy above candle 3's high.",
      stopLoss: "Below candle 1's low.",
      target: "The nearest resistance or previous swing high.",
    },
    invalidation: [
      "A close back below candle 2's low.",
      "Mistake: entering at candle 2, before the pattern is confirmed.",
    ],
    related: ["bullish-harami", "three-inside-down", "morning-star"],
    diagram: threeInsideUp,
  },
  {
    slug: "three-inside-down",
    name: "Three Inside Down",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 3,
    summary:
      "A bearish harami followed by a red candle that closes below the first candle: the confirmed version of the harami.",
    identify: [
      "Appears after a rise.",
      "Candle 1: a long green candle.",
      "Candle 2: a small red candle inside candle 1's body (a bearish harami).",
      "Candle 3: a red candle that closes below candle 1's low.",
    ],
    psychology: [
      "Candle 2 shows the buying has stalled.",
      "Candle 3 shows sellers have taken over and erased the whole of candle 1.",
    ],
    confirmation: ["Candle 3 closes below candle 1's low.", "Forms at resistance."],
    trade: {
      entry: "Sell below candle 3's low.",
      stopLoss: "Above candle 1's high.",
      target: "The nearest support or previous swing low.",
    },
    invalidation: [
      "A close back above candle 2's high.",
      "Mistake: entering at candle 2, before the pattern is confirmed.",
    ],
    related: ["bearish-harami", "three-inside-up", "evening-star"],
    diagram: threeInsideDown,
  },
  {
    slug: "rising-three-methods",
    name: "Rising Three Methods",
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "continuation",
    candles: 5,
    summary:
      "A long green candle, three small candles that stay inside its range, then another long green candle: an uptrend pausing and resuming.",
    identify: [
      "Appears in an uptrend.",
      "Candle 1: a long green candle.",
      "Candles 2–4: small candles, usually red, that stay inside candle 1's high–low range.",
      "Candle 5: a long green candle that closes above candle 1's close.",
    ],
    psychology: [
      "The small candles are a pause for profit-taking.",
      "Sellers cannot push price below candle 1's low.",
      "Buyers return with force on candle 5.",
    ],
    confirmation: [
      "Candle 5 closes above candle 1's high.",
      "Lower volume during the small candles, higher on candle 5.",
    ],
    trade: {
      entry: "Buy on candle 5's close or above its high.",
      stopLoss: "Below the lowest of the small candles.",
      target: "The next resistance.",
    },
    invalidation: [
      "The small candles break below candle 1's low.",
      "The count can vary from two to five small candles. What matters is that they stay inside candle 1's range.",
    ],
    related: ["falling-three-methods", "bull-flag", "bullish-marubozu"],
    diagram: risingThree,
  },
  {
    slug: "falling-three-methods",
    name: "Falling Three Methods",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "continuation",
    candles: 5,
    summary:
      "A long red candle, three small candles that stay inside its range, then another long red candle: a downtrend pausing and resuming.",
    identify: [
      "Appears in a downtrend.",
      "Candle 1: a long red candle.",
      "Candles 2–4: small candles, usually green, that stay inside candle 1's high–low range.",
      "Candle 5: a long red candle that closes below candle 1's close.",
    ],
    psychology: [
      "The small candles are a pause as short sellers take profit.",
      "Buyers cannot push price above candle 1's high.",
      "Sellers return with force on candle 5.",
    ],
    confirmation: [
      "Candle 5 closes below candle 1's low.",
      "Lower volume during the small candles, higher on candle 5.",
    ],
    trade: {
      entry: "Sell on candle 5's close or below its low.",
      stopLoss: "Above the highest of the small candles.",
      target: "The next support.",
    },
    invalidation: [
      "The small candles break above candle 1's high.",
      "The count can vary from two to five small candles. What matters is that they stay inside candle 1's range.",
    ],
    related: ["rising-three-methods", "bear-flag", "bearish-marubozu"],
    diagram: fallingThree,
  },
];
