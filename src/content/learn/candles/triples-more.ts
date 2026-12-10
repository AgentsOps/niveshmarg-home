import { DOWN, UP, downLine, twin, twins, upLine } from "@/content/learn/candles/context";
import type { Diagram, Pattern } from "@/content/learn/types";

const threeOutsideUp: Diagram = {
  candles: [
    ...DOWN,
    [125, 126, 121, 122],
    [121, 129, 120.5, 128.5],
    [128.5, 133, 128, 132.5],
    [132.5, 135, 131.5, 134.5],
  ],
  alt: "Downtrend ending with a small red candle, a green candle that engulfs it, and a third green candle that closes higher still.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 7 },
    { t: "label", at: [6, 120.5], text: "Engulfing", tone: "bull", pos: "below" },
    { t: "label", at: [7, 133], text: "Higher close", tone: "bull" },
    { t: "level", y: 132.5, kind: "entry", from: 7 },
    { t: "level", y: 120, kind: "stop", from: 6 },
    { t: "level", y: 141, kind: "target", from: 7 },
  ],
};

const threeOutsideDown = twin(
  threeOutsideUp,
  { "Higher close": "Lower close" },
  "Uptrend ending with a small green candle, a red candle that engulfs it, and a third red candle that closes lower still.",
);

const abandonedBaby = twins(
  {
    candles: [...DOWN, [126, 127, 118, 119], [114, 115.5, 112.5, 114.1], [119, 125, 118.5, 124.5]],
    alt: "Downtrend with a long red candle, then a doji that gaps completely below it, wicks included, then a green candle that gaps completely above the doji.",
    marks: [
      downLine,
      { t: "focus", from: 5, to: 7 },
      { t: "label", at: [6, 112.5], text: "Stranded doji", tone: "acc", pos: "below" },
      { t: "level", y: 124.5, kind: "entry", from: 7 },
      { t: "level", y: 112, kind: "stop", from: 6 },
      { t: "level", y: 133, kind: "target", from: 7 },
    ],
  },
  {},
  "Uptrend with a long green candle, then a doji that gaps completely above it, wicks included, then a red candle that gaps completely below the doji.",
);

const triStar = twins(
  {
    candles: [
      ...DOWN,
      [125, 126, 123, 124.9],
      [121, 122, 119.5, 121.1],
      [124, 125.5, 122.5, 124.1],
      [124.1, 129, 123.5, 128.5],
    ],
    alt: "Downtrend ending with three dojis in a row, the middle one gapping below the other two.",
    marks: [
      downLine,
      { t: "focus", from: 5, to: 7 },
      { t: "label", at: [6, 119.5], text: "Three dojis", tone: "acc", pos: "below" },
      { t: "level", y: 125.5, kind: "entry", from: 7 },
      { t: "level", y: 119, kind: "stop", from: 6 },
      { t: "level", y: 132, kind: "target", from: 7 },
    ],
  },
  {},
  "Uptrend ending with three dojis in a row, the middle one gapping above the other two.",
);

const threeStarsSouth: Diagram = {
  candles: [
    ...DOWN,
    [126, 127, 113, 118],
    [121, 122, 115, 117.5],
    [118.5, 118.5, 116.5, 116.5],
    [116.5, 122, 116, 121.5],
  ],
  alt: "Downtrend ending with three red candles that shrink in size, each low higher than the last, the third a tiny candle with no wicks.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 7 },
    { t: "label", at: [6, 115], text: "Shrinking reds", tone: "bull", pos: "below" },
    { t: "level", y: 122, kind: "entry", from: 8 },
    { t: "level", y: 112.5, kind: "stop", from: 5 },
    { t: "level", y: 128, kind: "target", from: 8 },
  ],
};

