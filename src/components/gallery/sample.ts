/** Made-up but repeatable data for the component gallery (a seeded walk, no Math.random). */
import type { Bar, Point } from "@/components/ui/AreaChart";

function rng(seed: number): () => number {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

/** A walk of `n` points one `stepMs` apart ending at `end`, drifting by `drift` a step. */
export function walk(seed: number, n: number, start: number, vol: number, drift = 0, end = Date.UTC(2026, 11, 11, 12), stepMs = 3_600_000): Point[] {
  const r = rng(seed);
  let v = start;
  return Array.from({ length: n }, (_, i) => {
    v = Math.max(start * 0.2, v * (1 + drift + (r() - 0.5) * vol));
    return { t: end - (n - 1 - i) * stepMs, v };
  });
}

export function volumes(seed: number, points: Point[]): Bar[] {
  const r = rng(seed);
  return points.map((p, i) => ({ t: p.t, v: 40 + r() * 100, tone: i && p.v < points[i - 1].v ? "down" : "up" }));
}

/** A portfolio value with deposits: the dashed "invested" line steps up at each deposit. */
export function portfolio(seed: number): { value: Point[]; invested: Point[] } {
  const days = 90;
  const end = Date.UTC(2026, 11, 11);
  const r = rng(seed);
  let invested = 5000;
  let value = 5000;
  const out: { value: Point[]; invested: Point[] } = { value: [], invested: [] };
  for (let i = 0; i < days; i++) {
    if (i === 30 || i === 60) {
      invested += 2500;
      value += 2500;
    }
    value *= 1 + 0.002 + (r() - 0.5) * 0.05;
    const t = end - (days - 1 - i) * 86_400_000;
    out.value.push({ t, v: value });
    out.invested.push({ t, v: invested });
  }
  return out;
}
