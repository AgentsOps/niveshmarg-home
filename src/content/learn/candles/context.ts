import { mirror } from "@/lib/candles";
import type { Candle, Diagram, Mark } from "@/content/learn/types";

/** Five falling candles that end near 125: the decline a bullish reversal candle needs. */
export const DOWN: Candle[] = [
  [150, 151, 144, 145],
  [145, 147, 139, 140],
  [140, 141, 133, 134],
  [134, 136, 128, 129],
  [129, 131, 124, 125],
];

/** Five rising candles that end near 130. */
export const UP: Candle[] = [
  [110, 115, 109, 114],
  [114, 119, 113, 118],
  [118, 123, 117, 122],
  [122, 127, 121, 126],
  [126, 131, 125, 130],
];

export const downLine: Mark = {
  t: "line",
  from: [0, 155],
  to: [4, 134],
  tone: "bear",
  dash: true,
  label: "Downtrend",
  labelAt: "start",
};

export const upLine: Mark = {
  t: "line",
  from: [0, 106],
  to: [4, 122],
  tone: "bull",
  dash: true,
  label: "Uptrend",
  labelAt: "start",
  labelPos: "below",
};

/** The bearish twin of a bullish candlestick diagram (and vice versa). */
export const twin = (d: Diagram, rename: Record<string, string>, alt: string) =>
  mirror(d, 270, { Downtrend: "Uptrend", Uptrend: "Downtrend", ...rename }, alt);

/** A bullish candlestick diagram plus its bearish twin, for entries that show both directions. */
export const twins = (d: Diagram, rename: Record<string, string>, alt: string) => ({
  diagram: d,
  altDiagram: twin(d, rename, alt),
});
