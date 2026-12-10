import { DOWN, UP, downLine, twins, upLine } from "@/content/learn/candles/context";
import type { Diagram, Pattern } from "@/content/learn/types";

const longLeggedDoji: Diagram = {
  candles: [...UP, [130, 137, 123, 130.2], [130.2, 131, 125, 126]],
  alt: "After a rise, a candle with almost no body and very long upper and lower wicks, then a lower candle.",
  marks: [
    upLine,
    { t: "focus", from: 5, to: 5 },
    { t: "label", at: [5, 137], text: "Long legs, no body", tone: "acc" },
  ],
};

const fourPriceDoji: Diagram = {
  candles: [...UP, [131, 131, 131, 131], [131, 132, 127, 127.5]],
  alt: "After a rise, a candle that is just a flat dash: the open, high, low and close are all the same price.",
  marks: [
    upLine,
    { t: "focus", from: 5, to: 5 },
    { t: "label", at: [5, 131], text: "Open = high = low = close", tone: "acc" },
  ],
};

const highWave: Diagram = {
  candles: [...UP, [130, 138, 122, 131.5], [131.5, 132, 126, 127]],
  alt: "After a rise, a candle with a small body and very long wicks on both sides, then a lower candle.",
  marks: [upLine, { t: "focus", from: 5, to: 5 }, { t: "label", at: [5, 138], text: "High wave", tone: "acc" }],
};

const beltHold = twins(
  {
    candles: [...DOWN, [121, 129.5, 121, 129], [129, 133, 128, 132.5]],
    alt: "Downtrend, then a long green candle that opens at its low, below the previous close, and closes near its high.",
    marks: [
      downLine,
      { t: "focus", from: 5, to: 5 },
      { t: "label", at: [5, 121], text: "Opens at the low", tone: "bull", pos: "below" },
      { t: "level", y: 129.5, kind: "entry", from: 5 },
      { t: "level", y: 120.5, kind: "stop", from: 5 },
      { t: "level", y: 137, kind: "target", from: 5 },
    ],
  },
  { "Opens at the low": "Opens at the high" },
  "Uptrend, then a long red candle that opens at its high, above the previous close, and closes near its low.",
);

const closingMarubozu = twins(
  {
    candles: [...UP, [130, 138, 127.5, 138], [138, 141, 136.5, 140.5]],
    alt: "Uptrend, then a long green candle with a lower wick but no upper wick: it closes exactly at its high.",
    marks: [
      upLine,
      { t: "focus", from: 5, to: 5 },
      { t: "label", at: [5, 138], text: "Closes at the high", tone: "bull" },
      { t: "level", y: 138.5, kind: "entry", from: 5 },
      { t: "level", y: 127, kind: "stop", from: 5 },
      { t: "level", y: 146, kind: "target", from: 5 },
    ],
  },
  { "Closes at the high": "Closes at the low" },
  "Downtrend, then a long red candle with an upper wick but no lower wick: it closes exactly at its low.",
);

const longCandle = twins(
  {
    candles: [
      [120, 122, 118.5, 121],
      [121, 122.5, 119.5, 120],
      [120, 122, 119, 121.5],
      [121.5, 123, 120, 120.5],
      [120.5, 122.5, 119.5, 122],
      [122, 133.5, 121.5, 133],
      [133, 135, 131.5, 134.5],
    ],
    alt: "A quiet sideways stretch of small candles, then one green candle several times their size that closes near its high.",
    marks: [
      { t: "focus", from: 5, to: 5 },
      { t: "label", at: [5, 133.5], text: "Long body", tone: "bull" },
      { t: "level", y: 133, kind: "entry", from: 5 },
      { t: "level", y: 121, kind: "stop", from: 5 },
      { t: "level", y: 145, kind: "target", from: 5 },
    ],
  },
  {},
  "A quiet sideways stretch of small candles, then one red candle several times their size that closes near its low.",
);

const shortCandle: Diagram = {
  candles: [...UP, [130, 131.5, 129.5, 131], [131, 132, 130, 130.5], [130.5, 131.5, 129.8, 131.2]],
  alt: "After a run of long green candles, a few candles with very short bodies and short wicks.",
  marks: [upLine, { t: "focus", from: 5, to: 7 }, { t: "label", at: [6, 132], text: "Short bodies", tone: "acc" }],
};

