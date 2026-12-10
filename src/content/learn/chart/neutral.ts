import { pathChart } from "@/lib/candles";
import type { Pattern } from "@/content/learn/types";

const symmetricalTriangle = pathChart(
  [
    [0, 100],
    [4, 114],
    [8, 140],
    [12, 112],
    [16, 135],
    [20, 118],
    [24, 131],
    [27, 122.5],
    [29, 134],
    [31, 131],
    [40, 158],
  ],
  [
    { t: "line", from: [8, 140], to: [30, 127.6], tone: "acc" },
    { t: "line", from: [12, 112], to: [30, 125.5], tone: "acc" },
    { t: "label", at: [16, 135], text: "Lower highs", tone: "acc" },
    { t: "label", at: [20, 118], text: "Higher lows", tone: "acc", pos: "below" },
    { t: "arrow", from: [10, 139.5], to: [10, 112.5], tone: "muted", label: "Height" },
    { t: "arrow", from: [36, 129], to: [36, 157], tone: "bull", label: "Height" },
    { t: "level", y: 130, kind: "entry", from: 29 },
    { t: "level", y: 121.5, kind: "stop", from: 27 },
    { t: "level", y: 157, kind: "target", from: 29 },
  ],
  "After a rise, price makes lower highs and higher lows that squeeze into a triangle, then closes above the upper line and rises by the triangle's widest height. The break could have gone either way.",
  { seed: 79, vol: 1.2 },
);

const rectangle = pathChart(
  [
    [0, 98],
    [4, 112],
    [7, 140],
    [11, 120],
    [15, 140],
    [19, 120],
    [23, 140],
    [27, 120],
    [31, 139],
    [33, 146],
    [35, 142],
    [44, 162],
  ],
  [
    { t: "line", from: [5, 140], to: [34, 140], tone: "acc" },
    { t: "line", from: [9, 120], to: [34, 120], tone: "acc" },
    { t: "label", at: [15, 140], text: "Resistance", tone: "acc" },
    { t: "label", at: [19, 120], text: "Support", tone: "acc", pos: "below" },
    { t: "arrow", from: [13, 120.5], to: [13, 139.5], tone: "muted", label: "Height" },
    { t: "arrow", from: [40, 140.5], to: [40, 159.5], tone: "bull", label: "Height" },
    { t: "level", y: 142, kind: "entry", from: 33 },
    { t: "level", y: 129, kind: "stop", from: 33 },
    { t: "level", y: 160, kind: "target", from: 33 },
  ],
  "After a rise, price moves sideways between flat support and flat resistance, then closes above resistance, retests it and rises by the height of the range. The break could have gone either way.",
  { seed: 83, vol: 1.2 },
);

const broadening = pathChart(
  [
    [0, 110],
    [3, 128],
    [6, 122],
    [10, 134],
    [14, 116],
    [18, 140],
    [22, 110],
    [26, 146],
    [31, 97],
    [33, 101],
    [42, 82],
  ],
  [
    { t: "line", from: [3, 128], to: [28, 147.5], tone: "acc" },
    { t: "line", from: [6, 122], to: [34, 101], tone: "acc" },
    { t: "label", at: [26, 146], text: "Higher highs", tone: "acc" },
    { t: "label", at: [22, 110], text: "Lower lows", tone: "acc", pos: "below" },
    { t: "label", at: [31, 97], text: "Break", tone: "bear", pos: "below" },
    { t: "level", y: 99, kind: "entry", from: 31 },
    { t: "level", y: 107, kind: "stop", from: 31 },
    { t: "level", y: 84, kind: "target", from: 31 },
  ],
  "Swings grow wider, with higher highs and lower lows between two diverging lines, until price closes below the lower line and falls. The example breaks down, as these often do at tops.",
  { seed: 89, vol: 1.4 },
);

