/**
 * The server's market data: the instrument registry, Binance klines (paging, host fallback),
 * OANDA candles and price lines, the 1m bar builder and the history cache.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { MinuteBarBuilder } from "@/lib/gochart/barBuilder";
import { findInstrument, instrumentById, toGoChartingInterval } from "@/lib/gochart/instruments";
import { fetchBinanceKlines, klineToCandle } from "@/server/market/binance";
import { forgetHistory, getHistory } from "@/server/market/history";
import { oandaConfig, oandaGranularity, oandaToCandle, parsePriceLine } from "@/server/market/oanda";

describe("instruments", () => {
  it("finds an instrument by canonical id, short name or symbol, any case", () => {
    expect(findInstrument("BINANCE:BTCUSDT")?.short).toBe("BTC");
    expect(findInstrument("btc")?.id).toBe("BINANCE:BTCUSDT");
    expect(findInstrument("xau")?.id).toBe("OANDA:XAUUSD");
    expect(findInstrument("XAG_USD")?.id).toBe("OANDA:XAGUSD");
    expect(findInstrument("BINANCE%3AETHUSDT")?.id).toBe("BINANCE:ETHUSDT");
    expect(findInstrument("doge")).toBeUndefined();
    expect(instrumentById("btc")).toBeUndefined(); // exact ids only
  });

  it("spells days the GoCharting way and falls back to 1D", () => {
    expect(["1d", "1D", "15m", "4h", "2m", ""].map(toGoChartingInterval)).toEqual(["1D", "1D", "15m", "4h", "1D", "1D"]);
  });
});

const kline = (t: number, close = 1) => [t * 1000, "1", "2", "0.5", String(close), "10", t * 1000 + 59999, "0", 1, "0", "0", "0"];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("Binance klines", () => {
  it("maps a kline row and rejects a bad one", () => {
    expect(klineToCandle(kline(100, 1.5))).toEqual({ time: 100, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 });
    expect(klineToCandle(["x"])).toBeNull();
  });

  it("marks a Binance snapshot taken before the reported close as incomplete", async () => {
    const minuteStart = Math.floor(Date.now() / 60_000) * 60;
    const fetcher = async () => json([kline(minuteStart - 60), kline(minuteStart + 60)]);
    const [closed, forming] = await fetchBinanceKlines("BTCUSDT", "1m", 2, null, fetcher);
    expect(closed.complete).toBeUndefined();
    expect(forming.complete).toBe(false);
  });

  it("pages backwards past 1000 rows and keeps only bars before `before`", async () => {
    const urls: string[] = [];
    const fetcher = async (url: string) => {
      urls.push(url);
      const end = Number(new URL(url).searchParams.get("endTime")) / 1000 || 3000 * 60;
      const limit = Number(new URL(url).searchParams.get("limit"));
      const rows = [];
      for (let i = limit - 1; i >= 0; i--) rows.push(kline(Math.floor(end / 60) * 60 - i * 60));
      return json(rows);
    };
    const candles = await fetchBinanceKlines("BTCUSDT", "1m", 1500, 180000, fetcher);
    expect(candles).toHaveLength(1500);
    expect(candles[candles.length - 1].time).toBeLessThan(180000);
    expect(new Set(candles.map((c) => c.time)).size).toBe(1500);
    expect(urls).toHaveLength(2);
    expect(new URL(urls[0]).searchParams.get("limit")).toBe("1000");
    expect(new URL(urls[1]).searchParams.get("limit")).toBe("500");
  });

  it("tries the next host when one is blocked or unreachable, and remembers it", async () => {
    const hosts: string[] = [];
    let call = 0;
    const fetcher = async (url: string) => {
      hosts.push(new URL(url).host);
      call += 1;
      if (call === 1) throw new Error("timeout");
      return json([kline(60)]);
    };
    await fetchBinanceKlines("BTCUSDT", "1m", 1, null, fetcher);
    await fetchBinanceKlines("BTCUSDT", "1m", 1, null, fetcher);
    expect(hosts).toEqual(["data-api.binance.vision", "api.binance.com", "api.binance.com"]);
  });

  it("doesn't retry a request Binance rejects as bad", async () => {
    let calls = 0;
    const fetcher = async () => {
      calls += 1;
      return json({ code: -1121, msg: "Invalid symbol." }, 400);
    };
    await expect(fetchBinanceKlines("NOPE", "1m", 1, null, fetcher)).rejects.toThrow("Binance refused the request (400)");
    expect(calls).toBe(1);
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
    expect(b.push(5, m + 30000)).toBeNull(); // older than the forming bar
  });

  it("closes a minute that ended with no new price, and won't reopen it", () => {
    const b = new MinuteBarBuilder();
    const m = Date.UTC(2026, 11, 11, 7, 0, 0);
    b.push(10, m + 1000);
    expect(b.closeIfDue(m + 59000)).toBeNull();
    expect(b.closeIfDue(m + 60500)).toMatchObject({ close: 10 });
    expect(b.push(11, m + 59500)).toBeNull();
    expect(b.push(11, m + 61000)?.closed).toBeNull(); // already sent closed
  });
});

describe("history cache", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("serves the newest page from cache for a few seconds, older pages for longer, and forgets on demand", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      return json([kline(60), kline(120)]);
    });
    const inst = findInstrument("sol")!;
    forgetHistory(inst);
    const now = 1_000_000;
    await getHistory(inst, "1m", 2, null, now);
    await getHistory(inst, "1m", 2, null, now + 2000);
    expect(calls).toBe(1);
    await getHistory(inst, "1m", 2, null, now + 3500); // the newest page has gone stale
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
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      throw new Error("down");
    });
    const inst = findInstrument("eth")!;
    forgetHistory(inst);
    await expect(getHistory(inst, "5m", 2, null, 5)).rejects.toThrow("unreachable");
    await expect(getHistory(inst, "5m", 2, null, 6)).rejects.toThrow("unreachable");
    expect(calls).toBe(4); // two hosts per attempt, nothing cached
  });
});
