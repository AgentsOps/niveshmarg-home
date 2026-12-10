import { DOWN, UP, downLine, twin, upLine } from "@/content/learn/candles/context";
import type { Diagram, Pattern } from "@/content/learn/types";

/* ---------- Hammer / Shooting Star ---------- */

const hammer: Diagram = {
  candles: [...DOWN, [124, 125, 114, 124.8], [125, 130, 124.5, 129.5], [129.5, 134, 128.5, 133]],
  alt: "Downtrend ending with a candle that has a small body at the top and a long lower wick, followed by higher green candles.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 5 },
    { t: "label", at: [5, 114], text: "Hammer", tone: "bull", pos: "below" },
    { t: "level", y: 125.5, kind: "entry", from: 5 },
    { t: "level", y: 113.5, kind: "stop", from: 5 },
    { t: "level", y: 138, kind: "target", from: 5 },
  ],
};

const shootingStar = twin(
  hammer,
  { Hammer: "Shooting star" },
  "Uptrend ending with a candle that has a small body at the bottom and a long upper wick, followed by lower red candles.",
);

/* ---------- Inverted Hammer / Hanging Man ---------- */

const invertedHammer: Diagram = {
  candles: [...DOWN, [124.5, 134, 123.5, 125.2], [125.5, 131, 125, 130.5], [130.5, 135, 129.5, 134.5]],
  alt: "Downtrend ending with a candle that has a small body at the bottom and a long upper wick, then a green candle that closes above its body.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 5 },
    { t: "label", at: [5, 123.5], text: "Inverted hammer", tone: "bull", pos: "below" },
    { t: "label", at: [6, 131], text: "Confirms", tone: "muted" },
    { t: "level", y: 131.5, kind: "entry", from: 6 },
    { t: "level", y: 123, kind: "stop", from: 5 },
    { t: "level", y: 140, kind: "target", from: 6 },
  ],
};

const hangingMan = twin(
  invertedHammer,
  { "Inverted hammer": "Hanging man" },
  "Uptrend ending with a candle that has a small body at the top and a long lower wick, then a red candle that closes below its body.",
);

/* ---------- Dragonfly / Gravestone Doji ---------- */

const dragonflyDoji: Diagram = {
  candles: [...DOWN, [124, 124.3, 114, 124], [124.5, 130, 124, 129.5], [129.5, 134, 128.5, 133.5]],
  alt: "Downtrend ending with a candle that opens and closes at its high with a long lower wick, followed by higher green candles.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 5 },
    { t: "label", at: [5, 114], text: "Dragonfly doji", tone: "bull", pos: "below" },
    { t: "level", y: 125, kind: "entry", from: 5 },
    { t: "level", y: 113.5, kind: "stop", from: 5 },
    { t: "level", y: 134, kind: "target", from: 5 },
  ],
};

const gravestoneDoji = twin(
  dragonflyDoji,
  { "Dragonfly doji": "Gravestone doji" },
  "Uptrend ending with a candle that opens and closes at its low with a long upper wick, followed by lower red candles.",
);

/* ---------- Marubozu ---------- */

const bullishMarubozu: Diagram = {
  candles: [...DOWN, [124, 138, 124, 138], [138, 141, 136, 140], [140, 144, 139, 143]],
  alt: "After a decline, a long green candle with no wicks opens at its low and closes at its high, and price keeps rising.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 5 },
    { t: "label", at: [5, 124], text: "No wicks", tone: "bull", pos: "below" },
    { t: "line", from: [4.6, 131], to: [5.4, 131], tone: "muted", dash: true },
    { t: "level", y: 138.5, kind: "entry", from: 5 },
    { t: "level", y: 130.5, kind: "stop", from: 5 },
    { t: "level", y: 146, kind: "target", from: 5 },
  ],
};

const bearishMarubozu = twin(
  bullishMarubozu,
  {},
  "After a rise, a long red candle with no wicks opens at its high and closes at its low, and price keeps falling.",
);

/* ---------- Doji / Spinning Top ---------- */

const doji: Diagram = {
  candles: [...UP, [130, 134, 126, 130.1], [129.5, 130, 124.5, 125], [125, 126, 121, 122]],
  alt: "After a rise, a candle whose open and close are at the same price, with wicks on both sides; the next candle closes below the doji's low.",
  marks: [
    upLine,
    { t: "focus", from: 5, to: 5 },
    { t: "label", at: [5, 134], text: "Doji", tone: "acc" },
    { t: "line", from: [4.6, 126], to: [7.4, 126], tone: "muted", dash: true },
    { t: "label", at: [6.5, 121], text: "Break of doji low", tone: "bear", pos: "below" },
  ],
};

