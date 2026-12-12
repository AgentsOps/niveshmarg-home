import { describe, expect, it } from "vitest";
import { fromUnits, parseDecimal, toUnits } from "@/lib/portfolio/decimal";
import { computePositions, findOversell, heldAt, orderTrades, type Trade } from "@/lib/portfolio/positions";
import { summarize, type Quote } from "@/lib/portfolio/summary";
import { parseTrade } from "@/lib/portfolio/validate";

let nextId = 1;
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 0, 1);
function trade(side: "buy" | "sell", quantity: string, price: number, day: number, extra: Partial<Trade> = {}): Trade {
  return { id: nextId++, symbol: "BTCUSDT", side, quantity, price, fee: 0, executedAt: T0 + day * DAY, note: null, ...extra };
}
const pos = (trades: Trade[], symbol = "BTCUSDT") => computePositions(trades).find((p) => p.symbol === symbol)!;

describe("exact quantities", () => {
  it("parses plain decimals and refuses anything else", () => {
    expect(parseDecimal("1,234.5000")).toBe("1234.5");
    expect(parseDecimal("007")).toBe("7");
    expect(parseDecimal(".5")).toBe("0.5");
    expect(parseDecimal("5.")).toBe("5");
    expect(parseDecimal("0.000000000000000001")).toBe("0.000000000000000001");
    for (const bad of ["", ".", "-1", "1e5", "abc", "1.2.3", "0.0000000000000000001", "1".repeat(21)]) expect(parseDecimal(bad), bad).toBeNull();
  });

  it("adds and subtracts without drift", () => {
    const sum = toUnits("0.1") + toUnits("0.2");
    expect(fromUnits(sum)).toBe("0.3");
    expect(fromUnits(sum - toUnits("0.3"))).toBe("0");
    expect(fromUnits(toUnits("12.5") - toUnits("20"))).toBe("-7.5");
  });
});

describe("positions at average cost", () => {
  it("averages several buys, fees included", () => {
    const p = pos([trade("buy", "1", 100, 0, { fee: 2 }), trade("buy", "3", 200, 1, { fee: 6 })]);
    expect(p.quantity).toBe("4");
    expect(p.costBasis).toBeCloseTo(708);
    expect(p.avgCost).toBeCloseTo(177);
    expect(p.bought).toBeCloseTo(708);
    expect(p.fees).toBe(8);
  });

  it("books a realized gain on a partial sell and keeps the average", () => {
    const p = pos([trade("buy", "2", 100, 0), trade("sell", "0.5", 150, 1, { fee: 1 })]);
    expect(p.quantity).toBe("1.5");
    expect(p.avgCost).toBeCloseTo(100);
    expect(p.costBasis).toBeCloseTo(150);
    expect(p.realized).toBeCloseTo(24); // (150 - 100) × 0.5 - 1
    expect(p.sold).toBeCloseTo(74);
  });

  it("books a loss when selling below the average", () => {
    expect(pos([trade("buy", "1", 100, 0), trade("sell", "1", 80, 1)]).realized).toBeCloseTo(-20);
  });

  it("starts afresh after selling everything", () => {
    const p = pos([trade("buy", "0.1", 100, 0), trade("buy", "0.2", 100, 1), trade("sell", "0.3", 120, 2), trade("buy", "1", 50, 3)]);
    expect(p.quantity).toBe("1");
    expect(p.avgCost).toBeCloseTo(50);
    expect(p.realized).toBeCloseTo(6);
  });

  it("orders by time whatever the input order, then by entry", () => {
    const late = trade("sell", "1", 300, 5);
    const early = trade("buy", "1", 100, 1);
    expect(pos([late, early]).realized).toBeCloseTo(200);
    const a = trade("buy", "1", 1, 1);
    const b = trade("sell", "1", 1, 1);
    expect(orderTrades([b, a]).map((t) => t.id)).toEqual([a.id, b.id]);
  });

  it("keeps coins apart", () => {
    const ps = computePositions([trade("buy", "1", 100, 0), trade("buy", "10", 3, 0, { symbol: "ETHUSDT" })]);
    expect(ps.map((p) => [p.symbol, p.quantity])).toEqual([
      ["BTCUSDT", "1"],
      ["ETHUSDT", "10"],
    ]);
  });
});

describe("oversells", () => {
  it("finds a sell of more than was held at its time", () => {
    const buy = trade("buy", "1", 100, 2);
    const sell = trade("sell", "0.5", 120, 1); // before the buy
    expect(findOversell([buy, sell])).toEqual({ trade: sell, held: "0" });
    expect(findOversell([trade("buy", "0.3", 1, 0), trade("sell", "0.1", 1, 1), trade("sell", "0.2", 1, 2)])).toBeNull();
  });

  it("catches an edit or delete of an earlier buy", () => {
    const buy = trade("buy", "1", 100, 0);
    const sell = trade("sell", "1", 120, 1);
    expect(findOversell([buy, sell])).toBeNull();
    expect(findOversell([{ ...buy, quantity: "0.9" }, sell])?.held).toBe("0.9");
    expect(findOversell([sell])?.trade).toBe(sell);
  });

  it("says how much is held at a date, leaving out the trade being edited", () => {
    const b1 = trade("buy", "1", 100, 0);
    const s1 = trade("sell", "0.25", 100, 2);
    const trades = [b1, s1, trade("buy", "5", 1, 1, { symbol: "ETHUSDT" })];
    expect(heldAt(trades, "BTCUSDT", T0 + DAY)).toBe("1");
    expect(heldAt(trades, "BTCUSDT", T0 + 3 * DAY)).toBe("0.75");
    expect(heldAt(trades, "BTCUSDT", T0 + 3 * DAY, s1.id)).toBe("1");
    expect(heldAt(trades, "BTCUSDT", T0 - 1)).toBe("0");
  });
});