export const NEUTRAL: Pattern[] = [
  {
    slug: "symmetrical-triangle",
    name: "Symmetrical Triangle",
    aka: ["Coil", "Contracting triangle", "Bullish symmetrical triangle", "Bearish symmetrical triangle"],
    category: "chart-patterns",
    bias: "neutral",
    kind: "continuation",
    summary:
      "Lower highs and higher lows squeeze price into a triangle: the market is undecided until it breaks out of one side.",
    identify: [
      "A falling upper line joining at least two lower highs.",
      "A rising lower line joining at least two higher lows.",
      "The two lines slope towards each other at roughly similar angles.",
      "The swings get smaller as price moves towards the point where the lines meet.",
    ],
    psychology: [
      "Neither buyers nor sellers are in control, so each swing is smaller than the last.",
      "Energy builds up as the range tightens.",
      "The side that wins the breakout usually gets a fast move.",
    ],
    confirmation: [
      "A close outside either line. Do not guess the direction in advance.",
      "Rising volume on the breakout.",
      "The break comes before price reaches the very tip of the triangle. Late breaks are weaker.",
    ],
    trade: {
      entry:
        "Trade in the direction of the close outside the triangle. Many traders favour the direction of the trend before it.",
      stopLoss: "Just inside the opposite line, beyond the last swing.",
      target: "Height of the triangle at its widest, projected from the breakout.",
    },
    invalidation: [
      "Price breaks out, then closes back inside the triangle (a false breakout).",
      "Price drifts to the tip with no clear break.",
      "Mistake: buying or selling inside the triangle before it breaks.",
    ],
    related: ["ascending-triangle", "descending-triangle", "bull-pennant"],
    diagram: symmetricalTriangle,
  },
  {
    slug: "rectangle",
    name: "Rectangle",
    aka: ["Trading range", "Consolidation box", "Horizontal channel", "Bullish rectangle", "Bearish rectangle"],
    category: "chart-patterns",
    bias: "neutral",
    kind: "continuation",
    summary: "Price moves sideways between flat support and flat resistance: a pause that ends when one side breaks.",
    identify: [
      "A flat resistance line touched at least twice.",
      "A flat support line touched at least twice.",
      "The two lines are parallel and horizontal.",
      "Often appears as a pause in the middle of a trend.",
    ],
    psychology: [
      "Buyers defend support and sellers defend resistance, so price swings in between.",
      "Both sides build positions inside the range.",
      "When one level breaks, the losing side's stop-losses add fuel to the move.",
    ],
    confirmation: [
      "A close outside the range.",
      "Rising volume on the breakout.",
      "The broken level holding on a retest.",
    ],
    trade: {
      entry: "Trade in the direction of the close outside the range, or the retest that holds.",
      stopLoss: "Back inside the range, for example beyond its middle.",
      target: "Height of the range, projected from the breakout.",
    },
    invalidation: [
      "Price closes back inside the range after the breakout.",
      "Mistake: trading the breakout of a very narrow range on a low timeframe, which often fails.",
    ],
    related: ["symmetrical-triangle", "ascending-triangle", "double-top"],
    diagram: rectangle,
  },
  {
    slug: "broadening-formation",
    name: "Broadening Formation",
    aka: ["Megaphone pattern", "Expanding triangle", "Broadening top", "Broadening bottom"],
    category: "chart-patterns",
    bias: "neutral",
    kind: "indecision",
    summary:
      "Swings keep getting wider, with higher highs and lower lows: a volatile, emotional market without control.",
    identify: [
      "A rising upper line joining at least two higher highs.",
      "A falling lower line joining at least two lower lows.",
      "The lines move apart, giving a megaphone shape.",
      "Most often seen near market tops and in volatile, news-driven periods.",
    ],
    psychology: [
      "Neither side holds control. Each swing overshoots further than the last.",
      "Traders chase breakouts in both directions and get caught out.",
      "This loss of control often comes before a bigger move, frequently down.",
    ],
    confirmation: [
      "A close beyond either line, especially below the lower line at a top.",
      "Volume rising on the break.",
    ],
    trade: {
      entry: "Trade the close outside the formation. Inside it, most traders stay out.",
      stopLoss: "Back inside the formation, beyond the last swing.",
      target: "The next major support or resistance. There is no reliable measured target.",
    },
    invalidation: [
      "Price closes back inside the lines after the break.",
      "Mistake: trading the swings inside. Stops get hit in both directions.",
    ],
    related: ["symmetrical-triangle", "rectangle", "head-and-shoulders"],
    diagram: broadening,
  },
];
