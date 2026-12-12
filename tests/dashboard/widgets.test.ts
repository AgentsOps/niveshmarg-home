/** The dashboard's pure parts: the performance curve, allocation groups, signal helpers and search. */
import { describe, expect, it } from "vitest";
import { paletteItems, searchPalette } from "@/components/shell/CommandPalette";
import { groupHoldings } from "@/lib/portfolio/allocation";
import { buildCurve, curveWindow, INTERVAL_MS, pairsInWindow, type CloseCandle, type CurveWindow } from "@/lib/portfolio/curve";
import { computePositions, type Trade } from "@/lib/portfolio/positions";
import { summarize } from "@/lib/portfolio/summary";
import { instrumentName, istDayStart, pickBestSetup } from "@/lib/signals/digest";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 11, 12, 0, 0);
let nextId = 1;
const trade = (side: "buy" | "sell", quantity: string, price: number, at: number, extra: Partial<Trade> = {}): Trade => ({
  id: nextId++,
  symbol: "BTCUSDT",
  side,
  quantity,
  price,
  fee: 0,
  executedAt: at,
  note: null,
  ...extra,
});

/** Hourly candles opening from `from` (ms), closes from `price(i)`. */
const hourly = (from: number, n: number, price: (i: number) => number): CloseCandle[] => Array.from({ length: n }, (_, i) => ({ time: (from + i * HOUR) / 1000, close: price(i) }));

describe("curve window", () => {
  it("uses the range's interval and starts no earlier than the first trade", () => {
    const w = curveWindow("1W", NOW - 30 * DAY, NOW);
    expect(w.interval).toBe("1h");
    expect(w.step).toBe(HOUR);
    expect(w.start).toBe(NOW - 7 * DAY);
    expect(w.candles).toBe(7 * 24 + 2);

    const young = curveWindow("1Y", NOW - 2 * DAY - 5 * 60_000, NOW);
    expect(young.interval).toBe("1d");
    expect(young.start).toBe(Math.floor((NOW - 2 * DAY - 5 * 60_000) / DAY) * DAY);
  });

  it("picks ALL's interval from the history's length and keeps points under the cap", () => {
    expect(curveWindow("ALL", NOW - 20 * HOUR, NOW).interval).toBe("5m");
    expect(curveWindow("ALL", NOW - 10 * DAY, NOW).interval).toBe("1h");
    const long = curveWindow("ALL", NOW - 1500 * DAY, NOW);
    expect(long.interval).toBe("1d");
    expect(long.step % INTERVAL_MS["1d"]).toBe(0);
    expect((NOW - long.start) / long.step).toBeLessThanOrEqual(400);
  });

  it("starts a full range exactly one span ago, and a younger portfolio on a step boundary", () => {
    const now = NOW + 7 * 60_000;
    expect(curveWindow("1D", null, now).start).toBe(now - DAY);
    const young = curveWindow("1D", now - 3 * HOUR - 60_000, now);
    expect(young.start % young.step).toBe(0);
    expect(young.start).toBeLessThanOrEqual(now - 3 * HOUR - 60_000);
  });
});

