import { DOWN, UP, downLine, twin, twins, upLine } from "@/content/learn/candles/context";
import type { Diagram, Pattern } from "@/content/learn/types";

const haramiCross = twins(
  {
    candles: [...DOWN, [126, 127, 115, 116], [120, 122, 118.5, 120.1], [120.1, 126, 119.5, 125.5]],
    alt: "Downtrend ending with a long red candle, then a doji that sits inside the red body, then a higher green candle.",
    marks: [
      downLine,
      { t: "focus", from: 5, to: 6 },
      { t: "label", at: [5, 127], text: "Long red", tone: "bear" },
      { t: "label", at: [6, 118.5], text: "Doji inside", tone: "acc", pos: "below" },
      { t: "level", y: 122.5, kind: "entry", from: 6 },
      { t: "level", y: 114.5, kind: "stop", from: 5 },
      { t: "level", y: 131, kind: "target", from: 6 },
    ],
  },
  { "Long red": "Long green" },
  "Uptrend ending with a long green candle, then a doji that sits inside the green body, then a lower red candle.",
);

const counterattack = twins(
  {
    candles: [...DOWN, [126, 127, 117, 118], [111, 118.3, 110.5, 118], [118, 123, 117.5, 122.5]],
    alt: "Downtrend with a long red candle, then a green candle that opens far lower but rallies to close at exactly the red candle's close.",
    marks: [
      downLine,
      { t: "focus", from: 5, to: 6 },
      { t: "line", from: [4.6, 118], to: [6.4, 118], tone: "muted", dash: true },
      { t: "label", at: [6, 110.5], text: "Same close", tone: "bull", pos: "below" },
      { t: "level", y: 119, kind: "entry", from: 6 },
      { t: "level", y: 110, kind: "stop", from: 6 },
      { t: "level", y: 128, kind: "target", from: 6 },
    ],
  },
  {},
  "Uptrend with a long green candle, then a red candle that opens far higher but falls to close at exactly the green candle's close.",
);

const dojiStar = twins(
  {
    candles: [...DOWN, [126, 127, 117, 118], [116, 117, 114, 116.1], [116.5, 122, 116, 121.5]],
    alt: "Downtrend with a long red candle, then a doji whose body gaps below the red body, then a green candle.",
    marks: [
      downLine,
      { t: "focus", from: 5, to: 6 },
      { t: "label", at: [6, 114], text: "Doji gaps down", tone: "acc", pos: "below" },
      { t: "level", y: 117.5, kind: "entry", from: 6 },
      { t: "level", y: 113.5, kind: "stop", from: 6 },
      { t: "level", y: 125, kind: "target", from: 6 },
    ],
  },
  { "Doji gaps down": "Doji gaps up" },
  "Uptrend with a long green candle, then a doji whose body gaps above the green body, then a red candle.",
);

const separatingLines = twins(
  {
    candles: [...UP, [130, 130.5, 125, 126], [130, 136, 129.5, 135.5], [135.5, 139, 135, 138.5]],
    alt: "Uptrend with a red pullback candle, then a long green candle that opens at the red candle's open and closes much higher.",
    marks: [
      upLine,
      { t: "focus", from: 5, to: 6 },
      { t: "line", from: [4.6, 130], to: [6.4, 130], tone: "muted", dash: true },
      { t: "label", at: [6, 129.5], text: "Same open", tone: "bull", pos: "below" },
      { t: "level", y: 136, kind: "entry", from: 6 },
      { t: "level", y: 124.5, kind: "stop", from: 5 },
      { t: "level", y: 144, kind: "target", from: 6 },
    ],
  },
  {},
  "Downtrend with a green bounce candle, then a long red candle that opens at the green candle's open and closes much lower.",
);

const lastEngulfing = twins(
  {
    candles: [
      ...DOWN,
      [124.5, 127, 123.5, 126.5],
      [127, 127.5, 119.5, 120],
      [120, 126, 119.5, 125.5],
      [125.5, 131, 125, 130.5],
    ],
    alt: "At the end of a downtrend, a small green candle is engulfed by a red candle. The next candle reverses up and closes above the red body.",
    marks: [
      downLine,
      { t: "focus", from: 5, to: 6 },
      { t: "label", at: [6, 119.5], text: "Red engulfs green", tone: "bear", pos: "below" },
      { t: "level", y: 126, kind: "entry", from: 7 },
      { t: "level", y: 119, kind: "stop", from: 6 },
      { t: "level", y: 134, kind: "target", from: 7 },
    ],
  },
  { "Red engulfs green": "Green engulfs red" },
  "At the end of an uptrend, a small red candle is engulfed by a green candle. The next candle reverses down and closes below the green body.",
);

