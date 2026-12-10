import { pair, pathChart, pathPair } from "@/lib/candles";
import type { Pattern } from "@/content/learn/types";

/* ---------- V-shaped reversal ---------- */

const vShape = pathPair(
  [
    [0, 150],
    [3, 153],
    [6, 138],
    [8, 142],
    [13, 104],
    [16, 120],
    [18, 116],
    [24, 146],
    [26, 150],
  ],
  [
    { t: "label", at: [13, 104], text: "V low", tone: "acc", pos: "below" },
    { t: "label", at: [18, 116], text: "Higher low", tone: "bull", pos: "below" },
    { t: "line", from: [8, 142], to: [26, 142], tone: "muted", dash: true, label: "Last lower high", labelAt: "start" },
    { t: "level", y: 121, kind: "entry", from: 18 },
    { t: "level", y: 103, kind: "stop", from: 13 },
    { t: "level", y: 150, kind: "target", from: 18 },
  ],
  "A steep fall ends in a single sharp low, and price rallies just as steeply, with only a shallow higher low on the way back up.",
  {
    axis: 254,
    rename: { "V low": "V top", "Higher low": "Lower high", "Last lower high": "Last higher low" },
    alt: "A steep rise ends in a single sharp high, and price falls just as steeply, with only a shallow lower high on the way back down.",
  },
  { seed: 201, vol: 1.6 },
);

/* ---------- Diamond ---------- */

const diamond = pathPair(
  [
    [0, 150],
    [5, 126],
    [7, 131],
    [10, 121],
    [13, 140],
    [17, 112],
    [21, 134],
    [24, 119],
    [27, 130],
    [29, 124],
    [33, 138],
    [35, 135],
    [42, 156],
  ],
  [
    { t: "line", from: [7, 131], to: [13, 140], tone: "acc" },
    { t: "line", from: [13, 140], to: [30, 128], tone: "acc" },
    { t: "line", from: [10, 121], to: [17, 112], tone: "acc" },
    { t: "line", from: [17, 112], to: [30, 125], tone: "acc" },
    { t: "label", at: [13, 140], text: "Widening", tone: "acc" },
    { t: "label", at: [27, 130], text: "Narrowing", tone: "acc" },
    { t: "arrow", from: [15, 112.5], to: [15, 139.5], tone: "muted", label: "Height" },
    { t: "arrow", from: [38, 128.5], to: [38, 155.5], tone: "bull", label: "Height" },
    { t: "level", y: 130, kind: "entry", from: 31 },
    { t: "level", y: 123, kind: "stop", from: 29 },
    { t: "level", y: 156, kind: "target", from: 31 },
  ],
  "After a fall, swings first widen and then narrow, drawing a diamond. Price closes above the upper-right edge and rises by the diamond's height.",
  {
    axis: 262,
    alt: "After a rise, swings first widen and then narrow, drawing a diamond. Price closes below the lower-right edge and falls by the diamond's height.",
  },
  { seed: 205, vol: 1.3 },
);

/* ---------- Island reversal ---------- */

const island = pair(
  {
    candles: [
      [150, 151, 144, 145],
      [145, 147, 139, 140],
      [140, 141, 134, 135],
      [135, 136, 130, 131],
      [126, 127.5, 123, 124],
      [124, 126, 121, 125],
      [125, 127, 122, 123.5],
      [123.5, 126.5, 122.5, 126],
      [131, 136, 129.5, 135.5],
      [135.5, 139, 134.5, 138.5],
      [138.5, 143, 137.5, 142],
    ],
    alt: "A falling market gaps down, trades for a few candles in an isolated cluster, then gaps up above it, leaving the cluster cut off by two gaps at about the same price.",
    marks: [
      { t: "focus", from: 4, to: 7 },
      { t: "line", from: [3, 129.5], to: [8.4, 129.5], tone: "muted", dash: true },
      { t: "label", at: [5.5, 121], text: "Island", tone: "acc", pos: "below" },
      { t: "label", at: [8, 136], text: "Gap up", tone: "bull" },
      { t: "level", y: 135.5, kind: "entry", from: 8 },
      { t: "level", y: 120.5, kind: "stop", from: 4 },
      { t: "level", y: 150, kind: "target", from: 8 },
    ],
  },
  {
    axis: 270,
    rename: { "Gap up": "Gap down" },
    alt: "A rising market gaps up, trades for a few candles in an isolated cluster, then gaps down below it, leaving the cluster cut off by two gaps at about the same price.",
  },
);

/* ---------- Adam and Eve ---------- */

const adamEve = pathPair(
  [
    [0, 150],
    [4, 136],
    [6, 140],
    [8, 112],
    [10, 130],
    [13, 134],
    [16, 124],
    [19, 114],
    [22, 113],
    [25, 116],
    [28, 128],
    [31, 138],
    [33, 135],
    [42, 158],
  ],
  [
    { t: "label", at: [8, 112], text: "Adam", tone: "acc", pos: "below" },
    { t: "label", at: [22, 113], text: "Eve", tone: "acc", pos: "below" },
    { t: "line", from: [11, 134], to: [36, 134], tone: "acc", label: "Neckline" },
    { t: "arrow", from: [36, 134.5], to: [36, 155.5], tone: "bull", label: "Height" },
    { t: "level", y: 136, kind: "entry", from: 31 },
    { t: "level", y: 111, kind: "stop", from: 22 },
    { t: "level", y: 156, kind: "target", from: 31 },
  ],
  "A double bottom whose first low (Adam) is a sharp, narrow spike and whose second low (Eve) is wide and rounded. Price breaks above the neckline between them.",
  {
    axis: 262,
    alt: "A double top whose first high (Adam) is a sharp, narrow spike and whose second high (Eve) is wide and rounded. Price breaks below the neckline between them.",
  },
  { seed: 209, vol: 1.4 },
);

