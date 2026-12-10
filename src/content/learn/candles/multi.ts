import { DOWN, UP, downLine, twins, upLine } from "@/content/learn/candles/context";
import { mirror } from "@/lib/candles";
import type { Diagram, Pattern } from "@/content/learn/types";

const fakey = twins(
  {
    candles: [
      [120, 123, 119, 122],
      [122, 126, 121.5, 125.5],
      [125.5, 131, 124.5, 130],
      [130, 134, 125, 127],
      [127, 129.5, 126, 128.5],
      [128.5, 129, 123.5, 128],
      [128, 135, 127.5, 134.5],
      [134.5, 138, 134, 137.5],
    ],
    alt: "In an uptrend, a mother bar and an inside bar, then a candle that breaks below both but closes back inside, then a rally above the mother bar.",
    marks: [
      { t: "focus", from: 3, to: 5 },
      { t: "label", at: [3, 134], text: "Mother bar", tone: "acc" },
      { t: "label", at: [5, 123.5], text: "False break", tone: "bull", pos: "below" },
      { t: "line", from: [2.6, 125], to: [5.4, 125], tone: "muted", dash: true },
      { t: "level", y: 129.5, kind: "entry", from: 5 },
      { t: "level", y: 123, kind: "stop", from: 5 },
      { t: "level", y: 138, kind: "target", from: 5 },
    ],
  },
  { "False break": "False break" },
  "In a downtrend, a mother bar and an inside bar, then a candle that breaks above both but closes back inside, then a drop below the mother bar.",
);

const matHold = twins(
  {
    candles: [
      ...UP,
      [130, 138, 129.5, 137.5],
      [139.5, 140, 137.5, 138],
      [138, 138.5, 136, 136.5],
      [136.5, 137, 135, 135.5],
      [135.5, 143, 135, 142.5],
    ],
    alt: "Uptrend with a long green candle, then three small candles that gap up and drift lower while staying in its upper half, then a long green candle to a new high.",
    marks: [
      upLine,
      { t: "focus", from: 5, to: 9 },
      { t: "label", at: [7, 135.5], text: "Holds the upper half", tone: "bull", pos: "below" },
      { t: "level", y: 140.5, kind: "entry", from: 9 },
      { t: "level", y: 134.5, kind: "stop", from: 8 },
      { t: "level", y: 150, kind: "target", from: 9 },
    ],
  },
  {},
  "Downtrend with a long red candle, then three small candles that gap down and drift higher while staying in its lower half, then a long red candle to a new low.",
);

const breakaway = twins(
  {
    candles: [
      ...DOWN,
      [126, 127, 119, 119.5],
      [117, 118, 115, 115.5],
      [115.5, 116, 113, 113.5],
      [113.5, 114.5, 111.5, 112],
      [112, 119, 111.5, 118.5],
    ],
    alt: "Downtrend with a long red candle, a gap down, three more small candles edging lower, then a long green candle that closes back into the gap.",
    marks: [
      downLine,
      { t: "focus", from: 5, to: 9 },
      { t: "label", at: [9, 119], text: "Closes into the gap", tone: "bull" },
      { t: "level", y: 119, kind: "entry", from: 9 },
      { t: "level", y: 111, kind: "stop", from: 8 },
      { t: "level", y: 127, kind: "target", from: 9 },
    ],
  },
  {},
  "Uptrend with a long green candle, a gap up, three more small candles edging higher, then a long red candle that closes back into the gap.",
);

const ladder = twins(
  {
    candles: [
      [150, 151, 144, 145],
      [145, 147, 139, 140],
      [140, 141, 134, 135],
      [135, 136, 129, 130],
      [130, 131, 124, 125],
      [125, 128.5, 121, 122],
      [125.5, 131, 125, 130.5],
      [130.5, 134, 130, 133.5],
    ],
    alt: "Several red candles each closing lower, then a red candle with a long upper wick, then a green candle that opens above that candle's body and rallies.",
    marks: [
      { t: "focus", from: 2, to: 6 },
      { t: "label", at: [5, 128.5], text: "Upper wick", tone: "acc" },
      { t: "label", at: [6, 125], text: "Gaps above the body", tone: "bull", pos: "below" },
      { t: "level", y: 131, kind: "entry", from: 6 },
      { t: "level", y: 120.5, kind: "stop", from: 5 },
      { t: "level", y: 138, kind: "target", from: 6 },
    ],
  },
  { "Gaps above the body": "Gaps below the body", "Upper wick": "Lower wick" },
  "Several green candles each closing higher, then a green candle with a long lower wick, then a red candle that opens below that candle's body and falls.",
);