const takuri: Diagram = {
  candles: [...DOWN, [122, 123.2, 110, 123], [123, 128, 122.5, 127.5]],
  alt: "Downtrend, then a candle with a tiny body at the very top and a lower wick at least three times as long as the body, then a higher candle.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 5 },
    { t: "label", at: [5, 110], text: "Very long lower wick", tone: "bull", pos: "below" },
    { t: "level", y: 123.5, kind: "entry", from: 5 },
    { t: "level", y: 109.5, kind: "stop", from: 5 },
    { t: "level", y: 133, kind: "target", from: 5 },
  ],
};

const pinBar = twins(
  {
    candles: [...DOWN, [124, 125.5, 113, 124.8], [124.8, 130, 124, 129.5]],
    alt: "Downtrend, then a candle whose long lower wick (the nose) pokes well below the candles before it, with a small body at the top.",
    marks: [
      downLine,
      { t: "focus", from: 5, to: 5 },
      { t: "label", at: [5, 113], text: "Nose pokes below", tone: "bull", pos: "below" },
      { t: "level", y: 126, kind: "entry", from: 5 },
      { t: "level", y: 112.5, kind: "stop", from: 5 },
      { t: "level", y: 135, kind: "target", from: 5 },
    ],
  },
  { "Nose pokes below": "Nose pokes above" },
  "Uptrend, then a candle whose long upper wick (the nose) pokes well above the candles before it, with a small body at the bottom.",
);