/* ---------- Bump and run reversal ---------- */

const bumpRun = pathPair(
  [
    [0, 150],
    [3, 149],
    [6, 146],
    [9, 144],
    [12, 141],
    [14, 140],
    [18, 128],
    [22, 108],
    [25, 116],
    [27, 111],
    [31, 127],
    [33, 124],
    [40, 146],
  ],
  [
    { t: "line", from: [0, 154], to: [34, 120], tone: "acc", label: "Lead-in trendline", labelAt: "start" },
    { t: "label", at: [22, 108], text: "Bump", tone: "bear", pos: "below" },
    { t: "label", at: [40, 146], text: "Run", tone: "bull" },
    { t: "level", y: 127, kind: "entry", from: 31 },
    { t: "level", y: 110, kind: "stop", from: 27 },
    { t: "level", y: 141, kind: "target", from: 31 },
  ],
  "A gentle decline along a trendline (lead-in), then a steep plunge far below it (bump). Price climbs back, closes above the trendline and runs higher.",
  {
    axis: 260,
    alt: "A gentle rise along a trendline (lead-in), then a steep surge far above it (bump). Price falls back, closes below the trendline and runs lower.",
  },
  { seed: 213, vol: 1.2 },
);

/* ---------- Quasimodo ---------- */

const quasimodo = pathPair(
  [
    [0, 140],
    [4, 124],
    [8, 136],
    [13, 112],
    [18, 142],
    [23, 124],
    [30, 150],
  ],
  [
    { t: "label", at: [4, 124], text: "L", tone: "acc", pos: "below" },
    { t: "label", at: [8, 136], text: "H", tone: "acc" },
    { t: "label", at: [13, 112], text: "LL", tone: "bear", pos: "below" },
    { t: "label", at: [18, 142], text: "HH", tone: "bull" },
    { t: "line", from: [4, 124], to: [26, 124], tone: "bull", dash: true, label: "QM level", labelPos: "below" },
    { t: "line", from: [8, 136], to: [16.5, 136], tone: "muted", dash: true },
    { t: "level", y: 124.5, kind: "entry", from: 23 },
    { t: "level", y: 111, kind: "stop", from: 13 },
    { t: "level", y: 148, kind: "target", from: 23 },
  ],
  "Price makes a low (L), a high (H) and a lower low (LL), then rallies above H to a higher high (HH). It returns to the level of the first low, the QM level, and turns up.",
  {
    axis: 262,
    rename: { L: "H", H: "L", LL: "HH", HH: "LL" },
    alt: "Price makes a high (H), a low (L) and a higher high (HH), then falls below L to a lower low (LL). It returns to the level of the first high, the QM level, and turns down.",
  },
  { seed: 217, vol: 1.3 },
);

/* ---------- 1-2-3 reversal ---------- */

const oneTwoThree = pathPair(
  [
    [0, 150],
    [3, 146],
    [6, 138],
    [9, 112],
    [13, 128],
    [17, 118],
    [21, 131],
    [23, 129],
    [30, 146],
  ],
  [
    { t: "label", at: [9, 112], text: "1", tone: "acc", pos: "below" },
    { t: "label", at: [13, 128], text: "2", tone: "acc" },
    { t: "label", at: [17, 118], text: "3", tone: "acc", pos: "below" },
    { t: "line", from: [13, 128], to: [23, 128], tone: "bull", dash: true },
    { t: "label", at: [21, 131], text: "Break of 2", tone: "bull" },
    { t: "level", y: 129.5, kind: "entry", from: 20 },
    { t: "level", y: 117, kind: "stop", from: 17 },
    { t: "level", y: 144, kind: "target", from: 20 },
  ],
  "A downtrend makes its lowest low (1), rallies to a high (2), pulls back to a higher low (3), then breaks above point 2.",
  {
    axis: 260,
    alt: "An uptrend makes its highest high (1), falls to a low (2), bounces to a lower high (3), then breaks below point 2.",
  },
  { seed: 221, vol: 1.2 },
);

/* ---------- Swing failure pattern ---------- */

const sfp = pair(
  {
    candles: [
      [140, 141, 134, 135],
      [135, 136, 128, 129],
      [129, 130, 122, 123.5],
      [123.5, 129, 123, 128],
      [128, 133, 127, 132],
      [132, 134, 128.5, 129],
      [129, 130, 125, 126],
      [126, 127, 124, 124.5],
      [124.5, 126.5, 119, 125.5],
      [125.5, 131, 125, 130.5],
      [130.5, 135, 130, 134.5],
      [134.5, 138, 133.5, 137.5],
    ],
    alt: "Price trades below an earlier swing low but closes back above it on the same candle, leaving a long lower wick, then rallies.",
    marks: [
      {
        t: "line",
        from: [2, 122],
        to: [8.5, 122],
        tone: "acc",
        dash: true,
        label: "Swing low",
        labelAt: "start",
        labelPos: "below",
      },
      { t: "label", at: [8, 119], text: "Close back above", tone: "bull", pos: "below" },
      { t: "level", y: 126, kind: "entry", from: 8 },
      { t: "level", y: 118.5, kind: "stop", from: 8 },
      { t: "level", y: 137, kind: "target", from: 8 },
    ],
  },
  {
    axis: 262,
    rename: { "Swing low": "Swing high", "Close back above": "Close back below" },
    alt: "Price trades above an earlier swing high but closes back below it on the same candle, leaving a long upper wick, then falls.",
  },
);