const uniqueThreeRiver: Diagram = {
  candles: [...DOWN, [126, 127, 117, 118], [120, 121, 112, 119], [117.5, 119, 116.5, 118.5], [118.5, 124, 118, 123.5]],
  alt: "Downtrend with a long red candle, then a red candle that makes a new low but closes back inside the first body, then a small green candle.",
  marks: [
    downLine,
    { t: "focus", from: 5, to: 7 },
    { t: "label", at: [6, 112], text: "New low, rejected", tone: "bull", pos: "below" },
    { t: "level", y: 120, kind: "entry", from: 7 },
    { t: "level", y: 111.5, kind: "stop", from: 6 },
    { t: "level", y: 128, kind: "target", from: 7 },
  ],
};

const identicalCrows: Diagram = {
  candles: [...UP, [130, 130.5, 124.5, 125], [125, 125.5, 119.5, 120], [120, 120.5, 114.5, 115]],
  alt: "Uptrend, then three long red candles in a row, each opening exactly at the previous candle's close.",
  marks: [
    upLine,
    { t: "focus", from: 5, to: 7 },
    { t: "label", at: [5, 130.5], text: "Each opens at the last close", tone: "bear" },
    { t: "level", y: 115, kind: "entry", from: 7 },
    { t: "level", y: 131, kind: "stop", from: 5 },
    { t: "level", y: 103, kind: "target", from: 7 },
  ],
};

const advanceBlock: Diagram = {
  candles: [
    ...UP,
    [130, 137, 129.5, 136.5],
    [135, 141, 134.5, 139],
    [138.5, 143, 138, 139.5],
    [139.5, 140, 134, 134.5],
  ],
  alt: "Uptrend, then three green candles whose bodies shrink while their upper wicks grow, then a red candle.",
  marks: [
    upLine,
    { t: "focus", from: 5, to: 7 },
    { t: "label", at: [7, 143], text: "Smaller bodies, longer wicks", tone: "bear" },
    { t: "level", y: 135, kind: "entry", from: 8 },
    { t: "level", y: 143.5, kind: "stop", from: 7 },
    { t: "level", y: 126, kind: "target", from: 8 },
  ],
};

const deliberation: Diagram = {
  candles: [
    ...UP,
    [130, 136.5, 129.5, 136],
    [136, 142.5, 135.5, 142],
    [142.5, 144, 142, 143.2],
    [143, 143.5, 137, 137.5],
  ],
  alt: "Uptrend, then two long green candles followed by a small green candle at the top, then a red candle.",
  marks: [
    upLine,
    { t: "focus", from: 5, to: 7 },
    { t: "label", at: [7, 144], text: "Small third candle", tone: "bear" },
    { t: "level", y: 138, kind: "entry", from: 8 },
    { t: "level", y: 144.5, kind: "stop", from: 7 },
    { t: "level", y: 130, kind: "target", from: 8 },
  ],
};

const upsideGapTwoCrows: Diagram = {
  candles: [
    ...UP,
    [130, 138, 129.5, 137.5],
    [140, 141.5, 139, 139.5],
    [140.5, 142, 138, 138.5],
    [138.5, 139, 133, 133.5],
  ],
  alt: "Uptrend with a long green candle, then a small red candle that gaps up, then a larger red candle that engulfs it but still closes above the green candle.",
  marks: [
    upLine,
    { t: "focus", from: 5, to: 7 },
    { t: "label", at: [6.5, 142], text: "Two crows", tone: "bear" },
    { t: "level", y: 137, kind: "entry", from: 8 },
    { t: "level", y: 142.5, kind: "stop", from: 7 },
    { t: "level", y: 127, kind: "target", from: 8 },
  ],
};

const twoCrows: Diagram = {
  candles: [
    ...UP,
    [130, 138, 129.5, 137.5],
    [140, 141.5, 139, 139.5],
    [139.8, 140.2, 133, 133.5],
    [133.5, 134, 128.5, 129],
  ],
  alt: "Uptrend with a long green candle, a small red candle that gaps up, then a second red candle that opens inside it and closes deep inside the green body.",
  marks: [
    upLine,
    { t: "focus", from: 5, to: 7 },
    { t: "label", at: [7, 133], text: "Closes into the green", tone: "bear", pos: "below" },
    { t: "level", y: 133.5, kind: "entry", from: 7 },
    { t: "level", y: 142, kind: "stop", from: 6 },
    { t: "level", y: 126, kind: "target", from: 7 },
  ],
};