const concealingBaby: Diagram = {
  candles: [
    [150, 151, 144, 145],
    [145, 147, 139, 140],
    [140, 141, 134, 135],
    [135, 135, 128, 128],
    [128, 128, 121, 121],
    [118, 124, 116.5, 117],
    [125, 125.5, 114, 114.5],
    [114.5, 121, 114, 120.5],
    [120.5, 126, 120, 125.5],
  ],
  alt: "Downtrend with two red marubozus, then a red candle that gaps down with an upper wick reaching into the previous body, then a long red candle that swallows it completely, then a rally.",
  marks: [
    { t: "focus", from: 3, to: 6 },
    { t: "label", at: [5, 124], text: "Baby", tone: "acc" },
    { t: "label", at: [6, 114], text: "Swallows it", tone: "bull", pos: "below" },
    { t: "level", y: 121, kind: "entry", from: 7 },
    { t: "level", y: 113.5, kind: "stop", from: 6 },
    { t: "level", y: 130, kind: "target", from: 7 },
  ],
};

const threeLineStrike = twins(
  {
    candles: [
      ...UP,
      [130, 135, 129.5, 134.5],
      [134.5, 139, 134, 138.5],
      [138.5, 143, 138, 142.5],
      [143, 143.5, 129, 129.5],
      [129.5, 137, 129, 136.5],
      [136.5, 144, 136, 143.5],
    ],
    alt: "Uptrend with three rising green candles, then one long red candle that opens above them and closes below the first one's open, then the rise resumes.",
    marks: [
      upLine,
      { t: "focus", from: 5, to: 8 },
      { t: "label", at: [8, 129], text: "Strike", tone: "bear", pos: "below" },
      { t: "level", y: 136.5, kind: "entry", from: 9 },
      { t: "level", y: 128.5, kind: "stop", from: 8 },
      { t: "level", y: 148, kind: "target", from: 9 },
    ],
  },
  {},
  "Downtrend with three falling red candles, then one long green candle that opens below them and closes above the first one's open, then the decline resumes.",
);

const hikkake = twins(
  {
    candles: [
      [126, 130, 125, 129],
      [129, 134, 128, 133],
      [133, 137, 128, 130],
      [130, 133, 129, 131.5],
      [131, 132, 126.5, 127.5],
      [127.5, 134, 127, 133.5],
      [133.5, 138, 133, 137.5],
    ],
    alt: "A wide candle and an inside bar, then a candle that breaks below the inside bar with a lower high and lower low, then a candle that closes back above the inside bar's high.",
    marks: [
      { t: "focus", from: 2, to: 5 },
      { t: "label", at: [3, 133], text: "Inside bar", tone: "acc" },
      { t: "label", at: [4, 126.5], text: "False break", tone: "bull", pos: "below" },
      { t: "line", from: [2.6, 133], to: [5.4, 133], tone: "muted", dash: true },
      { t: "level", y: 133.5, kind: "entry", from: 5 },
      { t: "level", y: 126, kind: "stop", from: 4 },
      { t: "level", y: 140, kind: "target", from: 5 },
    ],
  },
  {},
  "A wide candle and an inside bar, then a candle that breaks above the inside bar with a higher high and higher low, then a candle that closes back below the inside bar's low.",
);

const tower = twins(
  {
    candles: [
      [150, 151, 144, 145],
      [145, 147, 139, 140],
      [140, 141, 129, 130],
      [130, 131.5, 128, 129.5],
      [129.5, 131, 128.5, 130.5],
      [130.5, 131.5, 129, 129.8],
      [129.8, 131, 128.8, 130.8],
      [131, 142, 130.5, 141.5],
      [141.5, 144, 140.5, 143.5],
    ],
    alt: "Downtrend ending with a tall red candle, a few small candles at the low, then a tall green candle: two towers on either side of a flat base.",
    marks: [
      { t: "focus", from: 2, to: 7 },
      { t: "label", at: [2, 129], text: "Tall red", tone: "bear", pos: "below" },
      { t: "label", at: [5, 128.5], text: "Base", tone: "acc", pos: "below" },
      { t: "label", at: [7, 142], text: "Tall green", tone: "bull" },
      { t: "level", y: 141.5, kind: "entry", from: 7 },
      { t: "level", y: 127.5, kind: "stop", from: 4 },
      { t: "level", y: 152, kind: "target", from: 7 },
    ],
  },
  { "Tall red": "Tall green", "Tall green": "Tall red" },
  "Uptrend ending with a tall green candle, a few small candles at the high, then a tall red candle: two towers on either side of a flat top.",
);

