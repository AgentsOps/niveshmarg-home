/**
 * The server's market data: the instrument registry, Delta Exchange candles & history cache,
 * OANDA candles and price lines, and the 1m bar builder.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { MinuteBarBuilder } from "@/lib/gochart/barBuilder";
import { findInstrument, instrumentById, toGoChartingInterval } from "@/lib/gochart/instruments";
import { forgetHistory, getHistory } from "@/server/market/history";
import { oandaConfig, oandaGranularity, oandaToCandle, parsePriceLine } from "@/server/market/oanda";
import * as deltaMod from "@/server/market/delta";

describe("instruments", () => {
  it("finds an instrument by canonical id, short name, symbol, or legacy alias", () => {
    expect(findInstrument("CRYPTO:BTCUSD")?.short).toBe("BTC");
    expect(findInstrument("CRYPTO:BTC-USD")?.id).toBe("CRYPTO:BTCUSD");
    expect(findInstrument("BINANCE:BTCUSDT")?.id).toBe("CRYPTO:BTCUSD");
    expect(findInstrument("DELTA:BTCUSD-CRYPTO")?.id).toBe("CRYPTO:BTCUSD");
    expect(findInstrument("btc")?.id).toBe("CRYPTO:BTCUSD");
    expect(findInstrument("xau")?.id).toBe("OANDA:XAUUSD");
    expect(findInstrument("XAG_USD")?.id).toBe("OANDA:XAGUSD");
    expect(findInstrument("CRYPTO%3AETHUSD")?.id).toBe("CRYPTO:ETHUSD");
    expect(findInstrument("doge")).toBeUndefined();
    expect(instrumentById("btc")).toBeUndefined(); // exact ids only
  });

  it("spells days the GoCharting way and falls back to 1D", () => {
    expect(["1d", "1D", "15m", "4h", "2m", ""].map(toGoChartingInterval)).toEqual(["1D", "1D", "15m", "4h", "1D", "1D"]);
  });
});

describe("OANDA", () => {
  it("reads its settings from the environment, practice by default", () => {
    expect(oandaConfig({})).toBeNull();
    expect(oandaConfig({ OANDA_API_TOKEN: "t" })).toEqual({ token: "t", restHost: "https://api-fxpractice.oanda.com", streamHost: "https://stream-fxpractice.oanda.com", accountId: "" });
    expect(oandaConfig({ OANDA_API_TOKEN: "t", OANDA_ENV: "live", OANDA_ACCOUNT_ID: "1-2" })?.restHost).toBe("https://api-fxtrade.oanda.com");
  });

  it("maps timeframes, candles and price lines", () => {
    expect(["1m", "4h", "1d", "2m"].map(oandaGranularity)).toEqual(["M1", "H4", "D", null]);
    expect(oandaToCandle({ time: "1796972400.000000000", volume: 42, mid: { o: "1", h: "2", l: "0.5", c: "1.5" } }))
      .toEqual({ time: 1796972400, open: 1, high: 2, low: 0.5, close: 1.5, volume: 42 });
    expect(oandaToCandle({ time: "1796972400.000000000", complete: false, mid: { o: "1", h: "2", l: "0.5", c: "1.5" } }))
      .toMatchObject({ complete: false });
    expect(parsePriceLine('{"type":"PRICE","instrument":"XAU_USD","time":"1796972400.250000000","bids":[{"price":"3663.50"}],"asks":[{"price":"3664.10"}]}'))
      .toMatchObject({ instrument: "XAU_USD", price: 3663.8, timeMs: 1796972400250, spread: expect.closeTo(0.6, 9) });
    expect(parsePriceLine('{"type":"HEARTBEAT","time":"1"}')).toBeNull();
    expect(parsePriceLine("not json")).toBeNull();
  });
});

describe("MinuteBarBuilder", () => {
  it("builds the forming 1m bar, closes it when the minute rolls over, drops late prices", () => {
    const b = new MinuteBarBuilder();
    const m = Date.UTC(2026, 11, 11, 7, 0, 0);
    const first = b.push(10, m + 1000)!;
    expect(first.closed).toBeNull();
    expect(first.tick.bar).toEqual({ timestamp: new Date(m).toISOString(), open: 10, high: 10, low: 10, close: 10, volume: 1 });
    b.push(12, m + 20000);
    const third = b.push(9, m + 40000)!;
    expect(third.tick.bar).toMatchObject({ high: 12, low: 9, close: 9, volume: 3 });
    const next = b.push(11, m + 61000)!;
    expect(next.closed).toMatchObject({ open: 10, high: 12, low: 9, close: 9, volume: 3 });
    expect(next.tick.bar.timestamp).toBe(new Date(m + 60000).toISOString());
    expect(b.push(5, m + 30000)).toBeNull();
  });

  it("closes a minute that ended with no new price, and won't reopen it", () => {
    const b = new MinuteBarBuilder();
    const m = Date.UTC(2026, 11, 11, 7, 0, 0);
    b.push(10, m + 1000);
    expect(b.closeIfDue(m + 59000)).toBeNull();
    expect(b.closeIfDue(m + 60500)).toMatchObject({ close: 10 });
    expect(b.push(11, m + 59500)).toBeNull();
    expect(b.push(11, m + 61000)?.closed).toBeNull();
  });
});

describe("history cache", () => {
  afterEach(() => vi.restoreAllMocks());

  it("serves the newest page from cache for a few seconds, older pages for longer, and forgets on demand", async () => {
    let calls = 0;
    vi.spyOn(deltaMod, "fetchDeltaCandles").mockImplementation(async () => {
      calls += 1;
      return [
        { time: 60, open: 1, high: 2, low: 0.5, close: 1, volume: 10 },
        { time: 120, open: 1, high: 2, low: 0.5, close: 1, volume: 10 },
      ];
    });
    const inst = findInstrument("sol")!;
    forgetHistory(inst);
    const now = 1_000_000;
    await getHistory(inst, "1m", 2, null, now);
    await getHistory(inst, "1m", 2, null, now + 2000);
    expect(calls).toBe(1);
    await getHistory(inst, "1m", 2, null, now + 3500);
    expect(calls).toBe(2);
    await getHistory(inst, "1m", 2, 180, now);
    await getHistory(inst, "1m", 2, 180, now + 60_000);
    expect(calls).toBe(3);
    expect(forgetHistory(inst, "1m")).toBe(2);
    await getHistory(inst, "1m", 2, 180, now + 60_000);
    expect(calls).toBe(4);
  });

  it("never caches a failure", async () => {
    let calls = 0;
    vi.spyOn(deltaMod, "fetchDeltaCandles").mockImplementation(async () => {
      calls += 1;
      throw new Error("Crypto market feed is unreachable");
    });
    const inst = findInstrument("eth")!;
    forgetHistory(inst);
    await expect(getHistory(inst, "5m", 2, null, 5)).rejects.toThrow("unreachable");
    await expect(getHistory(inst, "5m", 2, null, 6)).rejects.toThrow("unreachable");
    expect(calls).toBe(2);
  });
});
