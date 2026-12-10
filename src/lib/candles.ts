import type { Candle, Diagram, Mark, Pt, Tone } from "@/content/learn/types";

/** Small seeded PRNG (mulberry32), so generated charts are identical on every build. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Turns a price path given by a few key points into candles, one per index from the first
 * point to the last. Closes follow the path with a little noise, which fades out near key
 * points; a key point that is a local peak (or trough) becomes that candle's exact high (or low),
 * so annotations drawn at key-point prices line up with the wicks.
 */
export function candlesFromPath(points: Pt[], { seed = 7, vol = 1.6 }: { seed?: number; vol?: number } = {}): Candle[] {
  const rand = rng(seed);
  const first = points[0][0];
  const last = points[points.length - 1][0];
  const priceAt = (i: number) => {
    for (let k = 1; k < points.length; k++) {
      const [x0, y0] = points[k - 1];
      const [x1, y1] = points[k];
      if (i <= x1) return y0 + ((y1 - y0) * (i - x0)) / (x1 - x0 || 1);
    }
    return points[points.length - 1][1];
  };
  const keyAt = new Map(points.map(([x, y], k) => [x, { y, k }]));

  const out: Candle[] = [];
  let prevClose = points[0][1];
  for (let i = first; i <= last; i++) {
    const near = Math.min(...points.map(([x]) => Math.abs(x - i)));
    const noise = (rand() - 0.5) * 2 * vol * Math.min(1, near / 2);
    let c = priceAt(i) + noise;
    const o = prevClose;
    let h = Math.max(o, c) + rand() * vol * 0.8;
    let l = Math.min(o, c) - rand() * vol * 0.8;

    const key = keyAt.get(i);
    if (key && key.k > 0 && key.k < points.length - 1) {
      const before = points[key.k - 1][1];
      const after = points[key.k + 1][1];
      if (key.y > before && key.y > after) {
        h = key.y;
        c = Math.min(c, key.y - vol * 0.5);
        l = Math.min(l, Math.min(o, c) - rand() * vol * 0.5);
      } else if (key.y < before && key.y < after) {
        l = key.y;
        c = Math.max(c, key.y + vol * 0.5);
        h = Math.max(h, Math.max(o, c) + rand() * vol * 0.5);
      }
    }
    h = Math.max(h, o, c);
    l = Math.min(l, o, c);
    out.push([o, h, l, c]);
    prevClose = c;
  }
  return out;
}

const FLIP_TONE: Record<Tone, Tone> = { bull: "bear", bear: "bull", acc: "acc", muted: "muted" };

/**
 * The upside-down version of a diagram: a double top becomes a double bottom, a bullish
 * order block a bearish one. Prices are reflected around `axis`; label text is swapped
 * through `rename` (whole-label matches) so "Top 1" can become "Bottom 1".
 */
export function mirror(d: Diagram, axis: number, rename: Record<string, string> = {}, alt?: string): Diagram {
  const f = (p: number) => axis - p;
  const fp = ([i, p]: Pt): Pt => [i, f(p)];
  const r = (s?: string) => (s === undefined ? s : (rename[s] ?? s));
  const candles = d.candles.map(([o, h, l, c]): Candle => [f(o), f(l), f(h), f(c)]);
  const marks = d.marks.map((m): Mark => {
    switch (m.t) {
      case "line":
        return {
          ...m,
          from: fp(m.from),
          to: fp(m.to),
          tone: m.tone && FLIP_TONE[m.tone],
          label: r(m.label),
          labelPos: m.labelPos === "below" ? "above" : "below",
        };
      case "zone":
        return { ...m, y1: f(m.y2), y2: f(m.y1), tone: m.tone && FLIP_TONE[m.tone], label: r(m.label) };
      case "label":
        return {
          ...m,
          at: fp(m.at),
          text: r(m.text) as string,
          tone: m.tone && FLIP_TONE[m.tone],
          pos: m.pos === "below" ? "above" : "below",
        };
      case "arrow":
        return { ...m, from: fp(m.from), to: fp(m.to), tone: m.tone && FLIP_TONE[m.tone], label: r(m.label) };
      case "level":
        return { ...m, y: f(m.y), label: r(m.label) };
      default:
        return m;
    }
  });
  return { candles, marks, alt: alt ?? d.alt };
}

type PathOpts = { seed?: number; vol?: number };

/** A chart-pattern diagram whose candles are generated from a key-point path. */
export function pathChart(path: Pt[], marks: Mark[], alt: string, opts: PathOpts = {}): Diagram {
  return { candles: candlesFromPath(path, opts), marks, alt };
}

/**
 * The opposite-direction twin of a path chart. Marks are mirrored like `mirror()`, but the
 * candles are regenerated from the mirrored path with a new seed, so the twin is not just
 * the same chart upside down.
 */
export function mirrorPath(
  d: Diagram,
  path: Pt[],
  axis: number,
  rename: Record<string, string>,
  alt: string,
  opts: PathOpts = {},
): Diagram {
  return {
    ...mirror(d, axis, rename, alt),
    candles: candlesFromPath(
      path.map(([i, p]): Pt => [i, axis - p]),
      opts,
    ),
  };
}

type Twin = { axis: number; rename?: Record<string, string>; alt: string; seed?: number };

/**
 * A bullish path chart and its bearish twin, for entries that show both directions. The twin's
 * candles are regenerated from the mirrored path (seed defaults to the bullish seed + 1).
 */
export function pathPair(
  path: Pt[],
  marks: Mark[],
  alt: string,
  twin: Twin,
  opts: PathOpts = {},
): { diagram: Diagram; altDiagram: Diagram } {
  const diagram = pathChart(path, marks, alt, opts);
  const altDiagram = mirrorPath(diagram, path, twin.axis, twin.rename ?? {}, twin.alt, {
    ...opts,
    seed: twin.seed ?? (opts.seed ?? 7) + 1,
  });
  return { diagram, altDiagram };
}

/** A hand-drawn diagram and its mirror image, for entries that show both directions. */
export function pair(d: Diagram, twin: Twin): { diagram: Diagram; altDiagram: Diagram } {
  return { diagram: d, altDiagram: mirror(d, twin.axis, twin.rename ?? {}, twin.alt) };
}
