import { describe, expect, it } from "vitest";
import { formatQuantity, formatSignedPrice } from "@/lib/format/numbers";
import { csvCell, tradesCsv } from "@/lib/portfolio/csv";
import { applyFilter, filterQuery, istDayStart, parseFilter } from "@/lib/portfolio/filters";
import type { Trade } from "@/lib/portfolio/positions";

const t = (id: number, symbol: string, side: "buy" | "sell", iso: string, extra: Partial<Trade> = {}): Trade => ({
  id,
  symbol,
  side,
  quantity: "1",
  price: 100,
  fee: 0,
  executedAt: Date.parse(iso),
  note: null,
  ...extra,
});

describe("transaction filters", () => {
  it("reads coin, side and India-time days from the URL", () => {
    const f = parseFilter({ coin: "eth", side: "sell", from: "2026-12-01", to: "2026-12-10" });
    expect(f.values).toEqual({ coin: "ETH", side: "sell", from: "2026-12-01", to: "2026-12-10" });
    expect(f.symbol).toBe("ETHUSDT");
    expect(f.from).toBe(Date.parse("2026-11-30T18:30:00Z"));
    expect(f.to).toBe(Date.parse("2026-12-10T18:30:00Z")); // the end of the 10th, India time
  });

  it("ignores values it doesn't know", () => {
    const f = parseFilter(new URLSearchParams("coin=PEPE&side=hold&from=yesterday&to=2026-13-45"));
    expect(f.values).toEqual({ coin: "", side: "", from: "", to: "" });
    expect([f.symbol, f.side, f.from, f.to]).toEqual([undefined, undefined, undefined, undefined]);
    expect(istDayStart("2026-1-1")).toBeUndefined();
  });

  it("keeps matching trades, the to-day included", () => {
    const trades = [t(1, "BTCUSDT", "buy", "2026-12-01T00:00:00Z"), t(2, "ETHUSDT", "sell", "2026-12-10T18:00:00Z"), t(3, "ETHUSDT", "sell", "2026-12-10T19:00:00Z")];
    expect(applyFilter(trades, parseFilter({ coin: "ETH", to: "2026-12-10" })).map((x) => x.id)).toEqual([2]);
    expect(applyFilter(trades, parseFilter({ side: "buy" })).map((x) => x.id)).toEqual([1]);
    expect(applyFilter(trades, parseFilter({})).length).toBe(3);
  });

  it("writes the query back, without empty values", () => {
    expect(filterQuery({ coin: "BTC", side: "", from: "", to: "2026-12-10" })).toBe("?coin=BTC&to=2026-12-10");
    expect(filterQuery({ coin: "", side: "", from: "", to: "" })).toBe("");
  });
});

describe("CSV export", () => {
  it("quotes cells and defuses formulas in text", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("@sum, x")).toBe(`"'@sum, x"`);
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(null)).toBe("");
  });

  it("has a header, one row per trade and totals with fees", () => {
    const csv = tradesCsv([
      t(1, "BTCUSDT", "buy", "2026-12-01T10:00:00Z", { quantity: "0.5", price: 90000, fee: 4.5, note: "=1+1" }),
      t(2, "BTCUSDT", "sell", "2026-12-02T10:00:00Z", { quantity: "0.25", price: 100000, fee: 2 }),
    ]);
    expect(csv.startsWith("﻿Date (UTC),Coin,Pair,Side,Quantity")).toBe(true);
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe("2026-12-01T10:00:00.000Z,BTC,BTCUSDT,buy,0.5,90000,4.5,45004.5,'=1+1");
    expect(lines[2]).toBe("2026-12-02T10:00:00.000Z,BTC,BTCUSDT,sell,0.25,100000,2,24998,");
  });
});

describe("quantity and gain formatting", () => {
  it("shows quantities with up to 8 decimals", () => {
    expect(formatQuantity("1234.5")).toBe("1,234.5");
    expect(formatQuantity("0.123456789012345678")).toBe("0.12345679");
    expect(formatQuantity("0.000000000000000001")).toBe("<0.00000001");
    expect(formatQuantity("0")).toBe("0");
    expect(formatQuantity("abc")).toBe("—");
  });

  it("signs gains in dollars", () => {
    expect(formatSignedPrice(212.4)).toBe("+$212.40");
    expect(formatSignedPrice(-48.1)).toBe("-$48.10");
    expect(formatSignedPrice(-0.001)).toBe("$0.00");
    expect(formatSignedPrice(1234567.891)).toBe("+$1,234,567.89");
  });
});
