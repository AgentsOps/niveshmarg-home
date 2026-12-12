import { describe, expect, it } from "vitest";
import { buildTrades, type JournalFill } from "@/server/journal/build";
import { summarizeJournal } from "@/server/journal/stats";

function fill(
  id: number,
  side: "buy" | "sell",
  quantity: string,
  price: string,
  other: Partial<JournalFill> = {},
): JournalFill {
  return {
    id: String(id),
    externalId: `f${id}`,
    symbol: "BTCUSDT",
    base: "BTC",
    quote: "USDT",
    settle: "USDT",
    market: "perpetual",
    side,
    quantity,
    price,
    fee: "0",
    feeAsset: "USDT",
    realizedPnl: null,
    kind: "trade",
    executedAt: new Date(Date.UTC(2026, 11, 10, 10, id)),
    reduceOnly: false,
    inverseSize: null,
    ...other,
  };
}

describe("building broker trades", () => {
  it("scales in and out and closes exact fractional quantities, including rebates", () => {
    const trades = buildTrades([
      fill(1, "buy", "0.3", "100", { fee: "0.02" }),
      fill(2, "sell", "0.1", "150"),
      fill(3, "buy", "0.4", "60"),
      fill(4, "sell", "0.2", "90", { fee: "-0.01" }),
      fill(5, "sell", "0.4", "80"),
    ]);
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({
      tradeKey: "f1",
      direction: "long",
      quantity: "0.6",
      closedQuantity: "0.7",
      closedAt: fill(5, "sell", "1", "1").executedAt,
      openQuantity: "0",
      entryAvg: "77.142857142857142857",
      exitAvg: "92.857142857142857143",
      fees: "0.01",
      grossPnl: "11",
      netPnl: "10.99",
    });
  });

  it("splits a flip across two trade IDs and allocates fees and reported realised P&L", () => {
    const trades = buildTrades([
      fill(1, "buy", "2", "100"),
      fill(2, "sell", "4", "105", { fee: "0.8", realizedPnl: "10" }),
      fill(3, "buy", "1", "104"),
    ]);
    expect(trades).toHaveLength(2);
    expect(trades[0]).toMatchObject({
      tradeKey: "f1",
      direction: "long",
      netPnl: "9.6",
      exchangePnl: "10",
      parts: [
        { id: "1", quantity: "2" },
        { id: "2", quantity: "2" },
      ],
    });
    expect(trades[1]).toMatchObject({
      tradeKey: "f2",
      direction: "short",
      openQuantity: "1",
      openEntryAvg: "105",
      fees: "0.4",
      exchangePnl: null,
      netPnl: null,
      closedAt: null,
    });
  });

  it("keeps the entry unknown for an unmatched spot sale or explicit liquidation", () => {
    const trades = buildTrades([
      fill(1, "sell", "1", "100", { market: "spot" }),
      fill(2, "buy", "2", "100", { kind: "liquidation" }),
      fill(3, "buy", "1", "75", { market: "spot", fee: "0.01", feeAsset: "BTC" }),
      fill(4, "sell", "1", "100", { market: "spot" }),
    ]);
    expect(trades).toMatchObject([
      { tradeKey: "f1", missingEntry: true, direction: "long", openedAt: null, grossPnl: null, netPnl: null },
      { tradeKey: "f2", missingEntry: true, direction: "short", openedAt: null, grossPnl: null, netPnl: null },
      { tradeKey: "f3", missingEntry: false, fees: "0.75", netPnl: "24.25" },
    ]);
  });

  it("groups matching symbols by settlement and excludes net P&L when fees cannot be converted", () => {
    const trades = buildTrades([
      fill(1, "buy", "1", "100", { settle: "INR", fee: "3", feeAsset: "INR" }),
      fill(2, "sell", "1", "120"),
      fill(3, "sell", "1", "140", { settle: "INR" }),
      fill(4, "buy", "1", "100"),
    ]);
    expect(trades).toMatchObject([
      { tradeKey: "f1", fees: null, grossPnl: "40", netPnl: null },
      { tradeKey: "f2", direction: "short", fees: "0", grossPnl: "20", netPnl: "20" },
    ]);
  });

  it("closes inverse fills by contract size when their base equivalents differ", () => {
    const inverse = { symbol: "BTCUSD", quote: "USD", settle: "BTC", inverseSize: "10", feeAsset: "BTC" };
    const trades = buildTrades([
      fill(1, "buy", "0.1", "100", { ...inverse, fee: "0.001" }),
      fill(2, "sell", "0.05", "200", inverse),
    ]);
    expect(trades).toMatchObject([
      {
        tradeKey: "f1",
        currency: "BTC",
        openQuantity: "0",
        entryAvg: "100",
        exitAvg: "200",
        grossPnl: "0.05",
        netPnl: "0.049",
      },
    ]);
  });
});

it("summarizes only the requested currencies and groups calendar days in IST", () => {
  const results = [
    { closedAt: new Date("2026-12-11T18:29:59Z"), currency: "USD", netPnl: "10" },
    { closedAt: new Date("2026-12-11T18:30:00Z"), currency: "INR", netPnl: "500" },
    { closedAt: new Date("2026-12-11T18:30:01Z"), currency: "USDT", netPnl: "-4" },
  ];
  const stats = summarizeJournal(results, "USD+USDT");
  expect(stats).toMatchObject({
    count: 2,
    net: 6,
    expectancy: 3,
    factor: 2.5,
    winRate: 0.5,
    averageWin: 10,
    averageLoss: -4,
  });
  expect([...stats.days]).toEqual([
    ["2026-12-11", "10"],
    ["2026-12-12", "-4"],
  ]);
  expect(summarizeJournal(results, "INR").net).toBe(500);
});