/* ---------- Complex head and shoulders ---------- */

const complexHs = pathPair(
  [
    [0, 152],
    [3, 140],
    [5, 126],
    [8, 138],
    [11, 127],
    [14, 139],
    [19, 112],
    [24, 139],
    [27, 126],
    [30, 138],
    [33, 127],
    [37, 142],
    [39, 140],
    [47, 167],
  ],
  [
    { t: "label", at: [5, 126], text: "LS", tone: "acc", pos: "below" },
    { t: "label", at: [11, 127], text: "LS", tone: "acc", pos: "below" },
    { t: "label", at: [19, 112], text: "Head", tone: "acc", pos: "below" },
    { t: "label", at: [27, 126], text: "RS", tone: "acc", pos: "below" },
    { t: "label", at: [33, 127], text: "RS", tone: "acc", pos: "below" },
    { t: "line", from: [7, 139], to: [41, 139], tone: "acc", label: "Neckline", labelAt: "start" },
    { t: "arrow", from: [17, 112.5], to: [17, 138.5], tone: "muted", label: "Height" },
    { t: "arrow", from: [43, 139.5], to: [43, 166.5], tone: "bull", label: "Height" },
    { t: "level", y: 141, kind: "entry", from: 37 },
    { t: "level", y: 125, kind: "stop", from: 33 },
    { t: "level", y: 167, kind: "target", from: 37 },
  ],
  "An inverse head and shoulders with two left shoulders and two right shoulders around one head, all under a common neckline that price finally breaks.",
  {
    axis: 280,
    alt: "A head and shoulders top with two left shoulders and two right shoulders around one head, all above a common neckline that price finally breaks.",
  },
  { seed: 225, vol: 1.2 },
);

/* ---------- High tight flag ---------- */

const highTightFlag = pathChart(
  [
    [0, 100],
    [2, 99],
    [11, 180],
    [13, 170],
    [15, 176],
    [17, 167],
    [19, 173],
    [21, 166],
    [24, 182],
    [26, 179],
    [32, 205],
  ],
  [
    {
      t: "line",
      from: [2, 99],
      to: [11, 180],
      tone: "muted",
      dash: true,
      label: "Pole +80%",
      labelAt: "start",
      labelPos: "below",
    },
    { t: "line", from: [11, 180], to: [23, 172], tone: "acc" },
    { t: "line", from: [13, 170], to: [23, 164.5], tone: "acc" },
    { t: "label", at: [15, 176], text: "Tight flag", tone: "acc" },
    { t: "level", y: 178, kind: "entry", from: 23 },
    { t: "level", y: 164, kind: "stop", from: 21 },
    { t: "level", y: 205, kind: "target", from: 23 },
  ],
  "Price rises about 80% in a few weeks, then drifts down less than 10% in a narrow flag, and breaks out above the flag to continue up.",
  { seed: 229, vol: 1.8 },
);

/* ---------- Inverted cup and handle ---------- */

const invertedCup = pathChart(
  [
    [0, 160],
    [4, 150],
    [7, 122],
    [11, 134],
    [15, 144],
    [19, 146],
    [23, 142],
    [27, 132],
    [31, 122],
    [33, 128],
    [35, 125],
    [37, 127],
    [40, 118],
    [42, 120],
    [50, 96],
  ],
  [
    { t: "line", from: [7, 122], to: [42, 122], tone: "acc", label: "Rim", labelAt: "start", labelPos: "below" },
    { t: "label", at: [19, 146], text: "Inverted cup", tone: "acc" },
    { t: "label", at: [33, 128], text: "Handle", tone: "acc" },
    { t: "arrow", from: [19, 122.5], to: [19, 145.5], tone: "muted", label: "Depth" },
    { t: "arrow", from: [46, 121.5], to: [46, 98.5], tone: "bear", label: "Depth" },
    { t: "level", y: 120.5, kind: "entry", from: 40 },
    { t: "level", y: 130, kind: "stop", from: 33 },
    { t: "level", y: 98, kind: "target", from: 40 },
  ],
  "After a fall, price makes a rounded top (the inverted cup), a small upward drift (the handle), then breaks below the rim and falls by the cup's depth.",
  { seed: 233, vol: 2 },
);

/* ---------- Measured move ---------- */

const measuredMove = pathPair(
  [
    [0, 100],
    [10, 140],
    [15, 124],
    [25, 164],
    [27, 160],
  ],
  [
    { t: "line", from: [0, 100], to: [10, 140], tone: "muted", dash: true },
    { t: "label", at: [7, 118], text: "Leg 1", tone: "muted", pos: "below" },
    { t: "label", at: [15, 124], text: "Correction", tone: "acc", pos: "below" },
    { t: "line", from: [15, 124], to: [25, 164], tone: "bull", dash: true, label: "Leg 2 = Leg 1", labelAt: "end" },
    { t: "level", y: 127, kind: "entry", from: 16 },
    { t: "level", y: 121, kind: "stop", from: 15 },
    { t: "level", y: 164, kind: "target", from: 16 },
  ],
  "A rally (leg 1), a pullback, then a second rally that travels about the same distance as the first.",
  {
    axis: 264,
    alt: "A decline (leg 1), a bounce, then a second decline that travels about the same distance as the first.",
  },
  { seed: 237, vol: 1.4 },
);

