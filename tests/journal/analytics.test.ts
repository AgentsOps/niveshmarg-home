import { describe, expect, it } from "vitest";
import { journalAnalytics, journalAnalyticsWindow } from "@/server/journal/analytics";
import type { JournalAnalyticsTrade } from "@/server/journal/store";

const now = new Date("2026-12-11T18:30:00Z");
const window = journalAnalyticsWindow("30", now);

function trade(closedAt: string, netPnl: string, fields: Partial<JournalAnalyticsTrade> = {}): JournalAnalyticsTrade {
  return {
    closedAt: new Date(closedAt),
    netPnl,
    currency: "USD",
    symbol: "BTCUSD",
    direction: "long",
    setup: null,
    ...fields,
  };
}

describe("dashboard journal analytics", () => {
  it("uses inclusive IST calendar days for both ranges", () => {
    expect(window).toEqual({
      from: "2026-11-13",
      to: "2026-12-12",
      start: Date.parse("2026-11-12T18:30:00Z"),
      end: Date.parse("2026-12-12T18:29:59.999Z"),
    });
    expect(journalAnalyticsWindow("90", now).from).toBe("2026-09-14");
    expect(journalAnalyticsWindow("30", new Date(now.getTime() - 1)).to).toBe("2026-12-11");
  });

  it("keeps currencies separate and identifies the maximum peak-to-trough loss after recovery", () => {
    const trades = [
      trade("2026-11-18T08:00Z", "80"),
      trade("2026-11-19T08:00Z", "-50", { direction: "short" }),
      trade("2026-11-20T08:00Z", "500", { currency: "INR" }),
      trade("2026-11-21T08:00Z", "-20", { symbol: "ETHUSD", setup: "Breakout" }),
      trade("2026-11-22T08:00Z", "35", { symbol: "ETHUSD", setup: "Breakout" }),
    ];
    const result = journalAnalytics(trades, "", "symbol", window)!;
    expect(result).toMatchObject({
      currencies: ["USD", "INR"],
      currency: "USD",
      count: 4,
      net: 45,
      winRate: 0.5,
      factor: 115 / 70,
      currentDrawdown: 35,
      maximumDrawdown: 70,
      peakToTrough: {
        peakAt: Date.parse("2026-11-18T08:00Z"),
        troughAt: Date.parse("2026-11-21T08:00Z"),
      },
      breakdown: [
        { key: "BTCUSD", count: 2, net: 30, average: 15 },
        { key: "ETHUSD", count: 2, net: 15, average: 7.5 },
      ],
    });
    expect(result.points.map(({ v }) => v)).toEqual([0, 80, 30, 10, 45, 45]);
    expect(result.peaks.map(({ v }) => v)).toEqual([0, 80, 80, 80, 80, 80]);
    expect(journalAnalytics(trades, "INR", "setup", window)).toMatchObject({
      count: 1,
      net: 500,
      currentDrawdown: 0,
      maximumDrawdown: 0,
      peakToTrough: null,
      breakdown: [{ key: null, count: 1, net: 500, average: 500 }],
    });
    expect(journalAnalytics(trades, "missing", "direction", window)?.breakdown).toEqual([
      { key: "long", count: 3, net: 95, average: 95 / 3 },
      { key: "short", count: 1, net: -50, average: -50 },
    ]);
  });

  it("counts an initial loss from zero and nets simultaneous closes at one chart point", () => {
    const trades = [
      trade("2026-11-17T08:00Z", "-0.3"),
      trade("2026-11-18T08:00Z", "-0.1"),
      trade("2026-11-18T08:00Z", "0.2"),
      trade("2026-11-19T08:00Z", "0.2"),
    ];
    expect(journalAnalytics(trades, "", "setup", window)).toMatchObject({
      count: 4,
      net: 0,
      currentDrawdown: 0,
      maximumDrawdown: 0.3,
      peakToTrough: { peakAt: window.start, troughAt: Date.parse("2026-11-17T08:00Z") },
    });
    expect(journalAnalytics([], "", "setup", window)).toBeNull();
  });
});