const tasukiGap = twins(
  {
    candles: [
      ...UP,
      [130, 134, 129.5, 133.5],
      [136.5, 141, 136, 140.5],
      [139.5, 140, 134.5, 135],
      [135, 143, 134.5, 142.5],
    ],
    alt: "Uptrend with a green candle, a second green candle that gaps up, then a red candle that dips into the gap without closing it.",
    marks: [
      upLine,
      { t: "focus", from: 5, to: 7 },
      { t: "zone", x1: 5, x2: 8, y1: 134, y2: 136, tone: "bull" },
      { t: "label", at: [7, 134.5], text: "Gap stays open", tone: "bull", pos: "below" },
      { t: "level", y: 135.5, kind: "entry", from: 7 },
      { t: "level", y: 133, kind: "stop", from: 7 },
      { t: "level", y: 146, kind: "target", from: 7 },
    ],
  },
  {},
  "Downtrend with a red candle, a second red candle that gaps down, then a green candle that rises into the gap without closing it.",
);

const sideBySide: Diagram = {
  candles: [
    ...UP,
    [130, 135, 129.5, 134.5],
    [137, 141, 136.5, 140.5],
    [137.2, 141.2, 136.8, 140.6],
    [140.6, 145, 140, 144.5],
  ],
  alt: "Uptrend with a green candle, then a gap up followed by two green candles of similar size that open at about the same price.",
  marks: [
    upLine,
    { t: "focus", from: 6, to: 7 },
    { t: "label", at: [6.5, 141.2], text: "Side by side", tone: "bull" },
    { t: "level", y: 141, kind: "entry", from: 7 },
    { t: "level", y: 134.5, kind: "stop", from: 5 },
    { t: "level", y: 150, kind: "target", from: 7 },
  ],
};

const sideBySideDown: Diagram = {
  candles: [
    ...DOWN,
    [125, 125.5, 120, 120.5],
    [115, 119, 114.5, 118.5],
    [115.2, 119.2, 114.8, 118.4],
    [118.4, 118.8, 111, 111.5],
  ],
  alt: "Downtrend with a red candle, then a gap down followed by two green candles of similar size that open at about the same price, then a lower red candle.",
  marks: [
    downLine,
    { t: "focus", from: 6, to: 7 },
    { t: "label", at: [6.5, 114.5], text: "Two greens below a gap", tone: "bear", pos: "below" },
    { t: "level", y: 114.5, kind: "entry", from: 7 },
    { t: "level", y: 120.5, kind: "stop", from: 5 },
    { t: "level", y: 106, kind: "target", from: 7 },
  ],
};

const gapThreeMethods = twins(
  {
    candles: [
      ...UP,
      [130, 135, 129.5, 134.5],
      [136.5, 141, 136, 140.5],
      [139.5, 140, 132.5, 133],
      [133, 142, 132.5, 141.5],
    ],
    alt: "Uptrend with two green candles separated by a gap up, then a red candle that opens inside the second and closes inside the first, filling the gap.",
    marks: [
      upLine,
      { t: "focus", from: 5, to: 7 },
      { t: "label", at: [7, 132.5], text: "Fills the gap", tone: "bear", pos: "below" },
      { t: "level", y: 133.5, kind: "entry", from: 7 },
      { t: "level", y: 129, kind: "stop", from: 5 },
      { t: "level", y: 146, kind: "target", from: 7 },
    ],
  },
  {},
  "Downtrend with two red candles separated by a gap down, then a green candle that opens inside the second and closes inside the first, filling the gap.",
);