/* ---------- Staircase ---------- */

const staircase = pathPair(
  [
    [0, 100],
    [4, 118],
    [7, 114],
    [10, 117],
    [14, 134],
    [17, 130],
    [20, 133],
    [24, 150],
    [27, 146],
    [30, 149],
  ],
  [
    { t: "zone", x1: 4, x2: 10, y1: 113, y2: 119, tone: "acc", label: "Step" },
    { t: "zone", x1: 14, x2: 20, y1: 129, y2: 135, tone: "acc", label: "Step" },
    { t: "zone", x1: 24, x2: 30, y1: 145, y2: 151, tone: "acc", label: "Step" },
    { t: "level", y: 135.5, kind: "entry", from: 20 },
    { t: "level", y: 128.5, kind: "stop", from: 17 },
    { t: "level", y: 150, kind: "target", from: 20 },
  ],
  "Price rises in steps: a sharp rally, a flat pause, another rally, another pause. Each pause holds above the one before.",
  {
    axis: 250,
    alt: "Price falls in steps: a sharp drop, a flat pause, another drop, another pause. Each pause holds below the one before.",
  },
  { seed: 241, vol: 1.1 },
);

/* ---------- Pipe ---------- */

const pipe = pair(
  {
    candles: [
      [150, 151, 145, 146],
      [146, 147, 141, 142],
      [142, 143, 137, 138],
      [138, 139, 134, 135],
      [135, 136, 118, 122],
      [122, 135, 117.5, 133.5],
      [133.5, 138, 133, 137.5],
      [137.5, 142, 137, 141.5],
      [141.5, 145, 140.5, 144.5],
      [144.5, 148, 143.5, 147.5],
    ],
    alt: "After a decline, two long candles side by side both spike down to about the same low, far below the candles around them, then price climbs.",
    marks: [
      { t: "focus", from: 4, to: 5 },
      { t: "line", from: [3.6, 117.5], to: [5.4, 117.5], tone: "muted", dash: true },
      { t: "label", at: [4.5, 117.5], text: "Twin spikes", tone: "bull", pos: "below" },
      { t: "level", y: 136.5, kind: "entry", from: 6 },
      { t: "level", y: 116.5, kind: "stop", from: 5 },
      { t: "level", y: 154, kind: "target", from: 6 },
    ],
  },
  {
    axis: 270,
    alt: "After a rise, two long candles side by side both spike up to about the same high, far above the candles around them, then price falls.",
  },
);

/* ---------- Broadening wedge ---------- */

const broadeningWedge = pathPair(
  [
    [0, 146],
    [3, 140],
    [7, 128],
    [11, 136],
    [15, 118],
    [19, 132],
    [23, 108],
    [27, 131],
    [29, 128],
    [36, 146],
  ],
  [
    { t: "line", from: [3, 140], to: [28, 127.5], tone: "acc" },
    { t: "line", from: [7, 128], to: [25, 105.5], tone: "acc" },
    { t: "label", at: [11, 136], text: "Lower highs", tone: "acc" },
    { t: "label", at: [15, 118], text: "Lows fall faster", tone: "acc", pos: "below" },
    { t: "level", y: 130, kind: "entry", from: 27 },
    { t: "level", y: 107, kind: "stop", from: 23 },
    { t: "level", y: 141, kind: "target", from: 27 },
  ],
  "Descending broadening wedge: both lines slope down but spread apart, the lows falling faster than the highs. Price breaks out above the upper line.",
  {
    axis: 260,
    rename: { "Lower highs": "Higher lows", "Lows fall faster": "Highs rise faster" },
    alt: "Ascending broadening wedge: both lines slope up but spread apart, the highs rising faster than the lows. Price breaks down below the lower line.",
  },
  { seed: 245, vol: 1.2 },
);

/* ---------- Right-angled broadening formation ---------- */

const rightAngled = pathChart(
  [
    [0, 105],
    [4, 130],
    [7, 120],
    [11, 135],
    [15, 120],
    [19, 141],
    [23, 120],
    [25, 128],
    [28, 116],
    [30, 119],
    [38, 100],
  ],
  [
    { t: "line", from: [4, 130], to: [27, 146.5], tone: "acc" },
    {
      t: "line",
      from: [7, 120],
      to: [29, 120],
      tone: "acc",
      label: "Flat support",
      labelAt: "start",
      labelPos: "below",
    },
    { t: "label", at: [11, 135], text: "Higher highs", tone: "acc" },
    { t: "arrow", from: [17, 120.5], to: [17, 140.5], tone: "muted", label: "Height" },
    { t: "level", y: 118.5, kind: "entry", from: 28 },
    { t: "level", y: 127, kind: "stop", from: 25 },
    { t: "level", y: 99, kind: "target", from: 28 },
  ],
  "Ascending right-angled broadening formation: a flat support line and a rising resistance line that spread apart. Here price breaks down through support; it can break either way.",
  { seed: 249, vol: 1.2 },
);

