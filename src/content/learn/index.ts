import { CANDLESTICKS } from "@/content/learn/candlesticks";
import { CHART_PATTERNS } from "@/content/learn/chart-patterns";
import { ELLIOTT } from "@/content/learn/elliott";
import { GAPS } from "@/content/learn/gaps";
import { HARMONICS } from "@/content/learn/harmonics";
import { PRICE_ACTION } from "@/content/learn/price-action";
import { SMC } from "@/content/learn/smc";
import { WYCKOFF } from "@/content/learn/wyckoff";
import type { Bias, Category, CategorySlug, Kind, Pattern } from "@/content/learn/types";

export const CATEGORIES: Category[] = [
  {
    slug: "chart-patterns",
    name: "Chart Patterns",
    short: "Chart",
    intro:
      "Shapes that price draws over dozens of candles. Reversal patterns warn that a trend may be ending; continuation patterns mark a pause before it resumes.",
    title: "Chart Patterns: Head and Shoulders, Double Top and More",
    description:
      "Bullish and bearish chart patterns explained point by point with marked charts: how to spot them, confirm the breakout, and place entry, stop-loss and target.",
    keywords: [
      "chart patterns",
      "head and shoulders pattern",
      "double top pattern",
      "double bottom pattern",
      "bullish chart patterns",
      "bearish chart patterns",
      "technical analysis",
    ],
  },
  {
    slug: "candlestick-patterns",
    name: "Candlestick Patterns",
    short: "Candlestick",
    intro:
      "One- to five-candle signals that show who won a session or two: buyers or sellers. They matter most at support, resistance and after a clear move.",
    title: "Candlestick Patterns: Bullish and Bearish Signals",
    description:
      "Bullish and bearish candlestick patterns such as engulfing, hammer and doji, each explained in simple points with a marked chart, confirmation and stop-loss.",
    keywords: [
      "candlestick patterns",
      "bullish engulfing",
      "bearish engulfing",
      "bullish candlestick patterns",
      "bearish candlestick patterns",
      "candlestick chart",
    ],
  },
  {
    slug: "smart-money-concepts",
    name: "Smart Money Concepts",
    short: "SMC",
    intro:
      "A way of reading price through the footprints of large players: market structure, order blocks, fair value gaps and the liquidity resting above highs and below lows.",
    title: "Smart Money Concepts (SMC): Order Blocks, FVG, BOS",
    description:
      "Smart Money Concepts explained with marked charts: order blocks, fair value gaps, break of structure, change of character and liquidity, bullish and bearish.",
    keywords: [
      "smart money concepts",
      "SMC trading",
      "order block",
      "fair value gap",
      "break of structure",
      "change of character",
      "liquidity sweep",
    ],
  },
  {
    slug: "harmonic-patterns",
    name: "Harmonic Patterns",
    short: "Harmonic",
    intro:
      "Five-point price shapes (X, A, B, C, D) whose legs follow set Fibonacci ratios. The last point, D, marks a zone where price often reverses.",
    title: "Harmonic Patterns: Gartley, Bat, Butterfly, Crab & More",
    description:
      "Harmonic patterns explained with marked charts and Fibonacci ratios: AB=CD, Gartley, Bat, Butterfly, Crab, Shark, Cypher, 5-0 and Three Drives, bullish and bearish.",
    keywords: [
      "harmonic patterns",
      "gartley pattern",
      "bat pattern",
      "butterfly pattern",
      "crab pattern",
      "abcd pattern",
      "fibonacci trading",
    ],
  },
  {
    slug: "wyckoff",
    name: "Wyckoff Method",
    short: "Wyckoff",
    intro:
      "Richard Wyckoff's map of how large players build and unload positions inside trading ranges: accumulation, distribution and the events that mark each phase.",
    title: "Wyckoff Method: Accumulation, Distribution, Spring & Upthrust",
    description:
      "The Wyckoff method explained with marked charts: accumulation and distribution schematics, the spring, upthrust, climaxes, sign of strength and last point of support.",
    keywords: [
      "wyckoff method",
      "wyckoff accumulation",
      "wyckoff distribution",
      "wyckoff spring",
      "upthrust after distribution",
      "selling climax",
    ],
  },
  {
    slug: "elliott-wave",
    name: "Elliott Wave",
    short: "Elliott",
    intro:
      "Elliott Wave theory sees trends move in five waves and corrections in three. Knowing which wave you are in helps judge how much of a move is left.",
    title: "Elliott Wave Patterns: Impulse, Zigzag, Flat, Triangle",
    description:
      "Elliott Wave patterns explained with marked charts: the five-wave impulse, extensions, diagonals, zigzags, flats, triangles and combinations, with their rules.",
    keywords: [
      "elliott wave",
      "elliott wave theory",
      "five wave impulse",
      "abc correction",
      "zigzag correction",
      "ending diagonal",
    ],
  },
  {
    slug: "gap-patterns",
    name: "Gap Patterns",
    short: "Gaps",
    intro:
      "A gap is a price range skipped between one candle and the next. Where it appears in a trend tells you whether it starts, continues or ends the move.",
    title: "Gap Patterns: Breakaway, Runaway, Exhaustion Gaps & Gap Fill",
    description:
      "Gap patterns explained with marked charts: common, breakaway, runaway and exhaustion gaps, gap and go, gap fill and gap fade, with entries and stop-losses.",
    keywords: ["gap patterns", "breakaway gap", "runaway gap", "exhaustion gap", "gap fill", "gap up gap down"],
  },
  {
    slug: "price-action",
    name: "Price Action Setups",
    short: "Price action",
    intro:
      "Repeatable trade setups built from plain price: breakouts and retests, traps, pullbacks, narrow ranges and volatility contraction.",
    title: "Price Action Setups: Breakout and Retest, VCP, Bull Trap & More",
    description:
      "Price action trading setups explained with marked charts: breakout and retest, bull and bear traps, VCP, Darvas box, opening range breakout, NR7 and more.",
    keywords: [
      "price action trading",
      "breakout and retest",
      "bull trap",
      "volatility contraction pattern",
      "opening range breakout",
      "darvas box",
      "nr7",
    ],
  },
];