const stickSandwich = twins(
  {
    candles: [
      ...DOWN,
      [126, 127, 119, 120],
      [120.5, 125, 120, 124.5],
      [125, 125.5, 119.5, 120],
      [120, 126, 119.5, 125.5],
    ],
    alt: "Downtrend with a red candle, a green candle, then another red candle that closes at exactly the first red candle's close.",
    marks: [
      downLine,
      { t: "focus", from: 5, to: 7 },
      { t: "line", from: [4.6, 120], to: [7.4, 120], tone: "muted", dash: true },
      { t: "label", at: [7, 119.5], text: "Equal closes", tone: "bull", pos: "below" },
      { t: "level", y: 126, kind: "entry", from: 8 },
      { t: "level", y: 118.5, kind: "stop", from: 7 },
      { t: "level", y: 133, kind: "target", from: 8 },
    ],
  },
  {},
  "Uptrend with a green candle, a red candle, then another green candle that closes at exactly the first green candle's close.",
);

const squeezeAlert = twins(
  {
    candles: [...DOWN, [125, 127, 117, 118], [119, 124, 118, 123], [122, 123, 119.5, 121], [121, 128.5, 120.5, 128]],
    alt: "After a fall, three candles in which each candle's range sits inside the previous one, narrowing like a funnel, then a breakout upward.",
    marks: [
      downLine,
      { t: "focus", from: 5, to: 7 },
      { t: "label", at: [6, 117.5], text: "Each inside the last", tone: "acc", pos: "below" },
      { t: "level", y: 124.5, kind: "entry", from: 7 },
      { t: "level", y: 119, kind: "stop", from: 7 },
      { t: "level", y: 131, kind: "target", from: 7 },
    ],
  },
  {},
  "After a rise, three candles in which each candle's range sits inside the previous one, narrowing like a funnel, then a breakdown.",
);

