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

export const CANDLESTICKS: Pattern[] = [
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
];