export const PATTERNS: Pattern[] = [
  ...CHART_PATTERNS,
  ...CANDLESTICKS,
  ...SMC,
  ...HARMONICS,
  ...WYCKOFF,
  ...ELLIOTT,
  ...GAPS,
  ...PRICE_ACTION,
];

export const BIAS_LABEL: Record<Bias, string> = {
  bullish: "Bullish",
  bearish: "Bearish",
  neutral: "Neutral",
  both: "Bullish & bearish",
};

export const KIND_LABEL: Record<Kind, string> = {
  reversal: "Reversal",
  continuation: "Continuation",
  indecision: "Indecision",
  structure: "Structure",
  zone: "Zone",
  liquidity: "Liquidity",
  setup: "Setup",
  harmonic: "Harmonic",
  schematic: "Schematic",
  event: "Event",
  impulse: "Impulse",
  correction: "Correction",
  gap: "Gap",
};

export const getCategory = (slug: string) => CATEGORIES.find((c) => c.slug === slug);

export const getPattern = (category: string, slug: string) =>
  PATTERNS.find((p) => p.category === category && p.slug === slug);

export const patternsIn = (category: CategorySlug) => PATTERNS.filter((p) => p.category === category);

export const patternPath = (p: Pick<Pattern, "category" | "slug">) => `/learn/${p.category}/${p.slug}`;

type Group = { title: string; intro?: string; match: (p: Pattern) => boolean };

/** Sections a category page is grouped into, in display order. SMC, Wyckoff and Elliott are grouped by what a concept is; the rest by bias. */
export function groupsFor(category: CategorySlug): Group[] {
  if (category === "smart-money-concepts")
    return [
      {
        title: "Market structure",
        intro: "How to read the trend from swing highs and lows, and spot when it continues or turns.",
        match: (p) => p.kind === "structure",
      },
      {
        title: "Zones",
        intro: "Areas where price is likely to react when it returns.",
        match: (p) => p.kind === "zone",
      },
      {
        title: "Liquidity",
        intro: "Where stop-loss orders cluster, and how price hunts them.",
        match: (p) => p.kind === "liquidity",
      },
      {
        title: "Models and setups",
        intro: "Complete trade models that combine structure, zones and liquidity, often tied to a time of day.",
        match: (p) => p.kind === "setup",
      },
    ];
  if (category === "wyckoff")
    return [
      {
        title: "Schematics",
        intro: "The full map of a trading range, phase by phase.",
        match: (p) => p.kind === "schematic",
      },
      {
        title: "Events",
        intro: "The individual moves that mark each phase of a range.",
        match: (p) => p.kind === "event",
      },
    ];
  if (category === "elliott-wave")
    return [
      {
        title: "Motive waves",
        intro: "Five-wave moves in the direction of the larger trend.",
        match: (p) => p.kind === "impulse",
      },
      {
        title: "Corrective waves",
        intro: "Moves against the larger trend, usually in three waves.",
        match: (p) => p.kind === "correction",
      },
    ];
  return [
    { title: "Bullish", match: (p) => p.bias === "bullish" },
    { title: "Bearish", match: (p) => p.bias === "bearish" },
    { title: "Bullish & bearish", match: (p) => p.bias === "both" },
    { title: "Neutral", match: (p) => p.bias === "neutral" },
  ];
}