export const MORE_SINGLES: Pattern[] = [
  {
    slug: "long-legged-doji",
    name: "Long-Legged Doji",
    aka: ["Rickshaw man"],
    category: "candlestick-patterns",
    bias: "neutral",
    kind: "indecision",
    candles: 1,
    summary: "A doji with very long upper and lower wicks: price swung hard both ways and closed where it opened.",
    identify: [
      "Open and close at or very near the same price.",
      "Long upper and lower wicks, much longer than recent candles' ranges.",
      "Rickshaw man: a long-legged doji whose body sits right in the middle of the range.",
    ],
    psychology: [
      "Buyers and sellers each pushed price far, and neither could hold it.",
      "After a long trend, that much indecision is a warning the trend is tiring.",
    ],
    confirmation: [
      "The next candle closes beyond the doji's high or low.",
      "It appears at support, resistance or after an extended move.",
    ],
    trade: {
      entry: "Wait for the next candle and trade in the direction it breaks the doji's range.",
      stopLoss: "Beyond the opposite end of the doji.",
      target: "The nearest support or resistance in the direction of the break.",
    },
    invalidation: ["In a sideways market it means little.", "Mistake: treating it as a reversal signal by itself."],
    related: ["doji", "high-wave-candle", "spinning-top"],
    diagram: longLeggedDoji,
  },
  {
    slug: "four-price-doji",
    name: "Four Price Doji",
    category: "candlestick-patterns",
    bias: "neutral",
    kind: "indecision",
    candles: 1,
    summary: "A candle that is just a horizontal dash: open, high, low and close are all the same price.",
    identify: [
      "The open, high, low and close are identical.",
      "No body and no wicks, only a flat line.",
      "Most often seen in very illiquid stocks, or when a stock is locked at its circuit limit.",
    ],
    psychology: [
      "Either almost nobody traded, or price was frozen at a limit all session.",
      "It shows a lack of activity more than a balance of buyers and sellers.",
    ],
    confirmation: [
      "Check volume. Near-zero volume means the candle carries little information.",
      "At a circuit limit, the next session's open shows where demand really is.",
    ],
    trade: {
      entry: "Usually none. Wait for normal trading to resume.",
      stopLoss: "Not applicable until a real setup appears.",
      target: "Not applicable.",
    },
    invalidation: [
      "Not a reversal or continuation signal on its own.",
      "Mistake: trading illiquid stocks that print these often. Spreads and slippage can be large.",
    ],
    related: ["doji", "long-legged-doji", "short-candle"],
    diagram: fourPriceDoji,
  },
  {
    slug: "high-wave-candle",
    name: "High Wave Candle",
    aka: ["High-wave"],
    category: "candlestick-patterns",
    bias: "neutral",
    kind: "indecision",
    candles: 1,
    summary: "A small body with very long wicks on both sides: a market swinging wildly without direction.",
    identify: [
      "A small real body, green or red.",
      "Very long upper and lower wicks, much longer than the body.",
      "Like a long-legged doji, but with a visible body.",
    ],
    psychology: [
      "Large swings in both directions show the market has lost its sense of direction.",
      "After a trend, it suggests the trend's driving side is losing control.",
    ],
    confirmation: [
      "A close beyond its high or low on the next candle.",
      "A cluster of high wave candles at a top or bottom is a stronger warning.",
    ],
    trade: {
      entry: "Trade in the direction the next candle breaks the high wave's range.",
      stopLoss: "Beyond the opposite end of the high wave candle.",
      target: "The nearest support or resistance.",
    },
    invalidation: [
      "Common in news-driven, volatile sessions, where it means less.",
      "Mistake: placing a tight stop inside its range. The range is wide by definition.",
    ],
    related: ["long-legged-doji", "spinning-top", "doji"],
    diagram: highWave,
  },
  {
    slug: "belt-hold",
    name: "Belt Hold",
    aka: [
      "Bullish belt hold",
      "Bearish belt hold",
      "Opening marubozu",
      "Bullish opening marubozu",
      "Bearish opening marubozu",
    ],
    category: "candlestick-patterns",
    bias: "both",
    kind: "reversal",
    candles: 1,
    summary: "A long candle that opens at its extreme and never looks back: an opening marubozu against the trend.",
    identify: [
      "Bullish belt hold: in a downtrend, a long green candle that opens at its low (no lower wick).",
      "It often opens with a gap below the previous close.",
      "Bearish belt hold: in an uptrend, a long red candle that opens at its high (no upper wick).",
      "Also called an opening marubozu: no wick on the opening side.",
    ],
    psychology: [
      "The open is the session's worst price for the trend's side, and the other side takes over from the first trade.",
      "The longer the candle, the more forceful the turn.",
    ],
    confirmation: [
      "The next candle continues in the belt hold's direction.",
      "It forms at support (bullish) or resistance (bearish).",
    ],
    trade: {
      entry: "Above the bullish belt hold's high (below the bearish one's low) on the next candle.",
      stopLoss: "Beyond the belt hold's opening price.",
      target: "The nearest swing high or low.",
    },
    invalidation: [
      "Price closes back beyond the opening price.",
      "Mistake: trading short belt holds. The body should be long compared with recent candles.",
    ],
    related: ["bullish-marubozu", "bearish-marubozu", "closing-marubozu"],
    ...beltHold,
  },
  {
    slug: "closing-marubozu",
    name: "Closing Marubozu",
    aka: ["Bullish closing marubozu", "Bearish closing marubozu"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "continuation",
    candles: 1,
    summary:
      "A long candle with no wick on the closing side: it closes exactly at its high (bullish) or low (bearish).",
    identify: [
      "Bullish: a long green candle that closes at its high, with no upper wick. A lower wick is allowed.",
      "Bearish: a long red candle that closes at its low, with no lower wick.",
      "The body is long compared with recent candles.",
    ],
    psychology: [
      "One side was still in full control at the very end of the session.",
      "Strength right into the close often carries over into the next session.",
    ],
    confirmation: [
      "The next candle opens and holds beyond the close.",
      "It breaks a level or follows a pullback in a trend.",
    ],
    trade: {
      entry: "On the next candle, above the bullish candle's high (below the bearish one's low).",
      stopLoss: "Beyond the marubozu's midpoint or its opposite end.",
      target: "The next resistance (bullish) or support (bearish).",
    },
    invalidation: [
      "The next candle reverses most of the marubozu's body.",
      "Mistake: buying a closing marubozu far above support after a long run. It can mark exhaustion.",
    ],
    related: ["bullish-marubozu", "bearish-marubozu", "belt-hold"],
    ...closingMarubozu,
  },
  {
    slug: "long-candle",
    name: "Long Candle",
    aka: ["Long white candle", "Long black candle", "Long green candle", "Long red candle", "Long day"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "continuation",
    candles: 1,
    summary:
      "A candle with a body much longer than recent ones: a strong one-sided session. Green is bullish, red bearish.",
    identify: [
      "The body is several times the size of the average recent body.",
      "Wicks are short compared with the body.",
      "Long green (white): close far above the open. Long red (black): close far below it.",
    ],
    psychology: [
      "One side dominated the session from open to close.",
      "Out of a quiet range, a long candle often starts a new move.",
    ],
    confirmation: ["It breaks out of a range or through a key level.", "Volume is well above average."],
    trade: {
      entry: "On the close, or on a small pullback into the upper half of the candle (bullish case).",
      stopLoss: "Below the candle's low, or its midpoint for a tighter stop.",
      target: "The candle's length projected from its close, or the next level.",
    },
    invalidation: [
      "The next candles retrace the whole body.",
      "Mistake: chasing a long candle after a long trend, where it can be a climax.",
    ],
    related: ["bullish-marubozu", "bearish-marubozu", "short-candle"],
    ...longCandle,
  },
  {
    slug: "short-candle",
    name: "Short Candle",
    aka: ["Short white candle", "Short black candle", "Short day"],
    category: "candlestick-patterns",
    bias: "neutral",
    kind: "indecision",
    candles: 1,
    summary: "A candle with a small body and short range: a quiet session with little conviction either way.",
    identify: [
      "The body is much smaller than recent bodies.",
      "The total range (high to low) is also small.",
      "Green or red, the colour matters little.",
    ],
    psychology: [
      "Neither side is pushing. After long candles, it shows momentum pausing.",
      "A run of short candles is a squeeze that often comes before a bigger move.",
    ],
    confirmation: [
      "Look for the candle that breaks out of the short candles' range.",
      "Falling volume during the short candles, rising on the breakout.",
    ],
    trade: {
      entry: "On a close beyond the range of the short candles.",
      stopLoss: "On the other side of that range.",
      target: "The size of the move before the pause, projected from the breakout.",
    },
    invalidation: ["Not a signal by itself.", "Mistake: reading direction into the colour of one short candle."],
    related: ["spinning-top", "long-candle", "inside-bar"],
    diagram: shortCandle,
  },
  {
    slug: "takuri-line",
    name: "Takuri Line",
    aka: ["Takuri"],
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 1,
    summary: "An extreme hammer: a tiny body at the top and a lower wick at least three times the body, after a fall.",
    identify: [
      "Appears after a decline.",
      "A small body at or near the top of the range, with little or no upper wick.",
      "A lower wick at least three times the body's length; often much more.",
      "Close to a dragonfly doji, but with a small body.",
    ],
    psychology: [
      "Sellers pushed price far lower during the session.",
      "Buyers drove it all the way back to the top: a strong rejection of lower prices.",
    ],
    confirmation: ["The next candle closes above the takuri's high.", "It forms at support."],
    trade: {
      entry: "Above the takuri's high on the next candle.",
      stopLoss: "Below the bottom of the lower wick.",
      target: "The nearest resistance or previous swing high.",
    },
    invalidation: [
      "A close below the wick's low.",
      "Mistake: trading it mid-range or in a strong downtrend without any support nearby.",
    ],
    related: ["hammer", "dragonfly-doji", "pin-bar"],
    diagram: takuri,
  },
  {
    slug: "pin-bar",
    name: "Pin Bar",
    aka: ["Pinocchio bar", "Bullish pin bar", "Bearish pin bar"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "reversal",
    candles: 1,
    summary:
      "A candle with one very long wick (the nose) that sticks out beyond the surrounding candles, and a small body at the other end.",
    identify: [
      "Bullish pin bar: a long lower wick, about two-thirds or more of the range, with a small body near the top.",
      "Bearish pin bar: a long upper wick with a small body near the bottom.",
      "The nose clearly sticks out beyond the candles before it.",
      "Body colour matters less than the wick.",
    ],
    psychology: [
      "Price probed a new extreme and was sharply rejected.",
      "Traders who chased the probe are now trapped.",
    ],
    confirmation: [
      "It forms at a key level, in line with the higher-timeframe trend.",
      "The next candle breaks the pin bar's body end.",
    ],
    trade: {
      entry: "Beyond the body end of the pin bar, or on a 50% retrace into its wick.",
      stopLoss: "Beyond the tip of the nose.",
      target: "The nearest swing, ideally at least twice the risk.",
    },
    invalidation: [
      "Price closes beyond the nose.",
      "Mistake: trading every long wick. The nose must poke out beyond the recent candles.",
    ],
    related: ["hammer", "shooting-star", "swing-failure-pattern"],
    ...pinBar,
  },
];