describe("performance curve", () => {
  const start = NOW - 6 * HOUR;
  const window: CurveWindow = { start, interval: "1h", step: HOUR, candles: 8 };
  // BTC: 100 an hour before the window, then 100, 110, 120 … each hour
  const closes = { BTCUSDT: hourly(start - HOUR, 8, (i) => 100 + Math.max(0, i - 1) * 10) };

  it("values what was held at each point, beside what it cost", () => {
    const trades = [trade("buy", "2", 100, start - DAY, { fee: 4 })];
    const c = buildCurve(trades, closes, window, NOW);
    expect(c.points.map((p) => p.t)).toEqual([0, 1, 2, 3, 4, 5, 6].map((h) => start + h * HOUR));
    // at start the last candle that opened before it closed at 100 (the one before the window)
    expect(c.points[0].v).toBe(200);
    expect(c.points[2].v).toBe(2 * 110);
    expect(c.invested.every((p) => p.v === 204)).toBe(true);
    expect(c.bars).toEqual([]);
  });

  it("uses the live price for the last point, and a given price for the first", () => {
    const c = buildCurve([trade("buy", "1", 100, start - DAY)], closes, window, NOW, { live: { BTCUSDT: 999 }, start: { BTCUSDT: 90 } });
    expect(c.points[c.points.length - 1]).toEqual({ t: NOW, v: 999 });
    expect(c.points[0]).toEqual({ t: start, v: 90 });
    expect(c.points[1].v).toBe(100); // candles again after the first point
    expect(c.gain).toBeCloseTo(999 - 90);
  });

  it("nets out money put in and taken out of the gain", () => {
    const trades = [
      trade("buy", "1", 100, start - DAY),
      trade("buy", "1", 120, start + 2.5 * HOUR, { fee: 2 }), // put in 122
      trade("sell", "1", 150, start + 4.5 * HOUR, { fee: 1 }), // took out 149
    ];
    const c = buildCurve(trades, closes, window, NOW, { live: { BTCUSDT: 160 } });
    // start 100; end 1 × 160; flows +122 −149
    expect(c.gain).toBeCloseTo(160 - 100 - 122 + 149);
    expect(c.gainPct).toBeCloseTo(((160 - 100 - 122 + 149) / (100 + 122)) * 100);
    expect(c.bars).toEqual([
      { t: start + 3 * HOUR, v: 122, tone: "up" },
      { t: start + 5 * HOUR, v: 149, tone: "down" },
    ]);
    // average cost (100 + 122) / 2 = 111 a coin; one left after the sell
    expect(c.invested[c.invested.length - 1].v).toBeCloseTo(111);
  });

  it("starts at nothing before the first buy, and ranges only over time something was held", () => {
    const trades = [trade("buy", "1", 110, start + 1.5 * HOUR)];
    const c = buildCurve(trades, closes, window, NOW);
    expect(c.points[0].v).toBe(0);
    expect(c.points[1].v).toBe(0);
    expect(c.low).toBe(110); // bought at 1.5h: the 2h point uses the candle that closed at 110
    expect(c.high).toBe(150);
  });

  it("holds a coin at its last known price when its candles are missing", () => {
    const trades = [trade("buy", "1", 100, start - DAY), trade("buy", "2", 5, start - DAY, { symbol: "XRPUSDT" })];
    const c = buildCurve(trades, closes, window, NOW);
    // no XRP candles at all: valued at its cost, 5 a coin
    expect(c.points[0].v).toBe(100 + 10);
  });

  it("gives 1D the same gain as the portfolio's today", () => {
    const trades = [
      trade("buy", "2", 100, NOW - 3 * DAY),
      trade("buy", "10", 20, NOW - 2 * DAY, { symbol: "ETHUSDT" }),
      trade("buy", "1", 140, NOW - 5 * HOUR, { fee: 1 }),
      trade("sell", "4", 23, NOW - 2 * HOUR, { symbol: "ETHUSDT", fee: 0.5 }),
    ];
    const quotes = { BTCUSDT: { price: 150, changePct: 25 }, ETHUSDT: { price: 22, changePct: 10 } };
    const w = curveWindow("1D", NOW - 3 * DAY, NOW);
    const live = { BTCUSDT: 150, ETHUSDT: 22 };
    const dayAgo = { BTCUSDT: 120, ETHUSDT: 20 };
    const candles = { BTCUSDT: hourly(NOW - 2 * DAY, 48, () => 130), ETHUSDT: hourly(NOW - 2 * DAY, 48, () => 21) };
    const c = buildCurve(trades, candles, w, NOW, { live, start: dayAgo });
    const recent = trades.filter((t) => t.executedAt > NOW - DAY);
    const s = summarize(computePositions(trades), new Map(Object.entries(quotes)), recent);
    expect(c.gain).toBeCloseTo(s.dayChange);
    expect(c.gainPct).toBeCloseTo(s.dayChangePct);
  });

  it("knows which coins were held during the window", () => {
    const trades = [
      trade("buy", "1", 1, start - DAY, { symbol: "ETHUSDT" }),
      trade("sell", "1", 1, start - HOUR, { symbol: "ETHUSDT" }),
      trade("buy", "1", 1, start - DAY, { symbol: "SOLUSDT" }),
      trade("buy", "1", 1, start + HOUR, { symbol: "XRPUSDT" }),
    ];
    expect(pairsInWindow(trades, start)).toEqual(["SOLUSDT", "XRPUSDT"]);
  });
});

