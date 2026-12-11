/**
 * Elliott Wave counts (src/lib/quant/elliott.ts, Phase C5): hand-built waves with near-misses
 * that break a rule, the mirror, then the recorded candles for causality, the payload and the time.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Bar } from "@/lib/quant/core";
import { buildCyclesPayload } from "@/lib/quant/cycles";
import { detectElliott, EW_KEYS, EW_MARKS } from "@/lib/quant/elliott";

const candles = (key: string): Bar[] => JSON.parse(readFileSync(join(__dirname, "fixtures", `candles_${key}.json`), "utf8"));

/** Bars along straight legs of closes ([to, bars]), each 0.2 beyond its body. */
function build(path: [number, number][], start = 100): Bar[] {
  const closes: number[] = [start];
  for (const [to, n] of path) {
    const from = closes[closes.length - 1];
    for (let i = 1; i <= n; i++) closes.push(from + ((to - from) * i) / n);
  }
  return closes.map((c, i) => {
    const o = i ? closes[i - 1] : c;
    return { time: 1_700_000_000 + i * 900, open: o, close: c, high: Math.max(o, c) + 0.2, low: Math.min(o, c) - 0.2, volume: 10 };
  });
}
const mirror = (bars: Bar[]): Bar[] => bars.map((b) => ({ ...b, open: 300 - b.open, close: 300 - b.close, high: 300 - b.low, low: 300 - b.high }));
const keys = (bars: Bar[], side?: "bull" | "bear") => detectElliott(bars).events.filter((e) => !side || e.side === side).map((e) => e.key);

// after a fall to a 30-bar low: wave 1 +10, 2 −5.5, 3 +16, 4 −6, 5 +10
const IMPULSE: [number, number][] = [[90, 40], [100, 10], [94.5, 6], [110.5, 14], [104.5, 6], [114.5, 10], [105, 10]];
// after a rise to a 40-bar high
const ZIGZAG: [number, number][] = [[130, 40], [120, 10], [125, 6], [115, 10], [124, 10]];
const FLAT: [number, number][] = [[130, 40], [120, 10], [129.8, 10], [119.5, 10], [126, 10]];
const EXPANDED: [number, number][] = [[130, 40], [120, 10], [132, 10], [116, 12], [124, 10]];
const DOUBLE: [number, number][] = [[130, 40], [122, 8], [126, 6], [118, 8], [123, 6], [116, 7], [120, 6], [111, 9], [118, 10]];
const TRIANGLE: [number, number][] = [[130, 40], [120, 10], [127, 8], [122, 6], [126, 5], [123, 4], [133, 10]];

describe("Elliott counts on hand-built waves", () => {
  it("counts a five-wave impulse up, numbered 0 to 5, once wave 5's top is confirmed", () => {
    const ev = detectElliott(build(IMPULSE)).events.find((e) => e.key === "impulse")!;
    expect(ev).toMatchObject({ side: "bull", index: 91 });
    expect(ev.path.map(([i]) => i)).toEqual([40, 50, 56, 70, 76, 86]);
    expect(ev.path[5][1]).toBeCloseTo(114.7, 6);
    expect(ev.quality).toBeGreaterThan(80);
    expect(EW_MARKS.impulse).toEqual(["0", "1", "2", "3", "4", "5"]);
  });

  it("does not count an impulse whose wave 4 enters wave 1, or whose wave 3 is the shortest", () => {
    expect(keys(build([[90, 40], [100, 10], [94.5, 6], [110.5, 14], [99, 10], [114.5, 10], [105, 10]]), "bull")).toEqual([]);
    expect(keys(build([[90, 40], [100, 10], [95, 6], [104, 8], [101, 6], [116, 14], [105, 10]]), "bull")).not.toContain("impulse");
  });

  it("counts the mirror as a five-wave decline", () => {
    expect(keys(mirror(build(IMPULSE)), "bear")).toContain("impulse");
  });

  it("names corrections by their ratios: zigzag, regular flat, expanded flat, double zigzag", () => {
    expect(keys(build(ZIGZAG), "bull")).toEqual(["zigzag"]);
    expect(keys(build(FLAT), "bull")).toEqual(["regular_flat"]);
    expect(keys(build(EXPANDED), "bull")).toEqual(["expanded_flat"]);
    const dbl = detectElliott(build(DOUBLE)).events.filter((e) => e.side === "bull");
    expect(dbl.map((e) => e.key)).toEqual(["zigzag", "double_zigzag"]);
    expect(dbl[1].path).toHaveLength(8);
  });

  it("does not call a fall a correction unless it starts from the highest high of 40 bars", () => {
    // the same zigzag after a fall: no uptrend to correct
    expect(keys(build([[140, 20], [130, 20], [120, 10], [125, 6], [115, 10], [124, 10]], 150), "bull")).toEqual([]);
  });

  it("counts a contracting triangle A to E", () => {
    const tri = detectElliott(build(TRIANGLE)).events.filter((e) => e.side === "bull");
    expect(tri.map((e) => e.key)).toEqual(["contracting_triangle"]);
    expect(tri[0].path).toHaveLength(6);
  });
});

describe("Elliott counts on recorded candles", () => {
  for (const set of ["BTCUSDT_15m", "ETHUSDT_1h", "SOLUSDT_5m", "BTCUSDT_1m"]) {
    it(`never changes a past count when bars are added (${set})`, () => {
      const bars = candles(set);
      const full = detectElliott(bars).events;
      for (const cut of [400, 777, 1100]) {
        expect(detectElliott(bars.slice(0, cut)).events, `${set} cut ${cut}`).toEqual(full.filter((e) => e.index < cut));
      }
    });
  }

  it("draws counts through their lettered swings, in time", () => {
    const bars = candles("ETHUSDT_1h");
    const t0 = performance.now();
    const p = buildCyclesPayload(bars, "1h", "BINANCE:ETHUSDT", { displayBars: 1500 });
    expect(performance.now() - t0).toBeLessThan(500);
    const ew = p.events.filter((e: any) => (EW_KEYS as readonly string[]).includes(e.key));
    expect(ew.length).toBeGreaterThan(5);
    for (const e of ew) {
      expect(e.neutral).toBe(false);
      expect(e.path.length).toBe(EW_MARKS[e.key as keyof typeof EW_MARKS].length);
      expect(e.path.map((q: any) => q.text)).toEqual(EW_MARKS[e.key as keyof typeof EW_MARKS]);
    }
  });
});
