/** Data model for the /learn pattern library. */

export type CategorySlug =
  | "chart-patterns"
  | "candlestick-patterns"
  | "smart-money-concepts"
  | "harmonic-patterns"
  | "wyckoff"
  | "elliott-wave"
  | "gap-patterns"
  | "price-action";

/** "both" is for concepts that come in a bullish and a bearish form on the same page. */
export type Bias = "bullish" | "bearish" | "neutral" | "both";

export type Kind =
  | "reversal"
  | "continuation"
  | "indecision"
  | "structure"
  | "zone"
  | "liquidity"
  | "setup"
  | "harmonic"
  | "schematic"
  | "event"
  | "impulse"
  | "correction"
  | "gap";

/** One candle: open, high, low, close. Prices are arbitrary units; the renderer scales them. */
export type Candle = [o: number, h: number, l: number, c: number];

/** A point on the chart: candle index (may be fractional) and price. */
export type Pt = [i: number, price: number];

export type Tone = "bull" | "bear" | "acc" | "muted";

export type Mark =
  /** A straight line: neckline, trendline, break of structure. */
  | {
      t: "line";
      from: Pt;
      to: Pt;
      tone?: Tone;
      dash?: boolean;
      label?: string;
      labelAt?: "start" | "end";
      labelPos?: "above" | "below";
    }
  /** A shaded price zone between two candle indexes: order block, fair value gap. */
  | { t: "zone"; x1: number; x2: number; y1: number; y2: number; tone?: Tone; label?: string }
  /** A text label pinned above or below a point. */
  | { t: "label"; at: Pt; text: string; tone?: Tone; pos?: "above" | "below" }
  /** An arrow, e.g. the measured move or the direction after a breakout. */
  | { t: "arrow"; from: Pt; to: Pt; tone?: Tone; label?: string }
  /** A trade level drawn from candle `from` to the right edge, labelled in the margin. */
  | { t: "level"; y: number; kind: "entry" | "stop" | "target"; from: number; label?: string }
  /** Shades the candles that make up the pattern itself. */
  | { t: "focus"; from: number; to: number };

export type Diagram = {
  candles: Candle[];
  marks: Mark[];
  /** Short text for screen readers describing what the chart shows. */
  alt: string;
};

export type Pattern = {
  slug: string;
  name: string;
  aka?: string[];
  category: CategorySlug;
  bias: Bias;
  kind: Kind;
  /** Candlestick patterns: how many candles form the pattern. */
  candles?: number;
  /** One sentence, used on cards and in the meta description. */
  summary: string;
  identify: string[];
  psychology: string[];
  confirmation: string[];
  trade: { entry: string; stopLoss: string; target: string };
  invalidation: string[];
  related: string[];
  diagram: Diagram;
  /** The opposite-direction version, for "both" entries. */
  altDiagram?: Diagram;
  /** Where the concept shows up in Niveshmarg Edge, if it does. */
  inEdge?: { text: string; href: string; label: string };
};

export type Category = {
  slug: CategorySlug;
  name: string;
  short: string;
  intro: string;
  /** SEO */
  title: string;
  description: string;
  keywords: string[];
};
