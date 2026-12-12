import { describe, expect, it } from "vitest";
import { lastConfirmedIndex, replayPlan, replaySummary } from "../../scripts/research-trend-alignment";
import type { Bar } from "@/lib/quant/core";

const step = 60;
const bar = (time: number, open = 100, high = 101, low = 99, close = 100): Bar =>
  ({ time, open, high, low, close, volume: 1 });
const plan = { entry_price: 100, stop_loss: 95, tp1: 110, direction: "LONG" as const };

describe("trend alignment research", () => {
  it("only exposes a higher-timeframe candle once it reaches its close", () => {
    const bars = [bar(3600), bar(7200), bar(10800)];
    expect(lastConfirmedIndex(bars, 3600, 7199)).toBe(-1);
    expect(lastConfirmedIndex(bars, 3600, 7200)).toBe(0);
    expect(lastConfirmedIndex(bars, 3600, 10799)).toBe(0);
    expect(lastConfirmedIndex(bars, 3600, 10800)).toBe(1);
  });

  it("ignores a stop and target on the trigger candle and accounts for both sides of trading costs", () => {
    const result = replayPlan(plan, [bar(0, 100, 120, 90), bar(60, 101, 110, 100)], 0, step, 0.07);
    expect(result.kind).toBe("TP1");
    if (result.kind !== "unfilled") expect(result.netR).toBeCloseTo((9 - 0.0007 * 211) / 5);
  });

  it("counts a gap through the bracket as unfilled and stops first on an ambiguous filled bar", () => {
    expect(replayPlan(plan, [bar(0), bar(60, 93, 110, 92)], 0, step, 0)).toEqual({ kind: "unfilled" });
    expect(replayPlan(plan, [bar(0), bar(60, 100, 115, 92)], 0, step, 0)).toEqual({ kind: "STOP", netR: -1, exitAt: 120 });
  });

  it("times out after exactly 100 bars and nets simultaneous exits before calculating drawdown", () => {
    const bars = Array.from({ length: 102 }, (_, i) => bar(i * step));
    bars[101] = bar(101 * step, 100, 120, 99, 119);
    expect(replayPlan(plan, bars, 0, step, 0)).toEqual({ kind: "TIMEOUT", netR: 0, exitAt: 101 * step });
    expect(replaySummary([
      { outcome: { kind: "STOP", netR: -2, exitAt: 120 } },
      { outcome: { kind: "TP1", netR: 1, exitAt: 120 } },
      { outcome: { kind: "unfilled" } },
    ])).toMatchObject({ signals: 3, fills: 2, unfilled: 1, targetBeforeStopPct: 50, maxDrawdownR: 1, netRPerFill: -0.5 });
  });
});