const spinningTop: Diagram = {
  candles: [...UP, [130, 134, 126.5, 131], [131, 132.5, 128, 129], [129, 133, 128.5, 132.5]],
  alt: "After a rise, a candle with a small body in the middle of its range and wicks of similar length above and below, followed by sideways candles.",
  marks: [
    upLine,
    { t: "focus", from: 5, to: 5 },
    { t: "label", at: [5, 134], text: "Spinning top", tone: "acc" },
    { t: "label", at: [5, 126.5], text: "Small body", tone: "muted", pos: "below" },
  ],
};

export const SINGLES: Pattern[] = [
  {
    slug: "hammer",
    name: "Hammer",
    aka: ["Paper umbrella"],
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 1,
    summary:
      "A small body at the top of a long lower wick, after a fall: sellers pushed price down but buyers drove it back up.",
    identify: [
      "Appears after a decline.",
      "Small body at the top of the candle's range. Its colour matters less than its shape.",
      "Lower wick at least twice as long as the body.",
      "Little or no upper wick.",
    ],
    psychology: [
      "Sellers push price well below the open during the session.",
      "Buyers step in and close price near the high.",
      "The rejection of lower prices hints that selling is running out.",
    ],
    confirmation: [
      "The next candle closes above the hammer's high.",
      "Forms at support, a previous low or a demand zone.",
      "Higher than usual volume on the hammer.",
    ],
    trade: {
      entry: "Buy above the hammer's high once the next candle confirms.",
      stopLoss: "Below the low of the hammer's lower wick.",
      target: "The nearest resistance or previous swing high.",
    },
    invalidation: [
      "A close below the hammer's low.",
      "Mistake: trading a hammer in the middle of a range, away from any support.",
      "Mistake: confusing it with a hanging man, which has the same shape but appears after a rise.",
    ],
    related: ["shooting-star", "inverted-hammer", "hanging-man", "dragonfly-doji"],
    diagram: hammer,
  },
  {
    slug: "shooting-star",
    name: "Shooting Star",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 1,
    summary:
      "A small body at the bottom of a long upper wick, after a rise: buyers pushed price up but sellers drove it back down.",
    identify: [
      "Appears after a rise.",
      "Small body at the bottom of the candle's range.",
      "Upper wick at least twice as long as the body.",
      "Little or no lower wick.",
    ],
    psychology: [
      "Buyers push price well above the open during the session.",
      "Sellers step in and close price near the low.",
      "The rejection of higher prices hints that buying is running out.",
    ],
    confirmation: [
      "The next candle closes below the shooting star's low.",
      "Forms at resistance, a previous high or a supply zone.",
      "Higher than usual volume on the shooting star.",
    ],
    trade: {
      entry: "Sell below the shooting star's low once the next candle confirms.",
      stopLoss: "Above the high of the upper wick.",
      target: "The nearest support or previous swing low.",
    },
    invalidation: [
      "A close above the shooting star's high.",
      "Mistake: trading it in the middle of a range, away from any resistance.",
      "Mistake: confusing it with an inverted hammer, which has the same shape but appears after a fall.",
    ],
    related: ["hammer", "hanging-man", "gravestone-doji", "bearish-engulfing"],
    diagram: shootingStar,
  },
  {
    slug: "inverted-hammer",
    name: "Inverted Hammer",
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 1,
    summary:
      "A small body at the bottom of a long upper wick, after a fall: buyers are starting to test higher prices.",
    identify: [
      "Appears after a decline.",
      "Small body at the bottom of the candle's range.",
      "Upper wick at least twice as long as the body.",
      "Little or no lower wick.",
    ],
    psychology: [
      "Buyers push price up for the first time in a while.",
      "Sellers push it back down, but price does not make a new low.",
      "It is an early sign of buying interest, weaker than a hammer.",
    ],
    confirmation: [
      "The next candle opens and closes above the inverted hammer's body. It needs this more than most patterns.",
      "Forms at support or a previous low.",
    ],
    trade: {
      entry: "Buy above the high of the confirming candle.",
      stopLoss: "Below the inverted hammer's low.",
      target: "The nearest resistance or previous swing high.",
    },
    invalidation: [
      "A close below the inverted hammer's low.",
      "Mistake: buying the inverted hammer itself without waiting for confirmation.",
    ],
    related: ["hammer", "hanging-man", "shooting-star", "bullish-engulfing"],
    diagram: invertedHammer,
  },
  {
    slug: "hanging-man",
    name: "Hanging Man",
    aka: ["Paper umbrella"],
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 1,
    summary:
      "A small body at the top of a long lower wick, after a rise: sellers briefly took control, a warning that the uptrend is tiring.",
    identify: [
      "Appears after a rise.",
      "Small body near the top of the candle's range.",
      "Lower wick at least twice as long as the body.",
      "It has the same shape as a hammer. Only where it appears is different.",
    ],
    psychology: [
      "During the session, sellers push price well down: the first sign of real selling.",
      "Buyers recover the close, but the dip shows the uptrend's buyers are vulnerable.",
    ],
    confirmation: [
      "The next candle closes below the hanging man's body. Without this, it is only a warning.",
      "Forms at resistance or a previous high.",
    ],
    trade: {
      entry: "Sell below the low of the confirming candle.",
      stopLoss: "Above the hanging man's high.",
      target: "The nearest support or previous swing low.",
    },
    invalidation: [
      "A close above the hanging man's high.",
      "Mistake: shorting every hanging man in a strong uptrend without confirmation.",
    ],
    related: ["hammer", "inverted-hammer", "shooting-star", "bearish-engulfing"],
    diagram: hangingMan,
  },
  {
    slug: "dragonfly-doji",
    name: "Dragonfly Doji",
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 1,
    summary:
      "Open, high and close at about the same price with a long lower wick, after a fall: sellers lost a whole session's push.",
    identify: [
      "Appears after a decline.",
      "Open and close at or very near the high of the candle.",
      "A long lower wick.",
      "No upper wick, or a tiny one.",
    ],
    psychology: [
      "Sellers drive price down hard during the session.",
      "Buyers bring it all the way back to the open.",
      "This is a strong rejection of lower prices.",
    ],
    confirmation: ["The next candle closes above the doji's high.", "Forms at support or a previous low."],
    trade: {
      entry: "Buy above the doji's high once the next candle confirms.",
      stopLoss: "Below the low of the lower wick.",
      target: "The nearest resistance or previous swing high.",
    },
    invalidation: [
      "A close below the doji's low.",
      "Mistake: reading a dragonfly after a rise as bullish. There it can be a warning instead.",
    ],
    related: ["hammer", "gravestone-doji", "doji"],
    diagram: dragonflyDoji,
  },
  {
    slug: "gravestone-doji",
    name: "Gravestone Doji",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 1,
    summary:
      "Open, low and close at about the same price with a long upper wick, after a rise: buyers lost a whole session's push.",
    identify: [
      "Appears after a rise.",
      "Open and close at or very near the low of the candle.",
      "A long upper wick.",
      "No lower wick, or a tiny one.",
    ],
    psychology: [
      "Buyers drive price up hard during the session.",
      "Sellers bring it all the way back to the open.",
      "This is a strong rejection of higher prices.",
    ],
    confirmation: ["The next candle closes below the doji's low.", "Forms at resistance or a previous high."],
    trade: {
      entry: "Sell below the doji's low once the next candle confirms.",
      stopLoss: "Above the high of the upper wick.",
      target: "The nearest support or previous swing low.",
    },
    invalidation: [
      "A close above the doji's high.",
      "Mistake: reading a gravestone after a fall as bearish. There it carries little meaning.",
    ],
    related: ["shooting-star", "dragonfly-doji", "doji"],
    diagram: gravestoneDoji,
  },
  {
    slug: "bullish-marubozu",
    name: "Bullish Marubozu",
    aka: ["White marubozu"],
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "continuation",
    candles: 1,
    summary: "A long green candle with no wicks: buyers controlled the session from the first trade to the last.",
    identify: [
      "A long green body, clearly larger than recent candles.",
      "Opens at the low and closes at the high, with no wicks or only tiny ones.",
      "Most meaningful when it breaks out of a range or bounces off support.",
    ],
    psychology: [
      "Buyers are in control from the open to the close.",
      "Sellers never manage to push back during the session.",
      "Strong buying like this often carries into the next session.",
    ],
    confirmation: [
      "It breaks above resistance or a range.",
      "Volume is higher than usual.",
      "The next candles hold above the marubozu's midpoint.",
    ],
    trade: {
      entry: "Buy above its high, or on a pullback towards its midpoint.",
      stopLoss: "Below the middle of the marubozu, or below its low for a wider stop.",
      target: "The next resistance. Many traders trail the stop as the move extends.",
    },
    invalidation: [
      "A close below the marubozu's midpoint.",
      "Mistake: chasing a marubozu far above support, where the stop is a long way off.",
    ],
    related: ["bearish-marubozu", "three-white-soldiers", "bullish-kicker"],
    diagram: bullishMarubozu,
  },
  {
    slug: "bearish-marubozu",
    name: "Bearish Marubozu",
    aka: ["Black marubozu"],
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "continuation",
    candles: 1,
    summary: "A long red candle with no wicks: sellers controlled the session from the first trade to the last.",
    identify: [
      "A long red body, clearly larger than recent candles.",
      "Opens at the high and closes at the low, with no wicks or only tiny ones.",
      "Most meaningful when it breaks down from a range or turns at resistance.",
    ],
    psychology: [
      "Sellers are in control from the open to the close.",
      "Buyers never manage to push back during the session.",
      "Strong selling like this often carries into the next session.",
    ],
    confirmation: [
      "It breaks below support or a range.",
      "Volume is higher than usual.",
      "The next candles stay below the marubozu's midpoint.",
    ],
    trade: {
      entry: "Sell below its low, or on a bounce towards its midpoint.",
      stopLoss: "Above the middle of the marubozu, or above its high for a wider stop.",
      target: "The next support. Many traders trail the stop as the move extends.",
    },
    invalidation: [
      "A close above the marubozu's midpoint.",
      "Mistake: shorting a marubozu far below resistance, where the stop is a long way off.",
    ],
    related: ["bullish-marubozu", "three-black-crows", "bearish-kicker"],
    diagram: bearishMarubozu,
  },
  {
    slug: "doji",
    name: "Doji",
    aka: ["Standard doji"],
    category: "candlestick-patterns",
    bias: "neutral",
    kind: "indecision",
    candles: 1,
    summary: "Open and close at almost the same price: buyers and sellers ended the session in a draw.",
    identify: [
      "A very small body or none at all: open and close are about equal.",
      "The wicks can be any length.",
      "Most meaningful after a strong rise or fall, or at support or resistance.",
    ],
    psychology: [
      "Neither side won the session.",
      "After a long move, the side in control failed to extend it, so momentum is fading.",
      "It signals a pause. It does not say which way price goes next.",
    ],
    confirmation: [
      "The next candle. After a rise, a close below the doji's low; after a fall, a close above its high.",
      "Location at key support or resistance.",
    ],
    trade: {
      entry: "Wait for the next candle and trade in the direction it breaks the doji's range.",
      stopLoss: "Beyond the opposite end of the doji.",
      target: "The nearest support or resistance in the direction of the break.",
    },
    invalidation: [
      "Dojis are common in quiet or sideways markets and mean little there.",
      "Mistake: treating a doji on its own as a reversal signal.",
    ],
    related: ["dragonfly-doji", "gravestone-doji", "spinning-top", "morning-doji-star"],
    diagram: doji,
  },
  {
    slug: "spinning-top",
    name: "Spinning Top",
    aka: ["Bullish spinning top", "Bearish spinning top"],
    category: "candlestick-patterns",
    bias: "neutral",
    kind: "indecision",
    candles: 1,
    summary: "A small body with wicks on both sides: the market moved both ways and settled near where it began.",
    identify: [
      "A small body in the middle of the candle's range.",
      "Upper and lower wicks of similar length, both longer than the body.",
      "The colour of the body does not matter.",
    ],
    psychology: [
      "Both buyers and sellers were active, but neither won.",
      "After a trend, it shows the trend's force is fading.",
      "Inside a range, it is just noise.",
    ],
    confirmation: [
      "The direction of the next candle's close.",
      "Location after a clear trend and at support or resistance.",
    ],
    trade: {
      entry: "Wait for the next candle and trade in the direction it breaks the spinning top's range.",
      stopLoss: "Beyond the opposite end of the spinning top.",
      target: "The nearest support or resistance in the direction of the break.",
    },
    invalidation: [
      "Spinning tops are very common. On their own, they are not a signal.",
      "Mistake: reversing a position on a spinning top without confirmation.",
    ],
    related: ["doji", "bullish-harami", "bearish-harami"],
    diagram: spinningTop,
  },
];