const matchingLow: Diagram = {
  candles: [...DOWN, [126, 127, 119, 120], [123, 124, 119.5, 120], [120, 125, 119.5, 124.5]],
  alt: "Downtrend ending with two red candles that close at exactly the same price, then a green candle.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 6 },
    { t: "line", from: [4.6, 120], to: [6.4, 120], tone: "muted", dash: true },
    { t: "label", at: [5.5, 119], text: "Same close", tone: "bull", pos: "below" },
    { t: "level", y: 125, kind: "entry", from: 7 },
    { t: "level", y: 118.5, kind: "stop", from: 5 },
    { t: "level", y: 131, kind: "target", from: 7 },
  ],
};

const matchingHigh = twin(
  matchingLow,
  {},
  "Uptrend ending with two green candles that close at exactly the same price, then a red candle.",
);

const homingPigeon: Diagram = {
  candles: [...DOWN, [126, 127, 115, 116], [123, 123.5, 118.5, 119.5], [119.5, 125, 119, 124.5]],
  alt: "Downtrend with a long red candle, then a smaller red candle whose body sits inside the first, then a green candle.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 6 },
    { t: "label", at: [6, 118.5], text: "Red inside red", tone: "bull", pos: "below" },
    { t: "level", y: 125, kind: "entry", from: 7 },
    { t: "level", y: 114.5, kind: "stop", from: 5 },
    { t: "level", y: 131, kind: "target", from: 7 },
  ],
};

const descendingHawk = twin(
  homingPigeon,
  { "Red inside red": "Green inside green" },
  "Uptrend with a long green candle, then a smaller green candle whose body sits inside the first, then a red candle.",
);

const neckBase = (second: [number, number, number, number], label: string, alt: string): Diagram => ({
  candles: [...DOWN, [126, 127, 116, 117], second, [second[3], second[3] + 0.5, 111, 111.5]],
  alt,
  marks: [
    downLine,
    { t: "focus", from: 5, to: 6 },
    { t: "line", from: [4.6, 121.5], to: [6.4, 121.5], tone: "muted", dash: true },
    { t: "label", at: [6, 112.5], text: label, tone: "bear", pos: "below" },
    { t: "level", y: 112, kind: "entry", from: 6 },
    { t: "level", y: 122, kind: "stop", from: 6 },
    { t: "level", y: 104, kind: "target", from: 6 },
  ],
});

const onNeck = neckBase(
  [113, 116.2, 112.5, 116],
  "Closes at the low",
  "Downtrend with a long red candle, then a small green candle that opens lower and closes right at the red candle's low, then a lower red candle.",
);

const inNeck = neckBase(
  [113, 117.8, 112.5, 117.5],
  "Closes just inside",
  "Downtrend with a long red candle, then a small green candle that opens lower and closes just inside the red body, then a lower red candle.",
);

const thrusting = neckBase(
  [113, 120.5, 112.5, 120],
  "Below midpoint",
  "Downtrend with a long red candle, then a green candle that opens lower and closes well into the red body but below its midpoint, then a lower red candle.",
);

const insideBar: Diagram = {
  candles: [...UP, [130, 137, 128, 136], [135, 136, 131, 132.5], [133, 139.5, 132.5, 139]],
  alt: "In an uptrend, a wide candle (the mother bar) is followed by a candle whose high and low are both inside it, then a breakout above the mother bar.",
  marks: [
    upLine,
    { t: "focus", from: 5, to: 6 },
    { t: "label", at: [5, 137], text: "Mother bar", tone: "acc" },
    { t: "label", at: [6, 131], text: "Inside bar", tone: "acc", pos: "below" },
    { t: "line", from: [4.6, 137], to: [7.4, 137], tone: "muted", dash: true },
    { t: "level", y: 137.5, kind: "entry", from: 6 },
    { t: "level", y: 127.5, kind: "stop", from: 5 },
    { t: "level", y: 146, kind: "target", from: 6 },
  ],
};