const fryPan: Diagram = {
  candles: [
    [130, 131, 127, 128],
    [128, 129, 125, 125.5],
    [125.5, 126.5, 123, 123.5],
    [123.5, 124.5, 122, 122.5],
    [122.5, 123.5, 121.5, 123],
    [123, 124.5, 122.5, 124],
    [124, 126, 123.5, 125.5],
    [125.5, 128, 125, 127.5],
    [129.5, 133, 129, 132.5],
    [132.5, 136, 132, 135.5],
  ],
  alt: "Small candles form a slow, rounded bottom like the base of a pan, then a candle gaps up above them.",
  marks: [
    { t: "focus", from: 0, to: 8 },
    { t: "label", at: [4, 121.5], text: "Rounded base", tone: "acc", pos: "below" },
    { t: "label", at: [8, 133], text: "Gap up", tone: "bull" },
    { t: "level", y: 132.5, kind: "entry", from: 8 },
    { t: "level", y: 121, kind: "stop", from: 4 },
    { t: "level", y: 140, kind: "target", from: 8 },
  ],
};

const dumplingTop = mirror(
  fryPan,
  258,
  { "Rounded base": "Rounded top", "Gap up": "Gap down" },
  "Small candles form a slow, rounded top like a dumpling, then a candle gaps down below them.",
);