describe("allocation groups", () => {
  const holdings = [
    { symbol: "ETHUSDT", value: 300 },
    { symbol: "SOLUSDT", value: 200 },
    { symbol: "BTCUSDT", value: 400 },
    { symbol: "XRPUSDT", value: null },
  ];
  it("groups by coin, largest first, leaving out coins without a value", () => {
    expect(groupHoldings(holdings, "coin").map((g) => [g.label, g.value, g.symbol])).toEqual([
      ["Bitcoin", 400, "BTC"],
      ["Ethereum", 300, "ETH"],
      ["Solana", 200, "SOL"],
    ]);
  });
  it("adds up coins of a category", () => {
    expect(groupHoldings(holdings, "category").map((g) => [g.label, g.value])).toEqual([
      ["Smart contracts", 500],
      ["Store of value", 400],
    ]);
  });
});

describe("signal helpers", () => {
  it("finds midnight in India", () => {
    // 11 Dec 2026 12:00 UTC is 17:30 IST; that day began at 10 Dec 18:30 UTC
    expect(new Date(istDayStart(NOW)).toISOString()).toBe("2026-12-10T18:30:00.000Z");
    // 19:00 UTC is already the next IST day
    expect(new Date(istDayStart(Date.UTC(2026, 11, 11, 19))).toISOString()).toBe("2026-12-11T18:30:00.000Z");
  });

  it("names instruments briefly", () => {
    expect(instrumentName("BINANCE:BTCUSDT")).toBe("BTC");
    expect(instrumentName("OANDA:XAUUSD")).toBe("XAUUSD");
  });

  it("ranks setups by win rate among those with enough finished signals", () => {
    const best = pickBestSetup([
      { source: "SMC", setupKey: "a", label: "A", hits: 2, stops: 0 }, // too few
      { source: "ICT", setupKey: "b", label: "B", hits: 6, stops: 4 },
      { source: "PATTERN", setupKey: "c", label: "C", hits: 3, stops: 2 },
      { source: "PATTERN", setupKey: "d", label: "D", hits: 9, stops: 6 }, // same 60% as C, more signals
    ]);
    expect(best).toMatchObject({ label: "D", winRate: 60 });
    expect(pickBestSetup([{ source: "SMC", setupKey: "a", label: "A", hits: 1, stops: 1 }])).toBeNull();
  });
});

describe("search", () => {
  it("lists admin pages for admins only", () => {
    const admin = paletteItems("admin").map((i) => i.href);
    const trader = paletteItems("trader").map((i) => i.href);
    expect(admin).toContain("/admin/users");
    expect(trader).not.toContain("/admin/users");
    expect(trader).toEqual(expect.arrayContaining(["/dashboard", "/dashboard/portfolio", "/account", "/go/chart/BINANCE:BTCUSDT"]));
  });

  it("finds by every word, labels starting with the query first", () => {
    const items = paletteItems("trader");
    expect(searchPalette(items, "eth").map((i) => i.label)).toEqual(["Ethereum chart"]);
    expect(searchPalette(items, "chart sol").map((i) => i.label)).toEqual(["Solana chart"]);
    expect(searchPalette(items, "port")[0].label).toBe("Portfolio");
    expect(searchPalette(items, "zzz")).toEqual([]);
    expect(searchPalette(items, "  ").length).toBe(items.length);
  });
});
