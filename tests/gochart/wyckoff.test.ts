/**
 * Wyckoff structures (src/lib/quant/wyckoff.ts, Phase C4): a hand-built distribution and its
 * mirror (an accumulation), near-misses that must not form a range, then the recorded candles
 * for causality, the payload and the time.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Bar } from "@/lib/quant/core";
import { buildCyclesPayload, CYCLE_KEYS } from "@/lib/quant/cycles";
import { detectWyckoff, WY_KEYS, type WyEvent } from "@/lib/quant/wyckoff";

const candles = (key: string): Bar[] => JSON.parse(readFileSync(join(__dirname, "fixtures", `candles_${key}.json`), "utf8"));

/** Bars along straight legs of closes ([to, bars]), each 0.3 beyond its body, volume 10. */
function build(path: [number, number][], special: Record<number, Partial<Bar>> = {}): Bar[] {
  const closes: number[] = [100];
  for (const [to, n] of path) {
    const from = closes[closes.length - 1];
    for (let i = 1; i <= n; i++) closes.push(from + ((to - from) * i) / n);
  }
  return closes.map((c, i) => {
    const o = i ? closes[i - 1] : c;
    return { time: 1_700_000_000 + i * 900, open: o, close: c, high: Math.max(o, c) + 0.3, low: Math.min(o, c) - 0.3, volume: 10, ...(special[i] || {}) };
  });
}

// a rise, the buying climax (bar 61: high 133 on 4x volume), the reaction to 123.7, a secondary
// test, an upthrust to 133.8, a lower high, the break below 123.7, a lower low and a back-up
const PATH: [number, number][] = [[130, 60], [131, 1], [124, 7], [132, 8], [126, 6], [133.5, 4], [131, 1], [126, 5], [129, 4], [123, 6], [120, 4], [123.4, 4], [115, 8]];
const CLIMAX = { 61: { high: 133, volume: 40 } };
const mirror = (bars: Bar[]): Bar[] => bars.map((b) => ({ ...b, open: 300 - b.open, close: 300 - b.close, high: 300 - b.low, low: 300 - b.high }));
const seq = (events: WyEvent[]) => events.map((e) => `${e.label}@${e.index}`);

describe("Wyckoff on hand-built candles", () => {
  it("reads a distribution in order: BC, AR, ST, UT, LPSY, the break, SOW and the back-up", () => {
    const { events } = detectWyckoff(build(PATH, CLIMAX));
    expect(seq(events)).toEqual(["AR@73", "BC@73", "ST@81", "UT@87", "LPSY@101", "Ice break@102", "Distribution?@102", "SOW@111", "Back to ice@115"]);
    const range = events.find((e) => e.key === "distribution")!;
    expect(range).toMatchObject({ side: "bear", shape: "zone", top: 133, from: 61, quality: 80 });
    expect(range.bottom).toBeCloseTo(123.7, 6);
    expect(events.find((e) => e.key === "climax")).toMatchObject({ top: 133, from: 60 });
    expect(events.find((e) => e.key === "upthrust")!.top).toBeCloseTo(133.8, 6);
  });

  it("reads the mirror as an accumulation with a spring, LPS, JAC, SOS and BUC", () => {
    const { events } = detectWyckoff(mirror(build(PATH, CLIMAX)));
    expect(events.map((e) => `${e.key}:${e.side}`)).toEqual([
      "ar:bull", "climax:bull", "st:bull", "spring:bull", "lps:bull", "jac:bull", "accumulation:bull", "sos:bull", "buc:bull",
    ]);
    expect(seq(events)).toContain("Spring@87");
    expect(seq(events)).toContain("JAC@102");
  });

  it("forms no range without the climax's volume", () => {
    expect(detectWyckoff(build(PATH, { 61: { high: 133 } })).events).toEqual([]);
  });

  it("drops a range that breaks before any secondary test", () => {
    // straight from the reaction low through the bottom: no ST, so no structure
    const bars = build([[130, 60], [131, 1], [124, 7], [128, 4], [118, 8], [112, 8]], CLIMAX);
    const { events } = detectWyckoff(bars);
    expect(events.filter((e) => e.shape === "zone")).toEqual([]);
    expect(events.map((e) => e.key)).toEqual(["ar", "climax"]);
  });
});

describe("Wyckoff on recorded candles", () => {
  for (const set of ["BTCUSDT_15m", "ETHUSDT_1h", "SOLUSDT_5m", "BTCUSDT_1m"]) {
    it(`never changes a past event when bars are added (${set})`, () => {
      const bars = candles(set);
      const full = detectWyckoff(bars).events;
      for (const cut of [400, 777, 1100]) {
        expect(detectWyckoff(bars.slice(0, cut)).events, `${set} cut ${cut}`).toEqual(full.filter((e) => e.index < cut));
      }
    });
  }

  it("builds the Market cycles payload in time, context only", () => {
    const bars = candles("BTCUSDT_15m");
    const t0 = performance.now();
    const p = buildCyclesPayload(bars, "15m", "BINANCE:BTCUSDT", { displayBars: 1500 });
    expect(performance.now() - t0).toBeLessThan(500);
    expect(Object.keys(p.counts).sort()).toEqual([...CYCLE_KEYS].sort());
    expect(p.signals).toEqual([]);
    expect(p.win_rates).toEqual({});
    const wy = p.events.filter((e: any) => (WY_KEYS as readonly string[]).includes(e.key));
    expect(wy.some((e: any) => e.shape === "zone")).toBe(true);
    expect(wy.every((e: any) => e.neutral && e.from_time && e.to_time)).toBe(true);
  });

  it("copes with too few bars", () => {
    expect(detectWyckoff([])).toEqual({ events: [] });
    expect(buildCyclesPayload(build([[101, 5]]), "15m", "X").events).toEqual([]);
  });
});