export const MULTI: Pattern[] = [
  {
    slug: "fakey",
    name: "Fakey",
    aka: ["Inside bar false breakout", "Fakey pattern"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "reversal",
    candles: 3,
    summary:
      "An inside bar setup whose breakout fails: price breaks out, closes back inside, and then runs the other way.",
    identify: [
      "A mother bar, then an inside bar.",
      "A candle breaks beyond the inside bar (often the mother bar too), then closes back inside the mother bar's range.",
      "Bullish fakey: the false break is to the downside. Bearish: to the upside.",
    ],
    psychology: [
      "Breakout traders jump in on the first break.",
      "When price snaps back, they are trapped, and their exits drive the move the other way.",
    ],
    confirmation: [
      "The false-break candle closes back inside the mother bar, often with a long wick.",
      "It forms in line with the higher-timeframe trend.",
    ],
    trade: {
      entry: "Beyond the false-break candle's high (bullish) or low (bearish).",
      stopLoss: "Beyond the false break's extreme.",
      target: "The opposite end of the mother bar, then the next swing.",
    },
    invalidation: [
      "Price closes beyond the false break's extreme.",
      "Mistake: entering before the false-break candle closes.",
    ],
    related: ["inside-bar", "hikkake", "swing-failure-pattern"],
    ...fakey,
  },
  {
    slug: "mat-hold",
    name: "Mat Hold",
    aka: ["Bullish mat hold", "Bearish mat hold"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "continuation",
    candles: 5,
    summary:
      "A long trend candle, a gap, three small pullback candles that hold in its upper half, then a strong continuation candle.",
    identify: [
      "Bullish: a long green candle, then a small candle that gaps up.",
      "Two or three small candles drift lower but stay above the first candle's midpoint.",
      "A long green candle closes at a new high.",
      "Bearish: the mirror image in a downtrend.",
    ],
    psychology: [
      "The pullback is shallow and orderly: profit-taking, not reversal.",
      "Buyers return in force with the fifth candle.",
    ],
    confirmation: ["The last candle closes beyond the high of the whole pattern."],
    trade: {
      entry: "On the close of the last candle, or above its high.",
      stopLoss: "Below the low of the pullback candles.",
      target: "The first candle's length projected from the breakout.",
    },
    invalidation: [
      "The pullback drops below the first candle's midpoint.",
      "Mistake: confusing it with rising three methods, which has no gap and a deeper pullback.",
    ],
    related: ["rising-three-methods", "falling-three-methods", "bull-flag"],
    ...matHold,
  },
  {
    slug: "breakaway",
    name: "Breakaway",
    aka: ["Bullish breakaway", "Bearish breakaway"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "reversal",
    candles: 5,
    summary:
      "A five-candle reversal: a gap in the trend's direction, a few weak candles, then a long candle that closes back into the gap.",
    identify: [
      "Bullish: a long red candle, then a red candle that gaps down.",
      "Two more small candles continue slightly lower.",
      "A long green candle closes inside the gap between candles 1 and 2.",
      "Bearish: the mirror image at the top.",
    ],
    psychology: [
      "The gap and weak follow-through show the trend running out of buyers (or sellers).",
      "The long fifth candle erases most of the move in one go.",
    ],
    confirmation: ["The next candle continues in the new direction."],
    trade: {
      entry: "On the close of candle 5.",
      stopLoss: "Beyond the lowest low (bullish) or highest high (bearish) of the pattern.",
      target: "The start of the pattern, then the next swing.",
    },
    invalidation: [
      "Price closes beyond the pattern's extreme.",
      "Mistake: expecting the exact five-candle shape. It is rare in its textbook form.",
    ],
    related: ["morning-star", "island-reversal", "three-outside-up"],
    ...breakaway,
  },
  {
    slug: "ladder",
    name: "Ladder Pattern",
    aka: ["Ladder bottom", "Ladder top"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "reversal",
    candles: 5,
    summary:
      "Three falling candles, a fourth with a long wick against the trend, then a candle that gaps the other way: the ladder's last rung.",
    identify: [
      "Ladder bottom: three red candles, each closing lower.",
      "Candle 4: a red candle with a noticeable upper wick, a first sign of buying.",
      "Candle 5: a green candle that opens above candle 4's body and closes higher.",
      "Ladder top: the mirror image after green candles.",
    ],
    psychology: [
      "Selling looks relentless, but candle 4's upper wick shows buyers testing.",
      "The gap up on candle 5 catches sellers off guard.",
    ],
    confirmation: ["Candle 5 closes above candle 4's high."],
    trade: {
      entry: "On candle 5's close.",
      stopLoss: "Below candle 4's low.",
      target: "The nearest resistance or the start of the ladder.",
    },
    invalidation: [
      "A close below candle 4's low.",
      "Mistake: trading candle 4's wick alone. Wait for the gap and close of candle 5.",
    ],
    related: ["three-black-crows", "three-white-soldiers", "inverted-hammer"],
    ...ladder,
  },
  {
    slug: "concealing-baby-swallow",
    name: "Concealing Baby Swallow",
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 4,
    summary:
      "Four red candles where the last swallows a gapped-down 'baby' completely: a rare sign that selling has peaked.",
    identify: [
      "Candles 1 and 2: red marubozus (no wicks) in a downtrend.",
      "Candle 3: a red candle that gaps down, with an upper wick reaching into candle 2's body.",
      "Candle 4: a long red candle that engulfs candle 3 entirely, wick included.",
    ],
    psychology: [
      "Candle 3's upper wick shows buying appearing.",
      "Candle 4 looks bearish, but it often marks the final capitulation.",
    ],
    confirmation: ["Essential: a green candle closes above candle 4's midpoint."],
    trade: {
      entry: "After a green confirmation candle.",
      stopLoss: "Below candle 4's low.",
      target: "The nearest resistance.",
    },
    invalidation: [
      "No confirmation: the downtrend simply continues.",
      "Mistake: buying all-red patterns without waiting for a green candle.",
    ],
    related: ["three-black-crows", "bullish-engulfing", "last-engulfing"],
    diagram: concealingBaby,
  },
  {
    slug: "three-line-strike",
    name: "Three-Line Strike",
    aka: ["Bullish three-line strike", "Bearish three-line strike"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "continuation",
    candles: 4,
    summary:
      "Three trend candles followed by one long counter-candle that wipes them all out. Traditionally a continuation signal.",
    identify: [
      "Bullish (traditional): three rising green candles, then a long red candle that opens above the third and closes below the first one's open.",
      "Bearish: three falling red candles, then a long green candle that closes above the first one's open.",
      "The fourth candle erases the three before it.",
    ],
    psychology: [
      "The strike is a sharp profit-taking flush.",
      "Traditionally the trend resumes after it; in practice it can also start a reversal, so wait for the next candle.",
    ],
    confirmation: ["The candle after the strike moves back in the original trend's direction."],
    trade: {
      entry: "When the next candle closes back in the trend's direction.",
      stopLoss: "Beyond the strike candle's extreme.",
      target: "The high (or low) of the three-candle run, then beyond.",
    },
    invalidation: [
      "The candle after the strike continues in the strike's direction: treat it as a reversal instead.",
      "Mistake: assuming one fixed meaning. Studies disagree on its direction, so let the next candle decide.",
    ],
    related: ["three-white-soldiers", "three-black-crows", "bearish-engulfing"],
    ...threeLineStrike,
  },
  {
    slug: "hikkake",
    name: "Hikkake",
    aka: ["Bullish hikkake", "Bearish hikkake", "Modified hikkake", "Inside bar fakeout"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "reversal",
    candles: 4,
    summary:
      "An inside bar, a false breakout with a lower high and lower low, then a reversal back through the inside bar within a few candles.",
    identify: [
      "An inside bar forms inside the previous candle.",
      "Bullish: the next candle makes a lower high and a lower low, breaking down.",
      "Within three candles, price closes back above the inside bar's high.",
      "Modified hikkake: the inside bar closes near its own low (bullish case), making the trap clearer.",
    ],
    psychology: [
      "The breakdown traps traders who sold the inside-bar break.",
      "When price recovers above the inside bar, they are forced to buy back.",
    ],
    confirmation: [
      "The reversal happens within about three candles of the false break.",
      "A close, not just a wick, beyond the inside bar.",
    ],
    trade: {
      entry: "Above the inside bar's high (bullish) or below its low (bearish).",
      stopLoss: "Beyond the false break's extreme.",
      target: "The next swing, or twice the risk.",
    },
    invalidation: [
      "No reversal within a few candles: the original break was real.",
      "Mistake: trading it in strongly trending markets against the trend.",
    ],
    related: ["inside-bar", "fakey", "squeeze-alert"],
    ...hikkake,
  },
  {
    slug: "tower",
    name: "Tower Top and Bottom",
    aka: ["Tower bottom", "Tower top"],
    category: "candlestick-patterns",
    bias: "both",
    kind: "reversal",
    candles: 5,
    summary:
      "A tall candle, a short base of small candles, then a tall candle the other way: two towers framing a flat turn.",
    identify: [
      "Tower bottom: a tall red candle ends a decline.",
      "Several small candles move sideways at the low.",
      "A tall green candle rises out of the base.",
      "Tower top: tall green, small candles at the high, then tall red.",
    ],
    psychology: [
      "The small candles show the trend's push dying out.",
      "The tall candle on the far side shows the other side taking over decisively.",
    ],
    confirmation: ["The second tower is about as tall as the first.", "It closes beyond the base."],
    trade: {
      entry: "On the close of the second tower.",
      stopLoss: "Beyond the base.",
      target: "The height of the towers projected from the base.",
    },
    invalidation: [
      "Price returns into the base and breaks the other side.",
      "Mistake: trading the first tall candle as a signal. It is still the old trend.",
    ],
    related: ["rounding-bottom", "fry-pan-bottom", "morning-star"],
    ...tower,
  },
  {
    slug: "fry-pan-bottom",
    name: "Fry Pan Bottom",
    aka: ["Frying pan bottom"],
    category: "candlestick-patterns",
    bias: "bullish",
    kind: "reversal",
    candles: 10,
    summary:
      "A slow, rounded bottom of small candles, finished by a gap up out of the base: a small rounding bottom with a gap.",
    identify: [
      "A decline slows into a rounded, bowl-shaped bottom of small candles.",
      "Price drifts gently higher on the right side of the bowl.",
      "A gap up (a window) completes the pattern.",
    ],
    psychology: [
      "Selling dries up gradually rather than in one capitulation.",
      "The gap up shows buyers suddenly in a hurry.",
    ],
    confirmation: ["The gap stays open for the next few candles."],
    trade: {
      entry: "On the gap-up candle, or on a small pullback that leaves the gap open.",
      stopLoss: "Below the gap or, for a wider stop, below the bowl's low.",
      target: "The start of the decline before the bowl.",
    },
    invalidation: [
      "The gap fills and price returns into the bowl.",
      "Mistake: buying the bowl before the gap. The gap is what completes the pattern.",
    ],
    related: ["dumpling-top", "rounding-bottom", "tower"],
    diagram: fryPan,
  },
  {
    slug: "dumpling-top",
    name: "Dumpling Top",
    category: "candlestick-patterns",
    bias: "bearish",
    kind: "reversal",
    candles: 10,
    summary:
      "A slow, rounded top of small candles, finished by a gap down below it: the bearish mirror of the fry pan bottom.",
    identify: [
      "A rise slows into a rounded, dome-shaped top of small candles.",
      "Price drifts gently lower on the right side of the dome.",
      "A gap down (a window) completes the pattern.",
    ],
    psychology: ["Buying fades gradually rather than collapsing.", "The gap down shows sellers suddenly in control."],
    confirmation: ["The gap stays open for the next few candles."],
    trade: {
      entry: "On the gap-down candle, or on a small bounce that leaves the gap open.",
      stopLoss: "Above the gap or above the dome's high.",
      target: "The start of the rise before the dome.",
    },
    invalidation: ["The gap fills and price returns into the dome.", "Mistake: shorting the dome before the gap."],
    related: ["fry-pan-bottom", "rounding-top", "tower"],
    diagram: dumplingTop,
  },
];