describe("the portfolio at current prices", () => {
  const trades = [trade("buy", "2", 100, 0), trade("sell", "1", 150, 1), trade("buy", "10", 10, 0, { symbol: "ETHUSDT" }), trade("buy", "1", 5, 0, { symbol: "SOLUSDT" }), trade("sell", "1", 4, 1, { symbol: "SOLUSDT" })];
  const quotes = new Map<string, Quote>([
    ["BTCUSDT", { price: 300, changePct: 50 }], // 200 a day ago
    ["ETHUSDT", { price: 10, changePct: 0 }],
  ]);

  it("adds up balance, gains and shares", () => {
    const s = summarize(computePositions(trades), quotes);
    expect(s.balance).toBeCloseTo(400);
    expect(s.costBasis).toBeCloseTo(200);
    expect(s.unrealized).toBeCloseTo(200);
    expect(s.unrealizedPct).toBeCloseTo(100);
    expect(s.realized).toBeCloseTo(49); // BTC +50, SOL -1
    expect(s.invested).toBeCloseTo(305);
    expect(s.totalReturn).toBeCloseTo(249);
    expect(s.open.map((h) => [h.symbol, Math.round(h.share)])).toEqual([
      ["BTCUSDT", 75],
      ["ETHUSDT", 25],
    ]);
    expect(s.closed.map((p) => p.symbol)).toEqual(["SOLUSDT"]);
    expect(s.complete).toBe(true);
  });

  it("gives today's change on what is held now", () => {
    const s = summarize(computePositions(trades), quotes);
    expect(s.dayChange).toBeCloseTo(100); // 1 BTC × (300 - 200)
    expect(s.dayChangePct).toBeCloseTo(100 / 3); // against 300 a day ago
  });

  it("counts a coin bought or sold today only for the time it was held", () => {
    // 1 BTC held all day; 1 more bought today at 250 (fee 2); ETH: 4 of 10 sold today at 12 (fee 1)
    const buy = trade("buy", "1", 250, 2, { fee: 2 });
    const sell = trade("sell", "4", 12, 2, { symbol: "ETHUSDT", fee: 1 });
    const q = new Map<string, Quote>([
      ["BTCUSDT", { price: 300, changePct: 50 }], // 200 a day ago
      ["ETHUSDT", { price: 11, changePct: 10 }], // 10 a day ago
    ]);
    const s = summarize(computePositions([...trades, buy, sell]), q, [buy, sell]);
    // BTC: 2 × 300 − 1 × 200 − 252 = 148; ETH: 6 × 11 − 10 × 10 + 47 = 13
    expect(s.open.find((h) => h.symbol === "BTCUSDT")?.dayChange).toBeCloseTo(148);
    expect(s.dayChange).toBeCloseTo(161);
    // against what was at stake: 200 + 252 for BTC, 100 for ETH
    expect(s.dayChangePct).toBeCloseTo((161 / 552) * 100);
  });

  it("counts a coin sold out today", () => {
    const all = [trade("buy", "1", 100, 0), trade("sell", "1", 130, 2)];
    const s = summarize(computePositions(all), new Map([["BTCUSDT", { price: 150, changePct: 25 }]]), [all[1]]);
    // worth 120 a day ago, sold at 130
    expect(s.open).toEqual([]);
    expect(s.dayChange).toBeCloseTo(10);
  });

  it("leaves out coins without a price, and says so", () => {
    const s = summarize(computePositions(trades), new Map([["BTCUSDT", { price: 300, changePct: 0 }]]));
    expect(s.balance).toBeCloseTo(300);
    expect(s.complete).toBe(false);
    expect(s.open.find((h) => h.symbol === "ETHUSDT")?.value).toBeNull();
  });

  it("is all zeros with no trades", () => {
    const s = summarize([], new Map());
    expect([s.balance, s.totalReturnPct, s.dayChangePct, s.open.length]).toEqual([0, 0, 0, 0]);
  });
});

describe("validating a typed transaction", () => {
  const now = Date.UTC(2026, 11, 11, 12);
  const ok = { symbol: "btcusdt", side: "buy", quantity: "0.5", price: "97,000", fee: "", executedAt: "2026-12-10T10:00:00.000Z", note: "  dip  " };

  it("accepts and tidies a good one", () => {
    expect(parseTrade(ok, now)).toEqual({
      input: { symbol: "BTCUSDT", side: "buy", quantity: "0.5", price: "97000", fee: "0", executedAt: Date.parse(ok.executedAt), note: "dip" },
    });
  });

  it("refuses each bad field", () => {
    const bad: [Record<string, string>, RegExp][] = [
      [{ symbol: "PEPEUSDT" }, /coin/],
      [{ side: "hold" }, /buy or sell/],
      [{ quantity: "0" }, /quantity/],
      [{ quantity: "-1" }, /quantity/],
      [{ price: "0" }, /price/],
      [{ fee: "-2" }, /fee/],
      [{ executedAt: "2026-12-11T13:00:00Z" }, /future/],
      [{ executedAt: "nope" }, /date/],
      [{ executedAt: "2008-01-01T00:00:00Z" }, /early/],
      [{ note: "x".repeat(201) }, /200/],
      [{ quantity: "2000000000000" }, /too large/],
    ];
    for (const [change, msg] of bad) {
      const r = parseTrade({ ...ok, ...change }, now);
      expect("error" in r && r.error, JSON.stringify(change)).toMatch(msg);
    }
  });
});