export const MORE_TRIPLES: Pattern[] = [
  {
    slug: "three-outside-up",
    name: "Three Outside Up",
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 3,
    summary: "A bullish engulfing pattern confirmed by a third green candle that closes higher.",
    identify: [
      "Appears after a decline.",
      "Candles 1 and 2: a bullish engulfing pattern (a green body covering the red one).",
      "Candle 3: a green candle that closes above candle 2's close.",
    ],
    psychology: [
      "The engulfing candle shows buyers taking over.",
      "The third candle shows they kept control the next session.",
    ],
    confirmation: ["Candle 3 closes clearly higher, not just a tick above.", "It forms at support."],
    trade: {
      entry: "On candle 3's close, or above its high.",
      stopLoss: "Below the engulfing candle's low.",
      target: "The nearest resistance or swing high.",
    },
    invalidation: [
      "A close below candle 2's low.",
      "Mistake: entering late after a long candle 3, which leaves a wide stop.",
    ],
    related: ["bullish-engulfing", "three-inside-up", "three-outside-down"],
    diagram: threeOutsideUp,
  },
  {
    slug: "three-outside-down",
    name: "Three Outside Down",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 3,
    summary: "A bearish engulfing pattern confirmed by a third red candle that closes lower.",
    identify: [
      "Appears after a rise.",
      "Candles 1 and 2: a bearish engulfing pattern (a red body covering the green one).",
      "Candle 3: a red candle that closes below candle 2's close.",
    ],
    psychology: ["The engulfing candle shows sellers taking over.", "The third candle shows they kept control."],
    confirmation: ["Candle 3 closes clearly lower.", "It forms at resistance."],
    trade: {
      entry: "On candle 3's close, or below its low.",
      stopLoss: "Above the engulfing candle's high.",
      target: "The nearest support or swing low.",
    },
    invalidation: [
      "A close above candle 2's high.",
      "Mistake: shorting after a very long candle 3, far from the stop.",
    ],
    related: ["bearish-engulfing", "three-inside-down", "three-outside-up"],
    diagram: threeOutsideDown,
  },
  {
    slug: "abandoned-baby",
    name: "Abandoned Baby",
    aka: ["Bullish abandoned baby", "Bearish abandoned baby"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "reversal",
    candles: 3,
    summary: "A rare, strong reversal: a doji stranded between two gaps, wicks included, like an island of one candle.",
    identify: [
      "Bullish: a long red candle, a doji that gaps below it, then a green candle that gaps above the doji.",
      "The gaps are complete: the doji's wicks do not overlap either neighbour's wicks.",
      "Bearish: the mirror image at the top of an uptrend.",
    ],
    psychology: [
      "The first gap is the last burst of the trend.",
      "The doji shows it stalled; the second gap shows the other side taking over decisively.",
    ],
    confirmation: ["Both gaps are real, with no overlap at all.", "The third candle is strong."],
    trade: {
      entry: "On the third candle's close.",
      stopLoss: "Beyond the doji's extreme.",
      target: "The nearest swing in the new direction.",
    },
    invalidation: [
      "Price fills the second gap and returns to the doji.",
      "Mistake: calling a morning doji star an abandoned baby. The wicks must not overlap.",
    ],
    related: ["morning-doji-star", "evening-doji-star", "island-reversal"],
    ...abandonedBaby,
  },
  {
    slug: "tri-star",
    name: "Tri-Star",
    aka: ["Bullish tri-star", "Bearish tri-star"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "reversal",
    candles: 3,
    summary:
      "Three dojis in a row, the middle one gapping beyond the others: extreme indecision at the end of a trend.",
    identify: [
      "Three consecutive dojis after a clear trend.",
      "Bullish: the middle doji gaps below the first and third.",
      "Bearish: the middle doji gaps above the first and third.",
    ],
    psychology: [
      "Three sessions with no winner after a trend show momentum has drained away.",
      "The gap of the middle doji is the trend's last attempt.",
    ],
    confirmation: ["The next candle closes beyond the third doji's range in the new direction."],
    trade: {
      entry: "Beyond the third doji's high (bullish) or low (bearish).",
      stopLoss: "Beyond the middle doji's extreme.",
      target: "The nearest swing in the new direction.",
    },
    invalidation: [
      "The next candle continues the old trend.",
      "Mistake: using it in illiquid stocks, where dojis appear simply from lack of trading.",
    ],
    related: ["doji", "abandoned-baby", "morning-doji-star"],
    ...triStar,
  },
  {
    slug: "three-stars-in-the-south",
    name: "Three Stars in the South",
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 3,
    summary:
      "Three red candles that keep getting smaller, each low higher than the last: a downtrend running out of force.",
    identify: [
      "Candle 1: a long red candle with a long lower wick.",
      "Candle 2: a smaller red candle whose low stays above candle 1's low.",
      "Candle 3: a small red marubozu (no wicks) inside candle 2's range.",
    ],
    psychology: ["Each session sellers achieve less.", "The rising lows show buyers absorbing the selling."],
    confirmation: ["A green candle closes above candle 3's high, ideally above candle 2's high."],
    trade: {
      entry: "Above candle 2's high once a green candle confirms.",
      stopLoss: "Below candle 1's low.",
      target: "The nearest resistance.",
    },
    invalidation: [
      "A close below candle 1's low.",
      "Mistake: expecting it often. It is rare, and loose matches are less reliable.",
    ],
    related: ["homing-pigeon", "morning-star", "three-black-crows"],
    diagram: threeStarsSouth,
  },
  {
    slug: "unique-three-river-bottom",
    name: "Unique Three River Bottom",
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 3,
    summary:
      "A long red candle, a red hammer-like candle that makes a new low but closes back up, then a small green candle below it.",
    identify: [
      "Candle 1: a long red candle in a downtrend.",
      "Candle 2: a red candle that opens inside candle 1's body, makes a new low and closes back up near the open (a long lower wick).",
      "Candle 3: a small green candle that opens lower and closes below candle 2's close.",
    ],
    psychology: [
      "Candle 2's long wick shows a rejected push lower.",
      "Candle 3's small body shows selling has dried up.",
    ],
    confirmation: ["The next candle closes above candle 2's high."],
    trade: {
      entry: "Above candle 2's high.",
      stopLoss: "Below candle 2's low.",
      target: "The nearest resistance.",
    },
    invalidation: [
      "A close below candle 2's low.",
      "Mistake: forcing the exact definition. It is rare and loose versions are common.",
    ],
    related: ["hammer", "morning-star", "three-stars-in-the-south"],
    diagram: uniqueThreeRiver,
  },
  {
    slug: "identical-three-crows",
    name: "Identical Three Crows",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 3,
    summary:
      "Three long red candles, each opening at the previous close: an even stronger version of three black crows.",
    identify: [
      "Appears after an uptrend.",
      "Three long red candles in a row.",
      "Each opens at, or very near, the previous candle's close. There are no gaps or overlaps.",
    ],
    psychology: ["Sellers hit the market at the open each day and keep pushing.", "Buyers get no relief at all."],
    confirmation: ["Volume rises over the three candles."],
    trade: {
      entry: "On the close of candle 3, or on a weak bounce after it.",
      stopLoss: "Above candle 1's high.",
      target: "The nearest support.",
    },
    invalidation: [
      "A strong green candle that recovers above candle 2's open.",
      "Mistake: shorting after the three candles when price is already far from the stop.",
    ],
    related: ["three-black-crows", "bearish-marubozu", "advance-block"],
    diagram: identicalCrows,
  },
  {
    slug: "advance-block",
    name: "Advance Block",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 3,
    summary:
      "Three rising green candles that get smaller while their upper wicks grow: the rally is running into sellers.",
    identify: [
      "Appears in an uptrend.",
      "Three green candles, each closing higher.",
      "The bodies shrink and the upper wicks get longer.",
    ],
    psychology: [
      "Buyers still win each session, but by less and less.",
      "The growing upper wicks show sellers pushing back from the highs.",
    ],
    confirmation: ["A red candle closes below candle 3's low."],
    trade: {
      entry: "Below candle 3's low, or exit long positions.",
      stopLoss: "Above candle 3's high.",
      target: "The nearest support.",
    },
    invalidation: [
      "A strong green close above candle 3's high.",
      "Mistake: shorting a strong trend on this alone. It is often better as a signal to take profits.",
    ],
    related: ["three-white-soldiers", "deliberation", "shooting-star"],
    diagram: advanceBlock,
  },
  {
    slug: "deliberation",
    name: "Deliberation",
    aka: ["Stalled pattern"],
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 3,
    summary: "Two long green candles followed by a small green one at the top: the uptrend pauses to deliberate.",
    identify: [
      "Appears in an uptrend.",
      "Candles 1 and 2: long green candles, each closing higher.",
      "Candle 3: a small green candle (or spinning top), often gapping slightly above candle 2.",
    ],
    psychology: ["Strong buying suddenly gives way to hesitation.", "Buyers are no longer willing to pay up."],
    confirmation: ["A red candle closes below candle 3's low."],
    trade: {
      entry: "Below candle 3's low, or tighten stops on long positions.",
      stopLoss: "Above candle 3's high.",
      target: "The nearest support.",
    },
    invalidation: [
      "The next candle closes above candle 3's high.",
      "Mistake: reading it as a strong reversal. It is mostly a warning.",
    ],
    related: ["advance-block", "three-white-soldiers", "evening-star"],
    diagram: deliberation,
  },
  {
    slug: "upside-gap-two-crows",
    name: "Upside Gap Two Crows",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 3,
    summary:
      "A long green candle, a small red that gaps up, then a bigger red that engulfs it: two crows perched above the trend.",
    identify: [
      "Candle 1: a long green candle in an uptrend.",
      "Candle 2: a small red candle that gaps up above candle 1's body.",
      "Candle 3: a larger red candle that opens above candle 2 and closes below it, but still above candle 1's close.",
    ],
    psychology: [
      "Buyers gap the price up but cannot hold it, two sessions in a row.",
      "The gap is still open, but the failure to build on it is a warning.",
    ],
    confirmation: ["The next candle closes below candle 1's close, filling the gap."],
    trade: {
      entry: "Below candle 1's close once the gap is filled.",
      stopLoss: "Above candle 3's high.",
      target: "The nearest support.",
    },
    invalidation: ["A close above candle 3's open.", "Mistake: shorting before the gap fills."],
    related: ["two-crows", "evening-star", "bearish-engulfing"],
    diagram: upsideGapTwoCrows,
  },
  {
    slug: "two-crows",
    name: "Two Crows",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 3,
    summary:
      "Like the upside gap two crows, but the second red candle closes deep inside the long green body, filling the gap.",
    identify: [
      "Candle 1: a long green candle in an uptrend.",
      "Candle 2: a red candle that gaps up.",
      "Candle 3: a red candle that opens inside candle 2's body and closes inside candle 1's body.",
    ],
    psychology: [
      "The gap up fails, and sellers erase it in one session.",
      "More bearish than the upside gap two crows because the gap is already filled.",
    ],
    confirmation: ["The next candle continues lower."],
    trade: {
      entry: "On candle 3's close, or below its low.",
      stopLoss: "Above candle 2's high.",
      target: "The nearest support.",
    },
    invalidation: ["A close back above candle 2's open.", "Mistake: trading it without a clear uptrend before it."],
    related: ["upside-gap-two-crows", "dark-cloud-cover", "evening-star"],
    diagram: twoCrows,
  },
  {
    slug: "tasuki-gap",
    name: "Tasuki Gap",
    aka: ["Upside tasuki gap", "Downside tasuki gap"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "continuation",
    candles: 3,
    summary:
      "A gap in the trend's direction, then a counter-candle that dips into the gap but fails to close it: the trend continues.",
    identify: [
      "Upside: in an uptrend, a green candle, a second green candle that gaps up, then a red candle that closes inside the gap.",
      "Downside: in a downtrend, a red candle, a red candle that gaps down, then a green candle that closes inside the gap.",
      "The third candle must not close the gap fully.",
    ],
    psychology: ["The counter-candle is profit-taking.", "The gap holding shows the trend side still defends it."],
    confirmation: ["The next candle moves back in the trend's direction."],
    trade: {
      entry: "On the third candle's close, or as the next candle resumes the trend.",
      stopLoss: "Beyond the far side of the gap.",
      target: "The next swing in the trend's direction.",
    },
    invalidation: [
      "A close that fills the gap completely.",
      "Mistake: assuming every gap must be filled. Here, the unfilled gap is the signal.",
    ],
    related: ["side-by-side-white-lines", "gap-three-methods", "rising-three-methods"],
    ...tasukiGap,
  },
  {
    slug: "side-by-side-white-lines",
    name: "Side-by-Side White Lines",
    aka: ["Upside gap side-by-side white lines", "Downside gap side-by-side white lines"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "continuation",
    candles: 3,
    summary:
      "After a gap in the trend's direction, two green candles of similar size side by side. Usually continuation either way.",
    identify: [
      "Upside version: in an uptrend, a gap up followed by two green candles of similar size with about the same open.",
      "Downside version: in a downtrend, a gap down followed by two similar green candles. Despite being green, it is bearish.",
      "The gap stays open.",
    ],
    psychology: [
      "Upside: buyers hold the gains from the gap two sessions in a row.",
      "Downside: the green candles are weak bounces that cannot fill the gap, so the decline usually resumes.",
    ],
    confirmation: ["The next candle moves away from the gap in the trend's direction."],
    trade: {
      entry: "Upside: above the second green candle. Downside: below the two green candles' lows.",
      stopLoss: "Beyond the far side of the gap.",
      target: "The next swing in the trend's direction.",
    },
    invalidation: [
      "The gap is filled.",
      "Mistake: reading the downside version as bullish because of the green candles.",
    ],
    related: ["tasuki-gap", "gap-three-methods", "rising-three-methods"],
    diagram: sideBySide,
    altDiagram: sideBySideDown,
  },
  {
    slug: "gap-three-methods",
    name: "Gap Three Methods",
    aka: ["Upside gap three methods", "Downside gap three methods"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "continuation",
    candles: 3,
    summary:
      "Two trend candles with a gap between them, then a counter-candle that fills the gap. The trend usually resumes.",
    identify: [
      "Upside: two green candles separated by a gap up, then a red candle that opens inside the second and closes inside the first, filling the gap.",
      "Downside: two red candles separated by a gap down, then a green candle that fills the gap.",
    ],
    psychology: ["The gap fill is a quick shakeout of weak holders.", "Once it is done, the trend side steps back in."],
    confirmation: ["The next candle moves back in the trend's direction."],
    trade: {
      entry: "Near the third candle's close, as the gap is filled.",
      stopLoss: "Beyond the first candle's extreme.",
      target: "The next swing in the trend's direction.",
    },
    invalidation: [
      "Price keeps going beyond the first candle.",
      "Mistake: confusing it with the tasuki gap, where the gap stays open.",
    ],
    related: ["tasuki-gap", "rising-three-methods", "falling-three-methods"],
    ...gapThreeMethods,
  },
  {
    slug: "stick-sandwich",
    name: "Stick Sandwich",
    aka: ["Bullish stick sandwich", "Bearish stick sandwich"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "reversal",
    candles: 3,
    summary:
      "Two candles of one colour with equal closes, sandwiching a candle of the other colour: the equal closes mark support or resistance.",
    identify: [
      "Bullish: in a downtrend, a red candle, a green candle, then a red candle that closes at the first red candle's close.",
      "Bearish: in an uptrend, a green candle, a red candle, then a green candle closing at the first green candle's close.",
    ],
    psychology: [
      "The matching closes show a price the market refuses to close beyond.",
      "The middle candle hints at the other side's strength.",
    ],
    confirmation: ["The next candle closes beyond the middle candle's high (bullish) or low (bearish)."],
    trade: {
      entry: "Beyond the middle candle's extreme.",
      stopLoss: "Beyond the third candle's extreme.",
      target: "The nearest swing in the new direction.",
    },
    invalidation: ["A close beyond the matching closes.", "Mistake: treating it as strong without confirmation."],
    related: ["matching-low", "tweezer-bottom", "tweezer-top"],
    ...stickSandwich,
  },
  {
    slug: "squeeze-alert",
    name: "Squeeze Alert",
    aka: ["Bullish squeeze alert", "Bearish squeeze alert"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "reversal",
    candles: 3,
    summary: "Three candles that each fit inside the one before: volatility is squeezing, and a breakout is near.",
    identify: [
      "Candle 2's range is inside candle 1's; candle 3's range is inside candle 2's.",
      "Bullish: after a decline. Bearish: after a rise.",
      "It is effectively two inside bars in a row.",
    ],
    psychology: [
      "Range compression shows neither side is willing to push.",
      "Compression tends to end with an expansion move.",
    ],
    confirmation: ["A close beyond candle 3's range, ideally in the expected direction."],
    trade: {
      entry: "On the break of candle 3's high (bullish) or low (bearish).",
      stopLoss: "Beyond the other end of candle 3, or of candle 1 for more room.",
      target: "Candle 1's range projected from the breakout.",
    },
    invalidation: [
      "A breakout the other way, which you should respect rather than fight.",
      "Mistake: assuming the direction before the break.",
    ],
    related: ["inside-bar", "hikkake", "bullish-harami"],
    ...squeezeAlert,
  },
];
