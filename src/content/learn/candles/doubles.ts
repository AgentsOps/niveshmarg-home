import { DOWN, downLine, twin } from "@/content/learn/candles/context";
import { mirror } from "@/lib/candles";
import type { Diagram, Pattern } from "@/content/learn/types";

const bullishEngulfing: Diagram = {
  candles: [
    [150, 151, 144, 145],
    [145, 147, 139, 140],
    [140, 141, 133, 134],
    [134, 136, 128, 129],
    [129, 131, 124, 125],
    [125, 126, 120, 121],
    [121, 122, 118.5, 119],
    [118, 128, 117, 127.5],
    [127.5, 133, 126.5, 132],
    [132, 137, 130.5, 136],
  ],
  alt: "Downtrend ending with a small red candle followed by a larger green candle whose body covers the red body, then a higher green candle confirming the move.",
  marks: [
    { t: "line", from: [0, 156], to: [5, 130], tone: "bear", dash: true, label: "Downtrend", labelAt: "start" },
    { t: "focus", from: 6, to: 7 },
    { t: "label", at: [6, 122], text: "Small red", tone: "bear" },
    { t: "label", at: [7, 117], text: "Engulfing", tone: "bull", pos: "below" },
    { t: "level", y: 128.5, kind: "entry", from: 7 },
    { t: "level", y: 116.5, kind: "stop", from: 6 },
    { t: "level", y: 140, kind: "target", from: 7 },
  ],
};

const bearishEngulfing = mirror(
  bullishEngulfing,
  270,
  { "Small red": "Small green", Downtrend: "Uptrend" },
  "Uptrend ending with a small green candle followed by a larger red candle whose body covers the green body, then a lower red candle confirming the move.",
);

/* ---------- Piercing Line / Dark Cloud Cover ---------- */

const piercingLine: Diagram = {
  candles: [...DOWN, [125, 126, 116, 117], [115, 124, 114, 123], [123, 128, 122, 127.5]],
  alt: "Downtrend ending with a long red candle, then a green candle that opens below it and closes above the middle of the red body.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 6 },
    { t: "label", at: [5, 126], text: "Long red", tone: "bear" },
    { t: "line", from: [4.6, 121], to: [6.4, 121], tone: "muted", dash: true },
    { t: "label", at: [6, 114], text: "Above midpoint", tone: "bull", pos: "below" },
    { t: "level", y: 124.5, kind: "entry", from: 6 },
    { t: "level", y: 113.5, kind: "stop", from: 6 },
    { t: "level", y: 133, kind: "target", from: 6 },
  ],
};

const darkCloudCover = twin(
  piercingLine,
  { "Long red": "Long green", "Above midpoint": "Below midpoint" },
  "Uptrend ending with a long green candle, then a red candle that opens above it and closes below the middle of the green body.",
);

/* ---------- Harami ---------- */

const bullishHarami: Diagram = {
  candles: [...DOWN, [126, 127, 115, 116], [118, 121, 117.5, 120.5], [120.5, 127.5, 120, 127]],
  alt: "Downtrend ending with a long red candle, then a small green candle whose body sits inside the red body, then a higher green candle.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 6 },
    { t: "label", at: [5, 127], text: "Long red", tone: "bear" },
    { t: "label", at: [6, 117.5], text: "Inside", tone: "bull", pos: "below" },
    { t: "level", y: 121.5, kind: "entry", from: 6 },
    { t: "level", y: 114.5, kind: "stop", from: 5 },
    { t: "level", y: 132, kind: "target", from: 6 },
  ],
};

const bearishHarami = twin(
  bullishHarami,
  { "Long red": "Long green" },
  "Uptrend ending with a long green candle, then a small red candle whose body sits inside the green body, then a lower red candle.",
);

/* ---------- Tweezers ---------- */

const tweezerBottom: Diagram = {
  candles: [...DOWN, [125, 126, 117, 118], [118, 124, 117, 123.5], [123.5, 129, 123, 128.5]],
  alt: "Downtrend ending with a red candle and a green candle that both have exactly the same low, followed by a higher candle.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 6 },
    { t: "line", from: [4.6, 117], to: [6.4, 117], tone: "muted", dash: true },
    { t: "label", at: [5.5, 117], text: "Equal lows", tone: "bull", pos: "below" },
    { t: "level", y: 124.5, kind: "entry", from: 6 },
    { t: "level", y: 116, kind: "stop", from: 5 },
    { t: "level", y: 133, kind: "target", from: 6 },
  ],
};