const outsideBar = twins(
  {
    candles: [...DOWN, [125, 126.5, 122, 123], [122.5, 128.5, 121, 128], [128, 132, 127.5, 131.5]],
    alt: "After a fall, a candle that trades both below the previous low and above the previous high, closing near its top.",
    marks: [
      downLine,
      { t: "focus", from: 5, to: 6 },
      { t: "label", at: [6, 121], text: "Outside bar", tone: "bull", pos: "below" },
      { t: "level", y: 128.5, kind: "entry", from: 6 },
      { t: "level", y: 120.5, kind: "stop", from: 6 },
      { t: "level", y: 135, kind: "target", from: 6 },
    ],
  },
  {},
  "After a rise, a candle that trades both above the previous high and below the previous low, closing near its bottom.",
);

export const MORE_DOUBLES: Pattern[] = [
  {
    slug: "harami-cross",
    name: "Harami Cross",
    aka: ["Bullish harami cross", "Bearish harami cross"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "reversal",
    candles: 2,
    summary: "A long candle followed by a doji inside its body: a harami where the second candle is pure indecision.",
    identify: [
      "Bullish: after a fall, a long red candle, then a doji whose body sits inside the red body.",
      "Bearish: after a rise, a long green candle, then a doji inside the green body.",
      "The doji's wicks may poke outside the first body; its open and close may not.",
    ],
    psychology: [
      "The trend's strong session is followed by complete indecision.",
      "Momentum has stalled, which is often the first step of a reversal.",
    ],
    confirmation: [
      "The next candle closes beyond the first candle's midpoint, in the new direction.",
      "It forms at support or resistance.",
    ],
    trade: {
      entry: "Beyond the doji's high (bullish) or low (bearish) on the next candle.",
      stopLoss: "Beyond the first candle's extreme.",
      target: "The nearest swing in the new direction.",
    },
    invalidation: [
      "The next candle continues the old trend beyond the first candle.",
      "Mistake: treating it as stronger than a normal harami. Both need confirmation.",
    ],
    related: ["bullish-harami", "bearish-harami", "doji-star"],
    ...haramiCross,
  },
  {
    slug: "counterattack-lines",
    name: "Counterattack Lines",
    aka: [
      "Meeting lines",
      "Bullish counterattack",
      "Bearish counterattack",
      "Bullish meeting lines",
      "Bearish meeting lines",
    ],
    category: "candlestick-patterns",
    bias: "both",
    kind: "reversal",
    candles: 2,
    summary:
      "Two long opposite candles that close at the same price: the second opens far in the trend's direction, then fights all the way back.",
    identify: [
      "Bullish: in a downtrend, a long red candle, then a long green candle that opens much lower and closes at the red candle's close.",
      "Bearish: in an uptrend, a long green candle, then a long red candle that opens much higher and closes at the green candle's close.",
      "Both candles are long; the closes match or nearly match.",
    ],
    psychology: [
      "The gap in the trend's direction looks like continuation, but the other side counterattacks.",
      "By the close it has wiped out the whole gap: the trend has met resistance.",
    ],
    confirmation: ["The next candle moves in the counterattack's direction.", "It forms at a key level."],
    trade: {
      entry: "Beyond the second candle's close on the next candle.",
      stopLoss: "Beyond the second candle's open.",
      target: "The nearest swing in the new direction.",
    },
    invalidation: [
      "The next candle resumes the old trend.",
      "Mistake: confusing it with a piercing line, which closes above the first body's midpoint and is a stronger signal.",
    ],
    related: ["piercing-line", "dark-cloud-cover", "bullish-engulfing"],
    ...counterattack,
  },
  {
    slug: "doji-star",
    name: "Doji Star",
    aka: ["Bullish doji star", "Bearish doji star"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "reversal",
    candles: 2,
    summary: "A long trend candle followed by a doji that gaps away from it: the trend's push suddenly stalls.",
    identify: [
      "Bullish: in a downtrend, a long red candle, then a doji whose body gaps below the red body.",
      "Bearish: in an uptrend, a long green candle, then a doji whose body gaps above the green body.",
      "It is the first two candles of a morning or evening doji star.",
    ],
    psychology: [
      "The gap shows the trend still had energy at the open.",
      "The doji shows that energy ran out within the session.",
    ],
    confirmation: ["A third candle that moves strongly the other way, turning it into a morning or evening doji star."],
    trade: {
      entry: "Only after a confirming candle, beyond the doji's range.",
      stopLoss: "Beyond the doji's extreme.",
      target: "The nearest swing in the new direction.",
    },
    invalidation: [
      "The next candle continues in the trend's direction.",
      "Mistake: trading the two-candle version without the third. Many doji stars resolve with the trend.",
    ],
    related: ["morning-doji-star", "evening-doji-star", "doji"],
    ...dojiStar,
  },
  {
    slug: "separating-lines",
    name: "Separating Lines",
    aka: ["Bullish separating lines", "Bearish separating lines"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "continuation",
    candles: 2,
    summary:
      "A pullback candle followed by a strong trend candle that opens at the same price: the trend shrugs off the pullback.",
    identify: [
      "Bullish: in an uptrend, a red candle, then a long green candle that opens at the red candle's open.",
      "Bearish: in a downtrend, a green candle, then a long red candle that opens at the green candle's open.",
      "The second candle moves away from the shared open and has little wick on that side.",
    ],
    psychology: [
      "The pullback looked like a turn, but the next session opens back where it started.",
      "The trend side retakes control at once.",
    ],
    confirmation: ["The second candle closes beyond the first candle's range.", "The larger trend is clear."],
    trade: {
      entry: "On the close of the second candle.",
      stopLoss: "Beyond the first candle's extreme.",
      target: "The next swing in the trend's direction.",
    },
    invalidation: [
      "Price moves back through the shared open.",
      "Mistake: using it in a sideways market, where there is no trend to continue.",
    ],
    related: ["rising-three-methods", "falling-three-methods", "bullish-kicker"],
    ...separatingLines,
  },
  {
    slug: "last-engulfing",
    name: "Last Engulfing",
    aka: ["Last engulfing bottom", "Last engulfing top"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "reversal",
    candles: 2,
    summary:
      "An engulfing candle in the trend's direction, right at the end of the trend. It often marks the last push before a reversal.",
    identify: [
      "Last engulfing bottom: in a downtrend, a green candle is engulfed by a red candle (a bearish engulfing at the low).",
      "Last engulfing top: in an uptrend, a red candle is engulfed by a green candle (a bullish engulfing at the high).",
      "The signal points against the colour of the engulfing candle.",
    ],
    psychology: [
      "The engulfing candle looks like strong continuation and pulls in late traders.",
      "If the next candle reverses it, those traders are trapped and the trend flips.",
    ],
    confirmation: ["Essential: the next candle closes beyond the engulfing candle's open (above it for a bottom)."],
    trade: {
      entry: "After the confirming candle closes beyond the engulfing body.",
      stopLoss: "Beyond the engulfing candle's extreme.",
      target: "The nearest swing in the new direction.",
    },
    invalidation: [
      "No confirmation: without it, the engulfing candle is just continuation.",
      "Mistake: taking it without confirmation. It is a contrarian reading of a normal signal.",
    ],
    related: ["bullish-engulfing", "bearish-engulfing", "swing-failure-pattern"],
    ...lastEngulfing,
  },
  {
    slug: "matching-low",
    name: "Matching Low",
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 2,
    summary: "Two red candles in a downtrend that close at the same price: a support level is forming at the closes.",
    identify: [
      "Appears in a downtrend.",
      "Two red candles, usually the first long.",
      "Both close at, or very near, the same price.",
    ],
    psychology: [
      "Sellers failed to close price lower on the second day.",
      "The same closing level twice suggests buyers are defending it.",
    ],
    confirmation: ["The next candle closes above the second candle's high."],
    trade: {
      entry: "Above the second candle's high.",
      stopLoss: "Below the lower of the two lows.",
      target: "The nearest resistance.",
    },
    invalidation: [
      "A close below the matching closes.",
      "Mistake: treating it as strong on its own. It is one of the weaker reversal signals.",
    ],
    related: ["matching-high", "tweezer-bottom", "homing-pigeon"],
    diagram: matchingLow,
  },
  {
    slug: "matching-high",
    name: "Matching High",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 2,
    summary:
      "Two green candles in an uptrend that close at the same price: a resistance level is forming at the closes.",
    identify: [
      "Appears in an uptrend.",
      "Two green candles, usually the first long.",
      "Both close at, or very near, the same price.",
    ],
    psychology: [
      "Buyers failed to close price higher on the second day.",
      "The same closing level twice suggests sellers are defending it.",
    ],
    confirmation: ["The next candle closes below the second candle's low."],
    trade: {
      entry: "Below the second candle's low.",
      stopLoss: "Above the higher of the two highs.",
      target: "The nearest support.",
    },
    invalidation: [
      "A close above the matching closes.",
      "Mistake: treating it as strong on its own. It needs confirmation.",
    ],
    related: ["matching-low", "tweezer-top", "descending-hawk"],
    diagram: matchingHigh,
  },
  {
    slug: "homing-pigeon",
    name: "Homing Pigeon",
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 2,
    summary: "A long red candle followed by a smaller red candle inside its body: a harami where both candles are red.",
    identify: [
      "Appears in a downtrend.",
      "Candle 1: a long red candle.",
      "Candle 2: a smaller red candle whose body sits inside candle 1's body.",
    ],
    psychology: [
      "Selling continues but with much less force.",
      "The narrowing range shows sellers running out of steam.",
    ],
    confirmation: ["The next candle closes above candle 2's high, ideally above candle 1's midpoint."],
    trade: {
      entry: "Above candle 2's high.",
      stopLoss: "Below candle 1's low.",
      target: "The nearest resistance.",
    },
    invalidation: [
      "A close below candle 1's low.",
      "Mistake: buying before confirmation. The trend is still technically down.",
    ],
    related: ["bullish-harami", "descending-hawk", "matching-low"],
    diagram: homingPigeon,
  },
  {
    slug: "descending-hawk",
    name: "Descending Hawk",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 2,
    summary:
      "A long green candle followed by a smaller green candle inside its body, in an uptrend: buying is losing force.",
    identify: [
      "Appears in an uptrend.",
      "Candle 1: a long green candle.",
      "Candle 2: a smaller green candle whose body sits inside candle 1's body.",
    ],
    psychology: ["Buying continues but much more weakly.", "The narrowing range hints that buyers are tiring."],
    confirmation: ["The next candle closes below candle 2's low."],
    trade: {
      entry: "Below candle 2's low.",
      stopLoss: "Above candle 1's high.",
      target: "The nearest support.",
    },
    invalidation: ["A close above candle 1's high.", "Mistake: shorting a strong uptrend on this alone."],
    related: ["bearish-harami", "homing-pigeon", "matching-high"],
    diagram: descendingHawk,
  },
  {
    slug: "on-neck",
    name: "On-Neck Pattern",
    aka: ["On-neck line"],
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "continuation",
    candles: 2,
    summary:
      "In a downtrend, a long red candle and a small green candle that only climbs back to the red candle's low: a weak bounce.",
    identify: [
      "Appears in a downtrend.",
      "Candle 1: a long red candle.",
      "Candle 2: a small green candle that opens lower and closes at candle 1's low.",
    ],
    psychology: ["Buyers attempt a bounce but cannot even reach the previous body.", "Sellers remain in control."],
    confirmation: ["The next candle closes below candle 2's low."],
    trade: {
      entry: "Below candle 2's low.",
      stopLoss: "Above candle 1's midpoint, or its high for a wider stop.",
      target: "The next support below.",
    },
    invalidation: ["Price closes above candle 1's midpoint.", "Mistake: reading the green candle as a reversal."],
    related: ["in-neck", "thrusting", "falling-three-methods"],
    diagram: onNeck,
  },
  {
    slug: "in-neck",
    name: "In-Neck Pattern",
    aka: ["In-neck line"],
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "continuation",
    candles: 2,
    summary: "Like the on-neck, but the small green candle closes just inside the red body. The bounce is still weak.",
    identify: [
      "Appears in a downtrend.",
      "Candle 1: a long red candle.",
      "Candle 2: a green candle that opens lower and closes slightly inside candle 1's body, just above its close.",
    ],
    psychology: [
      "Buyers manage a little more than in the on-neck pattern, but not much.",
      "The downtrend usually resumes.",
    ],
    confirmation: ["The next candle closes below candle 2's low."],
    trade: {
      entry: "Below candle 2's low.",
      stopLoss: "Above candle 1's midpoint.",
      target: "The next support below.",
    },
    invalidation: [
      "Price closes above candle 1's midpoint.",
      "Mistake: confusing it with a piercing line, which closes above the midpoint.",
    ],
    related: ["on-neck", "thrusting", "piercing-line"],
    diagram: inNeck,
  },
  {
    slug: "thrusting",
    name: "Thrusting Pattern",
    aka: ["Thrusting line"],
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "continuation",
    candles: 2,
    summary:
      "A green candle that pushes well into a long red body but stops below its midpoint: between an in-neck and a piercing line.",
    identify: [
      "Appears in a downtrend.",
      "Candle 1: a long red candle.",
      "Candle 2: a green candle that opens lower and closes well inside candle 1's body, but below its midpoint.",
    ],
    psychology: [
      "A stronger bounce than the neck patterns, yet buyers still fail at the midpoint.",
      "Usually read as bearish continuation, though weaker than the neck patterns.",
    ],
    confirmation: ["The next candle closes below candle 2's low."],
    trade: {
      entry: "Below candle 2's low.",
      stopLoss: "Above candle 1's midpoint.",
      target: "The next support below.",
    },
    invalidation: [
      "A close above candle 1's midpoint turns it into a piercing line, a bullish signal.",
      "Mistake: shorting before the next candle confirms.",
    ],
    related: ["piercing-line", "in-neck", "on-neck"],
    diagram: thrusting,
  },
  {
    slug: "inside-bar",
    name: "Inside Bar",
    aka: ["Inside day", "Harami bar"],
    category: "candlestick-patterns",
    bias: "neutral",
    kind: "indecision",
    candles: 2,
    summary:
      "A candle whose high and low both sit inside the previous candle's range: a pause that often comes before a breakout.",
    identify: [
      "Candle 1: the mother bar, usually wide.",
      "Candle 2: its high is lower and its low is higher than the mother bar's.",
      "Colour does not matter. Several inside bars in a row are common.",
    ],
    psychology: [
      "The market is consolidating after the mother bar's move.",
      "Volatility contracts, and a breakout of the mother bar shows which side wins.",
    ],
    confirmation: [
      "A close beyond the mother bar's high or low.",
      "In a trend, a breakout in the trend's direction is more reliable.",
    ],
    trade: {
      entry: "On a break of the mother bar's high (or low).",
      stopLoss: "On the other side of the mother bar, or of the inside bar for a tighter stop.",
      target: "The mother bar's range projected from the breakout, or the next level.",
    },
    invalidation: [
      "A break one way that quickly reverses: that is a fakey, with the trade going the other way.",
      "Mistake: trading inside bars in choppy ranges, where breakouts fail often.",
    ],
    related: ["fakey", "hikkake", "bullish-harami"],
    diagram: insideBar,
  },
  {
    slug: "outside-bar",
    name: "Outside Bar",
    aka: ["Outside day", "Engulfing bar", "Outside reversal"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "reversal",
    candles: 2,
    summary:
      "A candle whose range covers the previous candle's whole range, high and low. Where it closes shows who won.",
    identify: [
      "Candle 2's high is above candle 1's high and its low is below candle 1's low.",
      "Bullish: it closes near its high, ideally above candle 1's high.",
      "Bearish: it closes near its low, ideally below candle 1's low.",
      "Unlike the engulfing pattern, it compares the full ranges, not just the bodies.",
    ],
    psychology: [
      "Price ran the stops on both sides of the previous candle.",
      "The side that won the close took control after the shakeout.",
    ],
    confirmation: ["A strong close near the extreme.", "It forms at support or resistance after a move."],
    trade: {
      entry: "Beyond the outside bar's high (bullish) or low (bearish).",
      stopLoss: "Beyond the opposite end of the outside bar.",
      target: "The nearest swing in the new direction.",
    },
    invalidation: [
      "A close in the middle of its range means indecision, not a signal.",
      "Mistake: ignoring the wide stop. Size the position for the full range.",
    ],
    related: ["bullish-engulfing", "bearish-engulfing", "inside-bar"],
    ...outsideBar,
  },
];