export const ADVANCED: Pattern[] = [
  {
    slug: "v-shaped-reversal",
    name: "V-Shaped Reversal",
    aka: ["V bottom", "Inverted V top", "Spike reversal"],
    category: "chart-patterns",
    bias: "both",
    kind: "reversal",
    summary:
      "A sharp move that turns on a dime: a steep fall straight into a steep rally (V bottom), or the reverse (inverted V top).",
    identify: [
      "A strong, steep trend, often accelerating near the end.",
      "A single sharp turning point with no basing or topping period.",
      "The move away from the turn is about as steep as the move into it.",
      "Bullish: V bottom after a fall. Bearish: inverted V top after a rise.",
    ],
    psychology: [
      "Usually triggered by news or capitulation: one side gives up all at once.",
      "The opposite side steps in hard, and late traders rush to reverse.",
      "Because there is no base, the turn is hard to trade early.",
    ],
    confirmation: [
      "Price closes beyond the last swing of the old trend (the last lower high for a V bottom).",
      "Volume spikes at the turn.",
      "A shallow first pullback that holds.",
    ],
    trade: {
      entry: "On the first shallow pullback after the turn, or on the break of the last lower high (V bottom).",
      stopLoss: "Beyond the V's extreme.",
      target: "The level where the steep move began.",
    },
    invalidation: [
      "Price returns to the V's extreme.",
      "Mistake: trying to catch the exact low or high. Wait for the first pullback.",
    ],
    related: ["double-bottom", "double-top", "island-reversal"],
    ...vShape,
  },
  {
    slug: "diamond",
    name: "Diamond Pattern",
    aka: ["Diamond top", "Diamond bottom", "Diamond formation"],
    category: "chart-patterns",
    bias: "both",
    kind: "reversal",
    summary:
      "Swings first widen, then narrow, drawing a diamond shape. A rare reversal pattern: a diamond top after a rise, a diamond bottom after a fall.",
    identify: [
      "First half: a broadening shape, with higher highs and lower lows.",
      "Second half: a symmetrical triangle, with lower highs and higher lows.",
      "Four trendlines join the swings into a diamond.",
      "Diamond top after an uptrend; diamond bottom after a downtrend.",
    ],
    psychology: [
      "The widening part shows a market that has lost direction and swings wildly.",
      "The narrowing part shows the swings calming as one side quietly takes over.",
      "The break shows which side won.",
    ],
    confirmation: ["A close beyond the right-hand edge of the diamond.", "Rising volume on the break."],
    trade: {
      entry: "On the close beyond the right-hand edge, or on a retest of it.",
      stopLoss: "Beyond the last swing inside the diamond.",
      target: "The diamond's height (widest point) projected from the breakout.",
    },
    invalidation: [
      "Price returns inside the diamond and breaks the other way.",
      "Mistake: forcing four lines on a shape that is really a plain triangle or range.",
    ],
    related: ["broadening-formation", "symmetrical-triangle", "head-and-shoulders"],
    ...diamond,
  },
  {
    slug: "island-reversal",
    name: "Island Reversal",
    aka: ["Island bottom", "Island top", "Island reversal gap"],
    category: "chart-patterns",
    bias: "both",
    kind: "reversal",
    summary:
      "A cluster of candles cut off by a gap on each side, at about the same price: the trend gaps in one direction, then gaps straight back.",
    identify: [
      "A gap in the direction of the trend (an exhaustion gap).",
      "One or more candles trade in an isolated area beyond that gap.",
      "A gap in the opposite direction leaves those candles stranded, like an island.",
      "Island bottom after a fall; island top after a rise.",
    ],
    psychology: [
      "The first gap traps the last traders who chased the trend.",
      "The second gap shows a sudden change of mind: they are now all on the wrong side.",
      "Their exit adds fuel to the new move.",
    ],
    confirmation: ["The second gap does not fill within a few candles.", "Strong volume on the second gap."],
    trade: {
      entry: "On the close of the second gap candle, or on a small pullback that leaves the gap open.",
      stopLoss: "Beyond the island's extreme.",
      target: "The start of the move into the island, or the nearest swing.",
    },
    invalidation: [
      "Price fills the second gap and trades back into the island.",
      "Mistake: treating gaps on illiquid stocks as islands. They need real volume.",
    ],
    related: ["v-shaped-reversal", "bullish-kicker", "bearish-kicker"],
    ...island,
  },
  {
    slug: "adam-and-eve",
    name: "Adam and Eve",
    aka: ["Adam and Eve double bottom", "Adam and Eve double top", "Adam and Adam", "Eve and Eve", "Eve and Adam"],
    category: "chart-patterns",
    bias: "both",
    kind: "reversal",
    summary:
      "A double bottom (or top) classified by shape: Adam is a sharp, narrow spike; Eve is a wide, rounded turn.",
    identify: [
      "Two lows (or highs) at about the same price, with a peak (or trough) between them: the neckline.",
      "Adam: a narrow, V-shaped turn, often a single long wick.",
      "Eve: a wide, rounded turn lasting several candles.",
      "Four types: Adam and Eve, Adam and Adam, Eve and Adam, Eve and Eve.",
    ],
    psychology: [
      "Adam shows a sudden rejection; Eve shows a slower, steadier change of hands.",
      "Adam followed by Eve is the classic version: a spike, then patient buying.",
    ],
    confirmation: [
      "A close beyond the neckline. Until then it is just two lows (or highs).",
      "Higher volume on the breakout than inside the pattern.",
    ],
    trade: {
      entry: "On the close beyond the neckline, or on its retest.",
      stopLoss: "Beyond the lower of the two lows (or higher of the two highs).",
      target: "The pattern's height, from the neckline to the lows, projected from the breakout.",
    },
    invalidation: [
      "Price breaks the lows (or highs) instead of the neckline.",
      "Mistake: arguing about Adam or Eve before the neckline breaks. The shape matters less than the break.",
    ],
    related: ["double-bottom", "double-top", "rounding-bottom"],
    ...adamEve,
  },
  {
    slug: "bump-and-run-reversal",
    name: "Bump and Run Reversal",
    aka: ["BARR", "Bump and run bottom", "Bump and run top"],
    category: "chart-patterns",
    bias: "both",
    kind: "reversal",
    summary:
      "A calm trend along a trendline, then a frantic, steep extension (the bump), then a break back through the trendline (the run).",
    identify: [
      "Lead-in: a steady trend with a moderate slope, guided by a trendline.",
      "Bump: the trend suddenly turns much steeper and moves far from the trendline.",
      "Price comes back and closes through the lead-in trendline.",
      "Bump and run bottom after a fall; top after a rise.",
    ],
    psychology: [
      "The bump is a speculative frenzy (or panic) that over-extends the trend.",
      "Once it fades, the move snaps back and breaks the original trend.",
    ],
    confirmation: [
      "The bump is at least twice as steep as the lead-in.",
      "A close through the trendline, then follow-through.",
    ],
    trade: {
      entry: "On the close through the lead-in trendline.",
      stopLoss: "Beyond the last swing before the break.",
      target: "First, the level where the bump started; the run can go further.",
    },
    invalidation: [
      "Price closes back on the bump's side of the trendline.",
      "Mistake: drawing the trendline after the fact through the bump itself.",
    ],
    related: ["rounding-bottom", "rounding-top", "falling-wedge"],
    ...bumpRun,
  },
  {
    slug: "quasimodo",
    name: "Quasimodo",
    aka: ["QM", "Over and under", "Bullish quasimodo", "Bearish quasimodo"],
    category: "chart-patterns",
    bias: "both",
    kind: "reversal",
    summary:
      "A low, a high, a lower low, then a higher high: the trend breaks, and price returns to the first low (the QM level) before moving on.",
    identify: [
      "Bullish: a low (L), a high (H), a lower low (LL) that takes out L, then a higher high (HH) that breaks above H.",
      "The QM level is the price of the first low, L.",
      "Price pulls back to the QM level after the higher high.",
      "Bearish: the mirror image, a high, low, higher high, then lower low.",
    ],
    psychology: [
      "The lower low runs the stops below L and traps breakdown sellers.",
      "The higher high shows the downtrend is broken.",
      "When price returns to L, trapped sellers exit and new buyers step in.",
    ],
    confirmation: ["A clear higher high with a body close above H.", "A bullish candle signal at the QM level."],
    trade: {
      entry: "Limit order at the QM level (the price of the first low).",
      stopLoss: "Beyond the lower low (LL).",
      target: "The higher high, then the next swing beyond it.",
    },
    invalidation: ["Price closes beyond the lower low.", "Mistake: entering before the higher high has broken H."],
    related: ["inverse-head-and-shoulders", "change-of-character", "liquidity-sweep"],
    ...quasimodo,
  },
  {
    slug: "one-two-three-reversal",
    name: "1-2-3 Reversal",
    aka: ["123 pattern", "1-2-3 bottom", "1-2-3 top"],
    category: "chart-patterns",
    bias: "both",
    kind: "reversal",
    summary:
      "The simplest trend change: an extreme (1), a counter-swing (2), a failed retest (3), then a break of point 2.",
    identify: [
      "Point 1: the lowest low of a downtrend (or highest high of an uptrend).",
      "Point 2: the high of the first rally after point 1.",
      "Point 3: a pullback that holds above point 1, a higher low.",
      "The signal is a break beyond point 2.",
    ],
    psychology: [
      "Point 3 shows sellers could not push to a new low.",
      "The break of point 2 completes the first higher high and higher low: a new uptrend's first step.",
    ],
    confirmation: [
      "A body close beyond point 2.",
      "Point 3 holds clearly away from point 1, not just a tick above it.",
    ],
    trade: {
      entry: "On the break of point 2.",
      stopLoss: "Beyond point 3.",
      target: "The distance from point 1 to point 2, projected from point 2.",
    },
    invalidation: [
      "Price falls back beyond point 3.",
      "Mistake: labelling every small wiggle as 1-2-3. Point 1 should end a real trend.",
    ],
    related: ["change-of-character", "double-bottom", "market-structure"],
    ...oneTwoThree,
  },
  {
    slug: "swing-failure-pattern",
    name: "Swing Failure Pattern",
    aka: ["SFP", "Bullish SFP", "Bearish SFP"],
    category: "chart-patterns",
    bias: "both",
    kind: "reversal",
    summary:
      "Price pokes beyond a swing high or low but closes back inside on the same candle: the break failed, and price often reverses.",
    identify: [
      "Bullish SFP: a candle's wick goes below a prior swing low, but the candle closes back above it.",
      "Bearish SFP: a candle's wick goes above a prior swing high, but it closes back below it.",
      "The rejection usually leaves a long wick.",
    ],
    psychology: [
      "Stops beyond the swing are triggered, and breakout traders join in.",
      "The close back inside shows nobody followed through. They are now trapped.",
    ],
    confirmation: [
      "The close is clearly back inside, not right on the level.",
      "The next candle moves away from the swing.",
      "It forms at a higher-timeframe level.",
    ],
    trade: {
      entry: "Near the close of the SFP candle, or on the next candle.",
      stopLoss: "Beyond the SFP wick.",
      target: "The opposite side of the recent range.",
    },
    invalidation: [
      "A later candle closes beyond the wick.",
      "Mistake: acting before the candle closes. Many wicks turn into real breaks by the close.",
    ],
    related: ["liquidity-sweep", "hammer", "shooting-star"],
    ...sfp,
  },
  {
    slug: "complex-head-and-shoulders",
    name: "Complex Head and Shoulders",
    aka: ["Complex inverse head and shoulders", "Multiple head and shoulders"],
    category: "chart-patterns",
    bias: "both",
    kind: "reversal",
    summary:
      "A head and shoulders with extra shoulders, or extra heads, around one neckline. It reads and trades like the simple pattern.",
    identify: [
      "Two or more left shoulders, a head, and two or more right shoulders.",
      "The shoulders on each side are roughly matched in number and height.",
      "All swings sit on one side of a common neckline.",
      "Complex top after a rise; complex inverse (bottom) after a fall.",
    ],
    psychology: [
      "A longer, messier transfer between buyers and sellers than the simple pattern.",
      "The extra swings show repeated failed attempts to resume the trend.",
    ],
    confirmation: ["A close beyond the neckline.", "Volume rises on the break."],
    trade: {
      entry: "On the close beyond the neckline, or on its retest.",
      stopLoss: "Beyond the last right shoulder.",
      target: "The head-to-neckline height projected from the breakout.",
    },
    invalidation: [
      "Price makes a new extreme beyond the head.",
      "Mistake: adding shoulders to keep the pattern alive when it has really failed.",
    ],
    related: ["head-and-shoulders", "inverse-head-and-shoulders", "triple-bottom"],
    ...complexHs,
  },
  {
    slug: "high-tight-flag",
    name: "High Tight Flag",
    aka: ["Power play"],
    category: "chart-patterns",
    bias: "bullish",
    kind: "continuation",
    summary:
      "A stock that nearly doubles in a few weeks, then pauses in a tight flag that gives back little: one of the strongest continuation patterns.",
    identify: [
      "A pole: price rises roughly 90–100% in eight weeks or less.",
      "A flag: a tight pause of three to five weeks that gives back no more than about 20–25%.",
      "The flag often drifts slightly down or sideways.",
    ],
    psychology: [
      "Such a strong rise usually means news or heavy institutional buying.",
      "The shallow flag shows holders refuse to sell even after a huge gain.",
    ],
    confirmation: ["A close above the flag's upper line.", "Volume dries up in the flag and expands on the breakout."],
    trade: {
      entry: "On the close above the flag.",
      stopLoss: "Below the flag's low.",
      target: "Trail the stop. Pole-length targets are often too far to plan around.",
    },
    invalidation: [
      "The flag falls more than about a quarter of the pole.",
      "Mistake: using it in small, illiquid stocks where the spike was a one-off.",
    ],
    related: ["bull-flag", "bull-pennant", "cup-and-handle"],
    diagram: highTightFlag,
  },
  {
    slug: "inverted-cup-and-handle",
    name: "Inverted Cup and Handle",
    aka: ["Upside-down cup and handle"],
    category: "chart-patterns",
    bias: "bearish",
    kind: "continuation",
    summary:
      "The bearish mirror of the cup and handle: a rounded top, a small upward handle, then a break down through the rim.",
    identify: [
      "Appears in a downtrend.",
      "A rounded rise and fall: the inverted cup.",
      "A short, shallow upward drift near the rim: the handle.",
      "The rim is the level the cup started and ended at.",
    ],
    psychology: [
      "The cup is a recovery attempt that runs out of buyers.",
      "The handle is the last weak bounce before sellers take control.",
    ],
    confirmation: ["A close below the rim.", "Volume rises on the breakdown."],
    trade: {
      entry: "On the close below the rim, or on a retest of it from below.",
      stopLoss: "Above the handle's high.",
      target: "The cup's depth projected down from the rim.",
    },
    invalidation: [
      "Price closes back above the handle.",
      "Mistake: trading the pattern in a strong uptrend, where it rarely works.",
    ],
    related: ["cup-and-handle", "rounding-top", "bear-flag"],
    diagram: invertedCup,
  },
  {
    slug: "measured-move",
    name: "Measured Move",
    aka: ["Bullish measured move", "Bearish measured move", "Leg-to-leg"],
    category: "chart-patterns",
    bias: "both",
    kind: "continuation",
    summary:
      "A trend move, a correction, then a second move about as long as the first: a simple way to project a target.",
    identify: [
      "Leg 1: a clear, sustained move.",
      "A correction that retraces part of leg 1, often a third to a half.",
      "Leg 2: a move in the original direction, about the same length as leg 1.",
    ],
    psychology: [
      "Trends often move in similar-sized swings as the same participants act again.",
      "The correction lets the trend reset before the next push.",
    ],
    confirmation: [
      "The correction holds above the start of leg 1 (bullish case).",
      "Price breaks the correction's high (or low) to start leg 2.",
    ],
    trade: {
      entry: "As leg 2 begins, after the correction ends.",
      stopLoss: "Beyond the correction's extreme.",
      target: "The length of leg 1 projected from the end of the correction.",
    },
    invalidation: [
      "The correction retraces all of leg 1.",
      "Mistake: treating the projection as exact. It is a zone to take profits, not a promise.",
    ],
    related: ["bull-flag", "bear-flag", "staircase"],
    ...measuredMove,
  },
  {
    slug: "staircase",
    name: "Staircase",
    aka: ["Bullish staircase", "Bearish staircase", "Stair-step trend"],
    category: "chart-patterns",
    bias: "both",
    kind: "continuation",
    summary:
      "A trend that moves in steps: a sharp move, a flat pause, another move. Each pause is a fresh base for the next leg.",
    identify: [
      "Bullish: rally, sideways pause, rally, sideways pause, each pause higher than the last.",
      "Bearish: drop, pause, drop, pause, each lower.",
      "The pauses are tight, small ranges.",
    ],
    psychology: [
      "Each pause is profit-taking that the trend absorbs without a real pullback.",
      "A steady, orderly trend often has institutional buying (or selling) behind it.",
    ],
    confirmation: [
      "Each step holds above the previous one (bullish case).",
      "Breakouts from each step come on rising volume.",
    ],
    trade: {
      entry: "On the breakout from a step, or near the bottom of a step.",
      stopLoss: "Below the current step's low.",
      target: "The size of the previous leg, then trail the stop under each new step.",
    },
    invalidation: [
      "A pause breaks down below the previous step.",
      "Mistake: buying late in a long staircase, when the steps get shorter and sloppier.",
    ],
    related: ["measured-move", "rectangle", "market-structure"],
    ...staircase,
  },
  {
    slug: "pipe",
    name: "Pipe Formation",
    aka: ["Pipe bottom", "Pipe top", "Bullish pipe", "Bearish pipe"],
    category: "chart-patterns",
    bias: "both",
    kind: "reversal",
    summary:
      "Two long, adjacent candles that spike to about the same extreme, usually on a weekly chart. A pipe bottom often marks a low.",
    identify: [
      "Best seen on weekly charts.",
      "Pipe bottom: two side-by-side candles with long downward spikes to about the same low.",
      "The spikes stand well below the candles around them.",
      "Pipe top: the mirror image, two upward spikes at a high.",
    ],
    psychology: [
      "Two tests of the same extreme in a row, both rejected.",
      "Weak holders sell out on the spikes, and strong buyers absorb it.",
    ],
    confirmation: [
      "Price closes above the higher of the two pipe candles' highs (pipe bottom).",
      "The spikes come on high volume.",
    ],
    trade: {
      entry: "On the close above the pipe's high.",
      stopLoss: "Below the lower of the two spikes.",
      target: "The pipe's height projected from the breakout.",
    },
    invalidation: [
      "Price closes beyond the spikes.",
      "Mistake: using daily charts, where two long wicks side by side are common noise.",
    ],
    related: ["tweezer-bottom", "tweezer-top", "double-bottom"],
    ...pipe,
  },
  {
    slug: "broadening-wedge",
    name: "Broadening Wedge",
    aka: ["Descending broadening wedge", "Ascending broadening wedge", "Expanding wedge"],
    category: "chart-patterns",
    bias: "both",
    kind: "reversal",
    summary:
      "Two trendlines slanting the same way but spreading apart. A descending one usually breaks up; an ascending one usually breaks down.",
    identify: [
      "Descending broadening wedge: both lines slope down, and the lower one falls faster.",
      "Ascending broadening wedge: both lines slope up, and the upper one rises faster.",
      "Each swing is bigger than the last.",
    ],
    psychology: [
      "Swings get wilder as the trend loses its grip.",
      "In the descending case, sellers push to new lows but each bounce is strong, a sign of fading selling.",
    ],
    confirmation: [
      "A close beyond the line opposite to the slope: above the upper line for a descending wedge.",
      "Rising volume on the break.",
    ],
    trade: {
      entry: "On the close beyond the line, or on a retest.",
      stopLoss: "Beyond the last swing inside the wedge.",
      target: "The wedge's widest point (its first swing) as the first target.",
    },
    invalidation: [
      "Price returns into the wedge after the break.",
      "Mistake: trading inside the wedge, where swings are wide and stops get hit.",
    ],
    related: ["broadening-formation", "falling-wedge", "rising-wedge"],
    ...broadeningWedge,
  },
  {
    slug: "right-angled-broadening",
    name: "Right-Angled Broadening Formation",
    aka: ["Ascending right-angled broadening", "Descending right-angled broadening"],
    category: "chart-patterns",
    bias: "neutral",
    kind: "continuation",
    summary:
      "A broadening pattern with one flat side: flat support and rising highs (ascending), or flat resistance and falling lows (descending).",
    identify: [
      "Ascending: a horizontal support line and a rising resistance line.",
      "Descending: a horizontal resistance line and a falling support line.",
      "Swings widen as the pattern goes on.",
      "It can break either way. Wait for the break.",
    ],
    psychology: [
      "The flat side is a level one side defends again and again.",
      "When that level finally gives way, the defenders' stops add fuel.",
    ],
    confirmation: [
      "A close through either line, followed by a second close beyond it.",
      "A break of the flat side is usually the more reliable signal.",
    ],
    trade: {
      entry: "On the close through the line, in the direction of the break.",
      stopLoss: "Back inside the pattern, beyond the last swing.",
      target: "The pattern's height projected from the break.",
    },
    invalidation: ["Price returns inside the pattern.", "Mistake: assuming the direction in advance."],
    related: ["broadening-formation", "ascending-triangle", "descending-triangle"],
    diagram: rightAngled,
  },
];