const tweezerTop = twin(
  tweezerBottom,
  { "Equal lows": "Equal highs" },
  "Uptrend ending with a green candle and a red candle that both have exactly the same high, followed by a lower candle.",
);

/* ---------- Kicker ---------- */

const bullishKicker: Diagram = {
  candles: [...DOWN, [126, 127, 121, 122], [127.5, 135, 127, 134.5], [134.5, 138, 133.5, 137.5]],
  alt: "Downtrend with a red candle, then a long green candle that opens with a gap above the red candle's open and never trades back into it.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 6 },
    { t: "line", from: [4.6, 126], to: [6.4, 126], tone: "muted", dash: true },
    { t: "label", at: [6, 127], text: "Gap up", tone: "bull", pos: "below" },
    { t: "level", y: 134.5, kind: "entry", from: 6 },
    { t: "level", y: 126, kind: "stop", from: 6 },
    { t: "level", y: 145, kind: "target", from: 6 },
  ],
};

const bearishKicker = twin(
  bullishKicker,
  { "Gap up": "Gap down" },
  "Uptrend with a green candle, then a long red candle that opens with a gap below the green candle's open and never trades back into it.",
);

export const DOUBLES: Pattern[] = [
  {
    slug: "bullish-engulfing",
    name: "Bullish Engulfing",
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 2,
    summary:
      "A green candle whose body completely covers the previous red body, at the end of a fall: buyers take over in one session.",
    identify: [
      "Appears after a decline. The same shape in the middle of a range means little.",
      "Candle 1: a red (down) candle, often small.",
      "Candle 2: a green (up) candle that opens at or below candle 1's close and closes above candle 1's open.",
      "Candle 2's body covers candle 1's whole body. The wicks do not need to be covered.",
    ],
    psychology: [
      "Sellers are still in charge at the open of candle 2.",
      "Buyers then push price above everything sellers achieved in candle 1.",
      "The bigger candle 2 is compared with candle 1, the stronger the shift.",
    ],
    confirmation: [
      "The next candle closes above candle 2's high.",
      "Higher volume on candle 2 than on candle 1.",
      "Forms at support, a previous low or a demand zone.",
    ],
    trade: {
      entry: "Buy above the high of the engulfing candle once the next candle confirms.",
      stopLoss: "Below the low of the two-candle pattern.",
      target: "The nearest resistance or previous swing high. Aim for at least twice the risk.",
    },
    invalidation: [
      "Price closes below the engulfing candle's low.",
      "Mistake: trading it in a strong downtrend with no support nearby.",
      "Mistake: treating a tiny engulfing candle on a 1-minute chart like one on a daily chart.",
    ],
    related: ["bearish-engulfing", "double-bottom"],
    diagram: bullishEngulfing,
  },
  {
    slug: "bearish-engulfing",
    name: "Bearish Engulfing",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 2,
    summary:
      "A red candle whose body completely covers the previous green body, at the end of a rise: sellers take over in one session.",
    identify: [
      "Appears after a rise.",
      "Candle 1: a green (up) candle, often small.",
      "Candle 2: a red (down) candle that opens at or above candle 1's close and closes below candle 1's open.",
      "Candle 2's body covers candle 1's whole body.",
    ],
    psychology: [
      "Buyers are still in charge at the open of candle 2.",
      "Sellers then push price below everything buyers achieved in candle 1.",
      "Buyers from recent sessions are now losing money and may sell.",
    ],
    confirmation: [
      "The next candle closes below candle 2's low.",
      "Higher volume on candle 2.",
      "Forms at resistance, a previous high or a supply zone.",
    ],
    trade: {
      entry: "Sell below the low of the engulfing candle once the next candle confirms.",
      stopLoss: "Above the high of the two-candle pattern.",
      target: "The nearest support or previous swing low. Aim for at least twice the risk.",
    },
    invalidation: [
      "Price closes above the engulfing candle's high.",
      "Mistake: shorting it in a strong uptrend with no resistance nearby.",
    ],
    related: ["bullish-engulfing", "double-top"],
    diagram: bearishEngulfing,
  },
  {
    slug: "piercing-line",
    name: "Piercing Line",
    aka: ["Piercing pattern"],
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 2,
    summary:
      "A long red candle, then a green candle that opens lower but closes above the red candle's midpoint: buyers strike back.",
    identify: [
      "Appears after a decline.",
      "Candle 1: a long red candle.",
      "Candle 2: opens below candle 1's close, often below its low.",
      "Candle 2 closes above the midpoint of candle 1's body, but below its open.",
    ],
    psychology: [
      "The lower open makes it look as if sellers are still in control.",
      "Buyers reverse the session and recover more than half of the previous loss.",
      "The deeper candle 2 closes into candle 1, the stronger the shift.",
    ],
    confirmation: ["The next candle closes higher.", "Forms at support or a previous low."],
    trade: {
      entry: "Buy above the high of candle 2 once the next candle confirms.",
      stopLoss: "Below the low of candle 2.",
      target: "The nearest resistance or previous swing high.",
    },
    invalidation: [
      "A close below candle 2's low.",
      "If candle 2 closes above candle 1's open, it is a bullish engulfing, which is stronger.",
      "Mistake: accepting a close below the midpoint. That is a much weaker signal.",
    ],
    related: ["dark-cloud-cover", "bullish-engulfing", "morning-star"],
    diagram: piercingLine,
  },
  {
    slug: "dark-cloud-cover",
    name: "Dark Cloud Cover",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 2,
    summary:
      "A long green candle, then a red candle that opens higher but closes below the green candle's midpoint: sellers strike back.",
    identify: [
      "Appears after a rise.",
      "Candle 1: a long green candle.",
      "Candle 2: opens above candle 1's close, often above its high.",
      "Candle 2 closes below the midpoint of candle 1's body, but above its open.",
    ],
    psychology: [
      "The higher open makes it look as if buyers are still in control.",
      "Sellers reverse the session and wipe out more than half of the previous gain.",
      "The deeper candle 2 closes into candle 1, the stronger the shift.",
    ],
    confirmation: ["The next candle closes lower.", "Forms at resistance or a previous high."],
    trade: {
      entry: "Sell below the low of candle 2 once the next candle confirms.",
      stopLoss: "Above the high of candle 2.",
      target: "The nearest support or previous swing low.",
    },
    invalidation: [
      "A close above candle 2's high.",
      "If candle 2 closes below candle 1's open, it is a bearish engulfing, which is stronger.",
      "Mistake: accepting a close above the midpoint. That is a much weaker signal.",
    ],
    related: ["piercing-line", "bearish-engulfing", "evening-star"],
    diagram: darkCloudCover,
  },
  {
    slug: "bullish-harami",
    name: "Bullish Harami",
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 2,
    summary: "A small green candle inside the body of a long red candle, after a fall: the selling has stalled.",
    identify: [
      "Appears after a decline.",
      "Candle 1: a long red candle.",
      "Candle 2: a small body that sits entirely inside candle 1's body. It is usually green.",
    ],
    psychology: [
      "After strong selling, the next session trades in a narrow range inside the previous one.",
      "Sellers have lost momentum.",
      "It is a pause, not yet a reversal.",
    ],
    confirmation: [
      "The next candle closes above candle 2's high, or above candle 1's open.",
      "Three Inside Up is the confirmed version of this pattern.",
      "Forms at support.",
    ],
    trade: {
      entry: "Buy above candle 2's high once the next candle confirms.",
      stopLoss: "Below candle 1's low.",
      target: "The nearest resistance or previous swing high.",
    },
    invalidation: [
      "A close below candle 1's low.",
      "Mistake: treating a harami like an engulfing pattern. It is a weaker signal.",
    ],
    related: ["bearish-harami", "three-inside-up", "bullish-engulfing", "spinning-top"],
    diagram: bullishHarami,
  },
  {
    slug: "bearish-harami",
    name: "Bearish Harami",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 2,
    summary: "A small red candle inside the body of a long green candle, after a rise: the buying has stalled.",
    identify: [
      "Appears after a rise.",
      "Candle 1: a long green candle.",
      "Candle 2: a small body that sits entirely inside candle 1's body. It is usually red.",
    ],
    psychology: [
      "After strong buying, the next session trades in a narrow range inside the previous one.",
      "Buyers have lost momentum.",
      "It is a pause, not yet a reversal.",
    ],
    confirmation: [
      "The next candle closes below candle 2's low, or below candle 1's open.",
      "Three Inside Down is the confirmed version of this pattern.",
      "Forms at resistance.",
    ],
    trade: {
      entry: "Sell below candle 2's low once the next candle confirms.",
      stopLoss: "Above candle 1's high.",
      target: "The nearest support or previous swing low.",
    },
    invalidation: [
      "A close above candle 1's high.",
      "Mistake: treating a harami like an engulfing pattern. It is a weaker signal.",
    ],
    related: ["bullish-harami", "three-inside-down", "bearish-engulfing", "spinning-top"],
    diagram: bearishHarami,
  },
  {
    slug: "tweezer-bottom",
    name: "Tweezer Bottom",
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 2,
    summary: "Two candles with matching lows after a fall: the same price turned sellers away twice.",
    identify: [
      "Appears after a decline.",
      "Two candles in a row with the same low, or very nearly.",
      "Usually the first is red and the second is green.",
    ],
    psychology: [
      "Sellers try twice to push below one price and fail both times.",
      "Buyers are defending a specific level.",
    ],
    confirmation: [
      "The second candle closes strongly, near its high.",
      "The next candle closes higher.",
      "Forms at support or a previous low.",
    ],
    trade: {
      entry: "Buy above the second candle's high.",
      stopLoss: "Below the shared low.",
      target: "The nearest resistance or previous swing high.",
    },
    invalidation: [
      "A close below the shared low.",
      "Mistake: reading every pair of equal lows in a choppy market as a reversal.",
    ],
    related: ["tweezer-top", "double-bottom", "hammer", "bullish-engulfing"],
    diagram: tweezerBottom,
  },
  {
    slug: "tweezer-top",
    name: "Tweezer Top",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 2,
    summary: "Two candles with matching highs after a rise: the same price turned buyers away twice.",
    identify: [
      "Appears after a rise.",
      "Two candles in a row with the same high, or very nearly.",
      "Usually the first is green and the second is red.",
    ],
    psychology: [
      "Buyers try twice to push above one price and fail both times.",
      "Sellers are defending a specific level.",
    ],
    confirmation: [
      "The second candle closes weakly, near its low.",
      "The next candle closes lower.",
      "Forms at resistance or a previous high.",
    ],
    trade: {
      entry: "Sell below the second candle's low.",
      stopLoss: "Above the shared high.",
      target: "The nearest support or previous swing low.",
    },
    invalidation: [
      "A close above the shared high.",
      "Mistake: reading every pair of equal highs in a choppy market as a reversal.",
    ],
    related: ["tweezer-bottom", "double-top", "shooting-star", "bearish-engulfing"],
    diagram: tweezerTop,
  },
  {
    slug: "bullish-kicker",
    name: "Bullish Kicker",
    aka: ["Bullish kicking pattern", "Bullish kicking"],
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 2,
    summary:
      "A red candle, then a green candle that gaps above the red candle's open: a sudden, strong shift to buyers.",
    identify: [
      "Candle 1: a red candle, usually during a decline.",
      "Candle 2: opens above candle 1's open, leaving a gap, and never trades back into candle 1's body.",
      "Candle 2 is green and usually long.",
    ],
    psychology: [
      "Often triggered by news or results released between sessions.",
      "Sellers are caught by a sudden reversal and must buy back.",
      "It is one of the strongest two-candle signals.",
    ],
    confirmation: ["The gap stays open over the following candles.", "Volume is high on candle 2."],
    trade: {
      entry: "Buy near the kicker's close, or on a pullback that holds above the gap.",
      stopLoss: "Below the kicker's open, at the bottom of the gap.",
      target: "The next resistance.",
    },
    invalidation: [
      "Price falls back into candle 1's body, filling the gap.",
      "Mistake: calling any opening gap a kicker. Small gaps at the open are common in stocks; a kicker needs a clear gap above the previous open.",
    ],
    related: ["bearish-kicker", "bullish-marubozu", "bullish-engulfing"],
    diagram: bullishKicker,
  },
  {
    slug: "bearish-kicker",
    name: "Bearish Kicker",
    aka: ["Bearish kicking pattern", "Bearish kicking"],
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 2,
    summary:
      "A green candle, then a red candle that gaps below the green candle's open: a sudden, strong shift to sellers.",
    identify: [
      "Candle 1: a green candle, usually during a rise.",
      "Candle 2: opens below candle 1's open, leaving a gap, and never trades back into candle 1's body.",
      "Candle 2 is red and usually long.",
    ],
    psychology: [
      "Often triggered by news or results released between sessions.",
      "Buyers are caught by a sudden reversal and rush to sell.",
      "It is one of the strongest two-candle signals.",
    ],
    confirmation: ["The gap stays open over the following candles.", "Volume is high on candle 2."],
    trade: {
      entry: "Sell near the kicker's close, or on a bounce that stays below the gap.",
      stopLoss: "Above the kicker's open, at the top of the gap.",
      target: "The next support.",
    },
    invalidation: [
      "Price rises back into candle 1's body, filling the gap.",
      "Mistake: calling any opening gap a kicker. A kicker needs a clear gap below the previous open.",
    ],
    related: ["bullish-kicker", "bearish-marubozu", "bearish-engulfing"],
    diagram: bearishKicker,
  },
];
