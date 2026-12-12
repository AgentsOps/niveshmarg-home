/**
 * The GoCharting datafeed (src/gochart/datafeed.ts), ported from edge's
 * tests/js/gocharting_datafeed.js harness: interval mapping, bar conversion, live folding,
 * history paging against this app's routes, and live subscriptions.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildSymbolInfo, foldClosedBar, foldLiveTick, NiveshmargDatafeed, prefetchInitialHistory, toBars, toTimeframe, type PageConfig } from "@/gochart/datafeed";

const T0 = 1764131400; // a 15m bar start (epoch s)
const iso = (s: number) => new Date(s * 1000).toISOString();
const intervals = ["1m", "5m", "15m", "30m", "1h", "4h", "1D"];

describe("toTimeframe", () => {
  it("maps GoCharting resolutions to the history API's timeframes", () => {
    const cases: Record<string, string | null> = { "1m": "1m", "15m": "15m", "1h": "1h", "4h": "4h", "1D": "1d", "1d": "1d", "60": "1h", "240": "4h", "5": "5m", "1W": null, "1M": null, "3m": null, "": null, abc: null };
    for (const [input, want] of Object.entries(cases)) expect(toTimeframe(input), input).toBe(want);
    expect(toTimeframe({ type: "30m" })).toBe("30m");
    expect(toTimeframe({ scale: "minutes", units: 5 })).toBe("5m");
    expect(toTimeframe({ scale: "days", units: 1 })).toBe("1d");
    expect(toTimeframe({ scale: "months", units: 1 })).toBeNull();
  });
});

describe("toBars", () => {
  it("turns epoch-second candles into millisecond bars and drops bad rows", () => {
    expect(toBars([
      { time: 1764000000, open: 10, high: 12, low: 9, close: 11, volume: 5 },
      { time: 1764000060, open: "bad", high: 12, low: 9, close: 11, volume: 5 },
      { time: 1764000120, open: 11, high: 13, low: 10, close: 12 },
    ])).toEqual([
      { time: 1764000000000, open: 10, high: 12, low: 9, close: 11, volume: 5 },
      { time: 1764000120000, open: 11, high: 13, low: 10, close: 12, volume: 0 },
    ]);
  });
});

describe("foldLiveTick", () => {
  it("folds ticks into the forming 15m bar seeded from history", () => {
    const s = { bar: { time: T0, open: 100, high: 101, low: 99, close: 100.5, volume: 1000 }, lastTickMs: 0 };
    expect(foldLiveTick(s, { price: 102, volume: 10, timestamp: iso(T0 + 120) }, 900)).toEqual({ time: T0 * 1000, open: 100, high: 102, low: 99, close: 102, volume: 1010 });
    expect(foldLiveTick(s, { price: 98, volume: 5, timestamp: iso(T0 + 60) }, 900)).toBeNull(); // older than the last tick
    expect(foldLiveTick(s, { price: 98.5, volume: 5, timestamp: iso(T0 + 300) }, 900)?.low).toBe(98.5);
    expect(foldLiveTick(s, { price: 99, volume: 7, timestamp: iso(T0 + 930) }, 900)).toEqual({ time: (T0 + 900) * 1000, open: 99, high: 99, low: 99, close: 99, volume: 7 });
    expect(foldLiveTick(s, { price: 99.5, volume: 3, timestamp: iso(T0 + 940) }, 900, true)?.volume).toBe(7); // snapshot: no volume
    expect(foldLiveTick(s, { price: 50, volume: 3, timestamp: iso(T0 + 950), stale: true }, 900, true)).toBeNull();
  });

  it("uses the feed's own forming bar as-is on 1m, and applies closed bars only there", () => {
    const s1 = { bar: { time: T0, open: 100, high: 100, low: 100, close: 100, volume: 0 }, lastTickMs: 0 };
    expect(foldLiveTick(s1, { price: 103, volume: 2, timestamp: iso(T0 + 61), bar: { timestamp: iso(T0 + 60), open: 101, high: 104, low: 100.5, close: 103, volume: 500 } }, 60))
      .toEqual({ time: (T0 + 60) * 1000, open: 101, high: 104, low: 100.5, close: 103, volume: 500 });
    expect(foldClosedBar(s1, { timestamp: iso(T0 + 60), open: 101, high: 104, low: 100, close: 102, volume: 600 }, 60)?.close).toBe(102);
    const s15 = { bar: null, lastTickMs: 0 };
    expect(foldClosedBar(s15, { timestamp: iso(T0 + 960), open: 1, high: 1, low: 1, close: 1, volume: 1 }, 900)).toBeNull();
  });
});

describe("buildSymbolInfo", () => {
  it("describes the registry's instruments: around the clock, quote currency, metals closed on Saturday", () => {
    const session = { continuous: true };
    const btc = buildSymbolInfo({ canonicalId: "BINANCE:BTCUSDT", symbol: "BTCUSDT", name: "Bitcoin / TetherUS", venue: "BINANCE", assetClass: "CRYPTO", tickSize: 0.01 }, session, intervals);
    const xag = buildSymbolInfo({ canonicalId: "OANDA:XAGUSD", symbol: "XAGUSD", name: "Silver", venue: "OANDA", assetClass: "METAL", tickSize: 0.001 }, session, intervals);
    expect([btc.session, btc.timezone, btc.quote_currency, btc.type, btc.tradeable, btc.max_tick_precision]).toEqual(["24x7", "Etc/UTC", "USDT", "crypto", false, 2]);
    expect(btc.exchange_info.hours.every((h) => h.open)).toBe(true);
    expect([xag.quote_currency, xag.type, xag.max_tick_precision, xag.source_id]).toEqual(["USD", "commodity", 3, "OANDA:XAGUSD"]);
    expect(xag.exchange_info.hours.map((h) => h.open)).toEqual([true, true, true, true, true, true, false]);
  });
});

describe("NiveshmargDatafeed", () => {
  const cfg: PageConfig = {
    canonicalId: "BINANCE:BTCUSDT", symbol: "BTCUSDT", name: "Bitcoin / TetherUS", venue: "BINANCE", assetClass: "CRYPTO", tickSize: 0.01,
    interval: "15m", intervalFromUrl: true, intervals, session: { continuous: true }, themePref: "auto", licenseKey: "x",
  };

  afterEach(() => vi.useRealTimers());

  it("shares pending initial history with the SDK and uses the delivered page for the older cursor", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Math.floor(T0 / 900) * 900_000);
    const fixture = [T0 - 1800, T0 - 900, T0].map((time) => ({ time, open: 1, high: 2, low: 1, close: 2, volume: 1 }));
    const pending = Promise.withResolvers<Response>();
    const fetcher = vi.fn<typeof fetch>()
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce(Response.json({ candles: fixture.slice(0, 1) }))
      .mockResolvedValueOnce(Response.json({ candles: fixture }));
    const onReady = vi.fn();
    const initialHistory = prefetchInitialHistory(cfg.canonicalId, cfg.interval, { fetchImpl: fetcher, onReady });
    const feed = new NiveshmargDatafeed(cfg, { fetchImpl: fetcher, initialHistory });
    const symbol = { source_id: cfg.canonicalId };
    const initial = feed.getBars(symbol, "15m", { rows: 2 });
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual(["/api/gochart/history/BINANCE%3ABTCUSDT?tf=15m&limit=200"]);
    pending.resolve(Response.json({ candles: fixture }));
    expect((await initial).bars.map((bar) => bar.time)).toEqual([(T0 - 900) * 1000, T0 * 1000]);
    expect(onReady).toHaveBeenCalledOnce();
    await feed.getBars(symbol, "15m", { firstDataRequest: false, rows: 2 });
    expect(fetcher.mock.calls[1][0]).toBe(`/api/gochart/history/BINANCE%3ABTCUSDT?tf=15m&limit=2&to=${T0 - 900}`);
    await feed.getBars(symbol, "15m", { rows: 2 });
    expect(fetcher.mock.calls[2][0]).toBe("/api/gochart/history/BINANCE%3ABTCUSDT?tf=15m&limit=2");
  });

  it("uses normal history if the prefetch fails, starts before a boundary, or targets a different chart", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const open = Math.floor(T0 / 900) * 900;
    const symbol = { source_id: cfg.canonicalId };
    for (const scenario of ["failed", "boundary", "timeframe", "size"] as const) {
      vi.setSystemTime((open + 899) * 1000);
      const candle = { time: open, open: 1, high: 2, low: 1, close: 2, volume: 1 };
      const fetcher = vi.fn<typeof fetch>()
        .mockResolvedValueOnce(scenario === "failed" ? new Response(null, { status: 503 }) : Response.json({ candles: [candle] }))
        .mockResolvedValueOnce(Response.json({ candles: [{ ...candle, close: 1.5 }] }));
      const initialHistory = prefetchInitialHistory(cfg.canonicalId, "15m", { fetchImpl: fetcher });
      const feed = new NiveshmargDatafeed(cfg, { fetchImpl: fetcher, initialHistory });
      if (scenario === "boundary") vi.setSystemTime((open + 900) * 1000);
      const result = await feed.getBars(symbol, scenario === "timeframe" ? "1h" : "15m", { rows: scenario === "size" ? 1500 : 100 });
      expect(result.bars.map((bar) => bar.close), scenario).toEqual([1.5]);
      expect(fetcher, scenario).toHaveBeenCalledTimes(2);
    }
  });

  it("cancels a pending prefetch without fetching again after the chart is destroyed", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Math.floor(T0 / 900) * 900_000);
    const fetcher = vi.fn<typeof fetch>().mockImplementationOnce((_url, options) => new Promise((_resolve, reject) => {
      options?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    }));
    const initialHistory = prefetchInitialHistory(cfg.canonicalId, cfg.interval, { fetchImpl: fetcher });
    const feed = new NiveshmargDatafeed(cfg, { fetchImpl: fetcher, initialHistory });
    const history = feed.getBars({ source_id: cfg.canonicalId }, "15m", { rows: 200 });
    feed.destroy();
    await expect(history).resolves.toEqual({ bars: [], meta: { noData: true } });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("pages history from /api/gochart/history, subscribes live, resolves and searches symbols", async () => {
    const requests: string[] = [];
    const notices: (string | null)[] = [];
    const initialLoads: string[] = [];
    const pages = [
      { candles: [{ time: T0 - 900, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 }, { time: T0, open: 1.5, high: 2.5, low: 1, close: 2, volume: 20 }] },
      // An older page that repeats the oldest bar already served: it must be dropped
      { candles: [{ time: T0 - 1800, open: 1, high: 2, low: 0.5, close: 1.2, volume: 5 }, { time: T0 - 900, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 }] },
      { candles: [] },
    ];
    const fetchImpl = (async (url: string) => {
      requests.push(String(url));
      if (String(url).includes("/api/gochart/symbols")) {
        return { ok: true, status: 200, json: async () => ({ results: [{ canonical_id: "OANDA:XAUUSD", symbol: "XAUUSD", name: "Gold", venue: "OANDA", asset_class: "METAL" }] }) };
      }
      if (String(url).includes("BROKEN")) return { ok: false, status: 503, json: async () => ({ error: "No OANDA token." }) };
      return { ok: true, status: 200, json: async () => pages.shift() };
    }) as unknown as typeof fetch;
    const sockets: { id: string; handlers: any; disconnected: boolean }[] = [];
    const openSocket = (id: string, handlers: any) => {
      const s = { id, handlers, disconnected: false };
      sockets.push(s);
      return { disconnect: () => void (s.disconnected = true) };
    };
    const feed = new NiveshmargDatafeed(cfg, { fetchImpl, openSocket, onNotice: (m) => notices.push(m), onInitialHistory: () => initialLoads.push("history") });
    const info = await new Promise<any>((res, rej) => feed.resolveSymbol("BINANCE:BTCUSDT", res, rej));

    const first = await feed.getBars(info, "15m", { firstDataRequest: true, rows: 300 });
    const older = await feed.getBars(info, "15m", { firstDataRequest: false, rows: 300 });
    const empty = await feed.getBars(info, "1D", { firstDataRequest: true, rows: 99999 });
    const unsupported = await feed.getBars(info, "1M", { firstDataRequest: true, rows: 10 });
    await expect(feed.getBars({ source_id: "OANDA:BROKEN" }, "15m", { firstDataRequest: true, rows: 10 })).rejects.toThrow("No OANDA token.");

    expect(requests.slice(0, 3)).toEqual([
      "/api/gochart/history/BINANCE%3ABTCUSDT?tf=15m&limit=300",
      `/api/gochart/history/BINANCE%3ABTCUSDT?tf=15m&limit=300&to=${T0 - 900}`,
      "/api/gochart/history/BINANCE%3ABTCUSDT?tf=1d&limit=5000",
    ]);
    expect(first.bars.map((b) => b.time)).toEqual([(T0 - 900) * 1000, T0 * 1000]);
    expect(older.bars.map((b) => b.time)).toEqual([(T0 - 1800) * 1000]);
    expect(empty.meta.noData).toBe(true);
    expect(unsupported).toEqual({ bars: [], meta: { noData: true } });
    // The server's reason is the notice; a later page that loads clears it
    expect(notices).toEqual([null, `No 1d history for BINANCE:BTCUSDT.`, "No OANDA token."]);
    expect(feed.loadedBars("BINANCE:BTCUSDT", "15m")).toHaveLength(3);
    expect(initialLoads).toEqual(["history"]);

    const realtime: any[] = [];
    feed.subscribeBars(info, "15m", (bar) => realtime.push(bar), "uid-1", () => realtime.push("reset"));
    sockets[0].handlers.onTick({ price: 3, volume: 4, timestamp: iso(T0 + 200) });
    sockets[0].handlers.onReconnected();
    feed.unsubscribeBars("uid-1");
    expect(sockets[0].id).toBe("BINANCE:BTCUSDT");
    expect(realtime).toEqual([{ time: T0 * 1000, open: 1.5, high: 3, low: 1, close: 3, volume: 24 }, "reset"]);
    expect(sockets[0].disconnected).toBe(true);

    const gold = await new Promise<any>((res, rej) => feed.resolveSymbol("OANDA:XAUUSD", res, rej));
    expect(gold.source_id).toBe("OANDA:XAUUSD");
    expect(requests).toContain("/api/gochart/symbols?q=XAUUSD");
    const search = await new Promise<any>((res) => feed.searchSymbols("gold", "", "", res));
    expect(search.items.map((i: any) => i.source_id)).toEqual(["OANDA:XAUUSD"]);
  });

  it("notifies 15m studies on the candle boundary, while 1m still gets every close", () => {
    const handlers: { onBarClosed: (bar: unknown) => void }[] = [];
    const closes: string[] = [];
    const feed = new NiveshmargDatafeed(cfg, {
      openSocket: (_id, handler) => {
        handlers.push(handler);
        return { disconnect() {} };
      },
      onBarClosed: (_id, timeframe) => closes.push(timeframe),
    });
    const info = { source_id: cfg.canonicalId };
    feed.subscribeBars(info, "15m", () => {}, "quarter-hour");
    feed.subscribeBars(info, "1m", () => {}, "minute");
    const start = Math.floor(T0 / 900) * 900;
    for (let minute = 0; minute < 15; minute++) {
      const raw = { timestamp: iso(start + minute * 60), open: 1, high: 2, low: 1, close: 2, volume: 3 };
      for (const handler of handlers) handler.onBarClosed(raw);
    }
    expect(closes.filter((timeframe) => timeframe === "15m")).toHaveLength(1);
    expect(closes.filter((timeframe) => timeframe === "1m")).toHaveLength(15);
    feed.destroy();
  });

  it("finds the canonical id of the stripped symbol GoCharting passes to subscribeBars", () => {
    const feed = new NiveshmargDatafeed(cfg, { openSocket: () => ({ disconnect() {} }) });
    expect(feed.canonicalIdOf({ exchange: "BINANCE", segment: "CRYPTO", symbol: "BTCUSDT" })).toBe("BINANCE:BTCUSDT");
    expect(feed.canonicalIdOf({ full_name: "BINANCE:CRYPTO:BTCUSDT" })).toBe("BINANCE:BTCUSDT");
    expect(feed.canonicalIdForTicker("BTCUSDT")).toBe("BINANCE:BTCUSDT");
    expect(feed.canonicalIdOf({})).toBe("");
  });
});
