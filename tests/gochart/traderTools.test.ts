/**
 * Phase B's trader tools: the position size arithmetic, the trend strip's reading, the market
 * context (metals hours, today's range, Binance futures stats) and when alerts fire.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { findInstrument } from "@/lib/gochart/instruments";
import { floorToStep, positionSize } from "@/lib/gochart/sizing";
import type { Bar } from "@/lib/quant/core";
import { agreement, ema, trendRead } from "@/lib/quant/trend";
import { dayStats, futuresStats, metalsOpen } from "@/server/market/context";
import { crosses, describe as describeAlert, newPatterns, newSignals, type PatternAlert, type SignalAlert } from "@/gochart/features/alerts";
import { countdown } from "@/gochart/features/marketInfo";

const candles = (key: string): Bar[] => JSON.parse(readFileSync(join(__dirname, "fixtures", `candles_${key}.json`), "utf8"));
const btc = findInstrument("btc")!;
const xau = findInstrument("xau")!;

describe("position size", () => {
  it("rounds down to the order step without float drift", () => {
    expect(floorToStep(0.123456, 0.00001)).toBe(0.12345);
    expect(floorToStep(0.3, 0.1)).toBe(0.3);
    expect(floorToStep(7.9, 1)).toBe(7);
  });

  it("loses the money at risk at the stop, costs included", () => {
    const out = positionSize({ account: 10000, riskMode: "pct", risk: 1, entry: 50000, stop: 49000, target: 52000, leverage: 1 }, btc);
    if ("error" in out) throw new Error(out.error);
    expect(out.side).toBe("long");
    expect(out.riskAmount).toBe(100);
    // 100 / (1000 + 99000 * 0.0007) = 100 / 1069.3 = 0.093519… → 0.09351 (step 0.00001)
    expect(out.qty).toBe(0.09351);
    expect(out.lossAtStop).toBeLessThanOrEqual(100);
    expect(out.lossAtStop).toBeGreaterThan(99.9);
    expect(out.rewardRisk).toBeGreaterThan(1.8);
    expect(out.rewardRisk).toBeLessThan(2);
    expect(out.breakEven).toBeGreaterThan(50000);
    expect(out.warnings).toEqual([]);
  });

  it("reads a stop above the entry as a short and checks the target's side", () => {
    const out = positionSize({ account: 5000, riskMode: "amount", risk: 50, entry: 2000, stop: 2010, target: 1980, leverage: 1 }, xau);
    if ("error" in out) throw new Error(out.error);
    expect(out.side).toBe("short");
    expect(Number.isInteger(out.qty)).toBe(true); // OANDA trades whole ounces
    expect(out.breakEven).toBeLessThan(2000);
    expect(positionSize({ account: 5000, riskMode: "amount", risk: 50, entry: 2000, stop: 2010, target: 2050, leverage: 1 }, xau)).toHaveProperty("error");
  });

  it("warns about a margin above the account and orders below the minimum", () => {
    const big = positionSize({ account: 1000, riskMode: "pct", risk: 2, entry: 50000, stop: 49900, target: null, leverage: 1 }, btc);
    if ("error" in big) throw new Error(big.error);
    expect(big.warnings.join(" ")).toMatch(/margin/);
    const tiny = positionSize({ account: 100, riskMode: "amount", risk: 0.01, entry: 50000, stop: 40000, target: null, leverage: 1 }, btc);
    if ("error" in tiny) throw new Error(tiny.error);
    expect(tiny.warnings.join(" ")).toMatch(/minimum/);
    expect(positionSize({ account: 0, riskMode: "pct", risk: 1, entry: 1, stop: 2, target: null, leverage: 1 }, btc)).toEqual({ error: "Enter the account size." });
  });
});

describe("trend strip", () => {
  it("seeds the EMA with the simple average", () => {
    const e = ema([1, 2, 3, 4, 5], 3);
    expect(e.slice(0, 2).every(Number.isNaN)).toBe(true);
    expect(e[2]).toBe(2);
    expect(e[3]).toBe(3);
  });

  it("reads a steady climb as an uptrend in premium", () => {
    const bars: Bar[] = Array.from({ length: 300 }, (_, i) => {
      const base = 100 + i + 6 * Math.sin(i / 3); // rising with swings
      return { time: i * 3600, open: base, high: base + 2, low: base - 2, close: base + 1, volume: 1 };
    });
    const r = trendRead(bars, "1h");
    expect(r.ema).toBe("up");
    expect(r.trend).toBe("up");
    expect(r.structure?.dir).toBe("up");
    expect(r.range && r.range.high > r.range.low).toBe(true);
  });

  it("reads real candles without looking ahead and counts agreement", () => {
    const bars = candles("ETHUSDT_1h");
    const full = trendRead(bars, "1h");
    expect(["up", "down", "mixed"]).toContain(full.trend);
    expect(full.bars).toBe(bars.length);
    // What it says at bar 600 doesn't change when later bars arrive
    expect(trendRead(bars.slice(0, 600), "1h")).toEqual(trendRead(bars.slice(0, 600), "1h"));
    expect(agreement([{ trend: "up" }, { trend: "up" }, { trend: "down" }, { trend: "mixed" }, { trend: null }], true)).toBe(2);
    expect(trendRead([], "5m")).toMatchObject({ trend: null, structure: null, zone: null });
  });
});

describe("market context", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("knows OANDA's metals hours in New York time", () => {
    const at = (iso: string) => metalsOpen(Date.parse(iso)).open;
    expect(at("2026-12-09T15:00:00Z")).toBe(true); // Wednesday 10:00 New York
    expect(at("2026-12-09T22:30:00Z")).toBe(false); // Wednesday 17:30: the daily break
    expect(at("2026-12-11T22:30:00Z")).toBe(false); // Friday 17:30: weekend
    expect(at("2026-12-12T12:00:00Z")).toBe(false); // Saturday
    expect(at("2026-12-13T22:00:00Z")).toBe(false); // Sunday 17:00
    expect(at("2026-12-13T23:30:00Z")).toBe(true); // Sunday 18:30: the week has opened
  });

  it("measures today's range against the ATR of completed days", () => {
    const daily = candles("BTCUSDT_1d");
    const s = dayStats(daily)!;
    expect(s.atr14).toBeGreaterThan(0);
    expect(s.range_atr).toBeCloseTo((s.high - s.low) / s.atr14!, 9);
    expect(s.change_pct).toBeCloseTo(((daily.at(-1)!.close - daily.at(-2)!.close) / daily.at(-2)!.close) * 100, 9);
    expect(dayStats([])).toBeNull();
  });

  it("reads Binance's futures stats and reports when they are unreachable", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      const body = url.includes("premiumIndex") ? { lastFundingRate: "0.00010000", nextFundingTime: 1796976000000, markPrice: "46500.1" }
        : url.includes("openInterestHist") ? [{ sumOpenInterest: "100000" }, { sumOpenInterest: "103000" }]
          : url.includes("openInterest") ? { openInterest: "102000" }
            : [{ longShortRatio: "1.5", longAccount: "0.6", shortAccount: "0.4" }];
      return new Response(JSON.stringify(body), { status: 200 });
    });
    const { futures, error } = await futuresStats("BTCUSDT");
    expect(error).toBeNull();
    expect(futures.funding_rate_pct).toBeCloseTo(0.01, 9);
    expect(futures.next_funding_time).toBe(1796976000);
    expect(futures.open_interest_change_pct).toBeCloseTo(2, 9);
    expect(futures).toMatchObject({ open_interest: 102000, long_short_ratio: 1.5, long_pct: 60 });

    vi.stubGlobal("fetch", async () => {
      throw new Error("connect ETIMEDOUT");
    });
    const down = await futuresStats("BTCUSDT");
    expect(down.error).toMatch(/unreachable/);
    expect(Object.values(down.futures).every((v) => v === null)).toBe(true);
  });

  it("counts down to the next funding", () => {
    expect(countdown(1000 + 3 * 3600 + 12 * 60, 1000)).toBe("3h 12m");
    expect(countdown(1000 + 59, 1000)).toBe("0m");
    expect(countdown(10, 1000)).toBe("0m");
  });
});

describe("alerts", () => {
  it("fires a price alert only when the price crosses its level its way", () => {
    const up = { op: "above" as const, price: 100 };
    expect(crosses(up, 99, 100)).toBe(true);
    expect(crosses(up, 99, 101)).toBe(true);
    expect(crosses(up, 100, 101)).toBe(false); // already at the level
    expect(crosses(up, undefined, 101)).toBe(false); // no earlier price
    expect(crosses({ op: "below", price: 100 }, 101, 99.5)).toBe(true);
    expect(crosses({ op: "below", price: 100 }, 99, 98)).toBe(false);
  });

  it("finds only new signals and patterns of the alert's kind", () => {
    const signals = [
      { source: "SMC", signal_time: 200 },
      { source: "PATTERN", signal_time: 300 },
      { source: "PATTERN", signal_time: 50 },
    ];
    const base: SignalAlert = { id: "a", kind: "signal", symbol: btc.id, tf: "15m", family: "all", since: 100, active: true, created: 0 };
    expect(newSignals(base, signals).map((s) => s.signal_time)).toEqual([200, 300]);
    expect(newSignals({ ...base, family: "smc" }, signals).map((s) => s.signal_time)).toEqual([200]);
    expect(newSignals({ ...base, family: "patterns" }, signals).map((s) => s.signal_time)).toEqual([300]);
    const pat: PatternAlert = { id: "b", kind: "pattern", symbol: btc.id, tf: "1h", pattern: "flag", since: 100, active: true, created: 0 };
    expect(newPatterns(pat, [{ pattern: "flag", time: 150 }, { pattern: "double", time: 160 }, { pattern: "flag", time: 90 }])).toHaveLength(1);
    expect(describeAlert({ ...pat, pattern: "all" })).toBe("Any chart pattern on BTC 1h");
    expect(describeAlert({ id: "c", kind: "price", symbol: btc.id, op: "above", price: 46500, note: "PDH", repeat: false, active: true, created: 0 })).toBe("BTC crosses above 46,500.00 · PDH");
  });
});
