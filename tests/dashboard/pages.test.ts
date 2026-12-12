/** The second-level pages' pure parts: returns, market rows, signal filters and the recorder's status. */
import { describe, expect, it } from "vitest";
import { sortCoinRows, type CoinRow } from "@/lib/crypto/rows";
import { computePositions, type Trade } from "@/lib/portfolio/positions";
import { realizedByMonth, returnsByCoin } from "@/lib/portfolio/returns";
import { summarize, type Quote } from "@/lib/portfolio/summary";
import { parseSignalFilter, signalQuery } from "@/lib/signals/filters";
import { INSTRUMENTS } from "@/lib/gochart/instruments";
import { recorderStatus } from "@/server/signals/recorder";

let nextId = 1;
const trade = (side: "buy" | "sell", quantity: string, price: number, at: string, extra: Partial<Trade> = {}): Trade => ({
  id: nextId++,
  symbol: "BTCUSDT",
  side,
  quantity,
  price,
  fee: 0,
  executedAt: Date.parse(at),
  note: null,
  ...extra,
});

describe("returns", () => {
  const trades = [
    trade("buy", "2", 100, "2026-10-01T00:00:00Z"),
    trade("sell", "1", 150, "2026-10-31T19:00:00Z", { fee: 1 }), // 1 Nov 00:30 in India
    trade("sell", "0.5", 80, "2026-11-15T00:00:00Z"),
    trade("buy", "10", 10, "2026-10-01T00:00:00Z", { symbol: "ETHUSDT" }),
    trade("sell", "10", 9, "2026-12-02T00:00:00Z", { symbol: "ETHUSDT" }),
    trade("buy", "1", 5, "2026-12-03T00:00:00Z", { symbol: "SOLUSDT" }),
  ];

  it("books each sell in its month in India's time, adding up to the total realized", () => {
    const months = realizedByMonth(trades);
    expect(months).toEqual([
      { month: "2026-12", realized: -10, sells: 1 },
      { month: "2026-11", realized: 49 - 10, sells: 2 },
    ]);
    const total = computePositions(trades).reduce((a, p) => a + p.realized, 0);
    expect(months.reduce((a, m) => a + m.realized, 0)).toBeCloseTo(total);
  });

  it("gives each coin's total return against what was paid, best first", () => {
    const quotes = new Map<string, Quote>([["BTCUSDT", { price: 120, changePct: 0 }]]);
    const rows = returnsByCoin(summarize(computePositions(trades), quotes));
    expect(rows.map((r) => [r.symbol, r.open, r.total === null ? null : Math.round(r.total * 100) / 100])).toEqual([
      ["BTCUSDT", true, 39 + 10], // realized 39; 0.5 left at avg 100, worth 60
      ["ETHUSDT", false, -10],
      ["SOLUSDT", true, null], // no price now
    ]);
    expect(rows[0].pct).toBeCloseTo((49 / 200) * 100);
  });
});

describe("market rows", () => {
  const row = (pair: string, price: number | null, changePct: number | null, volume: number | null): CoinRow => ({ pair, price, changePct, low: null, high: null, volume, week: [], held: false, watched: false });
  const rows = [row("BTCUSDT", 100, 1, 50), row("ETHUSDT", 10, -2, null), row("SOLUSDT", null, 3, 70)];
  const name = (p: string) => ({ BTCUSDT: "Bitcoin", ETHUSDT: "Ethereum", SOLUSDT: "Solana" })[p] ?? p;

  it("sorts either way, with missing figures last", () => {
    expect(sortCoinRows(rows, "volume", "desc", name).map((r) => r.pair)).toEqual(["SOLUSDT", "BTCUSDT", "ETHUSDT"]);
    expect(sortCoinRows(rows, "volume", "asc", name).map((r) => r.pair)).toEqual(["BTCUSDT", "SOLUSDT", "ETHUSDT"]);
    expect(sortCoinRows(rows, "price", "asc", name).map((r) => r.pair)).toEqual(["ETHUSDT", "BTCUSDT", "SOLUSDT"]);
    expect(sortCoinRows(rows, "name", "desc", name).map((r) => r.pair)).toEqual(["SOLUSDT", "ETHUSDT", "BTCUSDT"]);
  });
});

describe("signal filters", () => {
  it("reads known values and drops the rest", () => {
    const f = parseSignalFilter({ inst: "eth", tf: "15m", source: "smc", status: "open", from: "2026-12-01", to: "2026-12-02", page: "3" });
    expect(f).toMatchObject({ canonicalId: "BINANCE:ETHUSDT", timeframe: "15m", source: "SMC", statuses: ["DETECTED", "ACTIVE"], page: 3 });
    expect(f.from).toBe(Date.parse("2026-12-01T00:00:00+05:30"));
    expect(f.to).toBe(Date.parse("2026-12-03T00:00:00+05:30")); // "to" includes its day
    const junk = parseSignalFilter(new URLSearchParams("inst=DOGE&tf=7m&source=X&status=won&from=yesterday&page=-4"));
    expect(junk).toMatchObject({ canonicalId: undefined, timeframe: undefined, source: undefined, statuses: undefined, from: undefined, page: 1 });
    expect(Object.values(junk.values).every((v) => v === "")).toBe(true);
  });

  it("writes the filter back as a query, with the page", () => {
    const f = parseSignalFilter({ inst: "BTC", status: "STOPPED" });
    expect(signalQuery(f.values)).toBe("?inst=BTC&status=STOPPED");
    expect(signalQuery(f.values, 2)).toBe("?inst=BTC&status=STOPPED&page=2");
    const largerPage = parseSignalFilter({ inst: "BTC", size: "50" });
    expect(signalQuery(largerPage.values, 2, largerPage.size)).toBe("?inst=BTC&size=50&page=2");
    const defaultPage = parseSignalFilter({ size: "25.0" });
    expect(defaultPage.size).toBe(25);
    expect(signalQuery(defaultPage.values, 1, defaultPage.size)).toBe("");
  });
});

describe("recorder status", () => {
  it("lists every scheduled chart, even before the recorder has run", () => {
    const st = recorderStatus({ enabled: false, timeframes: ["15m", "1h"], durable: false });
    expect(st.running).toBe(false);
    expect(st.charts.length).toBe(INSTRUMENTS.length * 2);
    expect(st.charts[0]).toEqual({ instrument: INSTRUMENTS[0].short, canonicalId: INSTRUMENTS[0].id, timeframe: "15m", recordedAt: null, issue: "" });
  });
});
