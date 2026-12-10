import { CANDLESTICKS } from "@/content/learn/candlesticks";
import { CHART_PATTERNS } from "@/content/learn/chart-patterns";
import { SMC } from "@/content/learn/smc";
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
];

export const PATTERNS: Pattern[] = [...CHART_PATTERNS, ...CANDLESTICKS, ...SMC];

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
};

export const getCategory = (slug: string) => CATEGORIES.find((c) => c.slug === slug);

export const getPattern = (category: string, slug: string) =>
  PATTERNS.find((p) => p.category === category && p.slug === slug);

export const patternsIn = (category: CategorySlug) => PATTERNS.filter((p) => p.category === category);

export const patternPath = (p: Pick<Pattern, "category" | "slug">) => `/learn/${p.category}/${p.slug}`;

type Group = { title: string; intro?: string; match: (p: Pattern) => boolean };

/** Sections a category page is grouped into, in display order. SMC is grouped by what a concept is; the rest by bias. */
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
    ];
  return [
    { title: "Bullish", match: (p) => p.bias === "bullish" },
    { title: "Bearish", match: (p) => p.bias === "bearish" },
    { title: "Bullish & bearish", match: (p) => p.bias === "both" },
    { title: "Neutral", match: (p) => p.bias === "neutral" },
  ];
}
