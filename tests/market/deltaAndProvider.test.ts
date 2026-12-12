/**
 * Delta Exchange adapter, ServerBarBuilder, DeltaWsClient, LiveFeedManager, mergeLiveBar, and
 * WebSocket path/symbol normalization tests.
 */
import { describe, expect, it } from "vitest";
import { toDeltaSymbol } from "@/lib/crypto/coins";
import { ServerBarBuilder } from "@/server/live/barBuilder";
import { DeltaWsClient, parseDeltaTickerMessage, parseDeltaTradesMessage, type WebSocketLike } from "@/server/live/deltaWs";
import { LiveFeedManager } from "@/server/live/feedManager";
import { extractLiveSymbol } from "@/server/live/wsServer";
import { fetchDeltaCandles, fetchDeltaCryptoCatalogue, normalizeDeltaTicker, parseDeltaSymbol } from "@/server/market/delta";
import { mergeLiveBar } from "@/server/market/history";
import { normalizeDeltaQuote } from "@/server/market/providers/delta";

class MockUpstreamWs implements WebSocketLike {
  readyState = 0;
  sent: string[] = [];
  private listeners: Record<string, Array<(ev: { data?: unknown; code?: number }) => void>> = {};
  constructor(public readonly url: string) {}
  send(data: string): void {
    this.sent.push(data);
  }
  close(): void {
    this.readyState = 3;
    this.emit("close", { code: 1000 });
  }
  addEventListener(type: "open" | "message" | "error" | "close", fn: (ev: { data?: unknown; code?: number }) => void): void {
    (this.listeners[type] ||= []).push(fn);
  }
  emit(type: string, ev: { data?: unknown; code?: number }): void {
    if (type === "open") this.readyState = 1;
    for (const fn of this.listeners[type] || []) fn(ev);
  }
}

describe("Delta symbol helpers & REST normalization", () => {
  it("normalizes legacy BTC-USD, BTCUSDT, DELTA:BTCUSD-CRYPTO, and bare tickers to Delta symbols", () => {
    expect(toDeltaSymbol("BTC")).toBe("BTCUSD");
    expect(toDeltaSymbol("BTC-USD")).toBe("BTCUSD");
    expect(toDeltaSymbol("CRYPTO:BTC-USD")).toBe("BTCUSD");
    expect(toDeltaSymbol("BINANCE:BTCUSDT")).toBe("BTCUSD");
    expect(toDeltaSymbol("DELTA:ETHUSD-CRYPTO")).toBe("ETHUSD");
    expect(toDeltaSymbol("BTC_INR")).toBe("BTC_INR");
    expect(parseDeltaSymbol("ETHUSD")).toEqual({ base: "ETH", quote: "USD" });
    expect(parseDeltaSymbol("BTC_INR")).toEqual({ base: "BTC", quote: "INR" });
  });

  it("normalizes Delta ticker payloads into DeltaTickerSnapshot and NormalizedQuote", () => {
    const snap = normalizeDeltaTicker(
      {
        symbol: "BTCUSD",
        underlying_asset_symbol: "BTC",
        contract_type: "perpetual_futures",
        close: "48080.5",
        open: "46000",
        high: "48500",
        low: "45800",
        turnover_usd: "1260000000",
        mark_change_24h: "4.52",
        funding_rate: "0.01",
        oi_value_usd: "350000000",
        tick_size: "0.5",
        quotes: { best_bid: "48080", best_ask: "48081" },
        timestamp: 1797086720000000,
      },
      1_797_086_720_500,
    )!;
    expect(snap.sourceSymbol).toBe("BTCUSD");
    expect(snap.price).toBe(48080.5);
    expect(snap.volume24h).toBe(1260000000);
    expect(snap.upstreamTs).toBe(1797086720000);
    expect(snap.bestBid).toBe(48080);
    expect(snap.bestAsk).toBe(48081);
    const quote = normalizeDeltaQuote(snap);
    expect(quote).toMatchObject({ marketId: "CRYPTO:BTCUSD", provider: "delta", volumeUnit: "USD", availability: "snapshot" });
  });

  it("fetches Delta products catalogue and historical candles sorted ascending & bucket-aligned", async () => {
    const mockFetch = (async (url: string) => {
      if (url.includes("/products")) {
        return new Response(
          JSON.stringify({
            result: [
              { symbol: "ETHUSD", state: "live", contract_type: "perpetual_futures", tick_size: "0.05", sort_priority: 2, description: "Ethereum Perpetual", underlying_asset: { symbol: "ETH" }, quoting_asset: { symbol: "USD" } },
              { symbol: "BTCUSD", state: "live", contract_type: "perpetual_futures", tick_size: "0.5", sort_priority: 1, description: "Bitcoin Perpetual", underlying_asset: { symbol: "BTC" }, quoting_asset: { symbol: "USD" } },
              { symbol: "C-BTC-48000", state: "live", contract_type: "call_options", underlying_asset: { symbol: "BTC" }, quoting_asset: { symbol: "USD" } },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("/tickers")) {
        return new Response(
          JSON.stringify({
            result: [
              { symbol: "BTCUSD", contract_type: "perpetual_futures", close: 48100, turnover_usd: 1.5e9, mark_change_24h: 3.1 },
              { symbol: "ETHUSD", contract_type: "perpetual_futures", close: 2600, turnover_usd: 0.7e9, mark_change_24h: 2.0 },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          result: [
            { time: 1797086475, open: 48020, high: 48040, low: 48010, close: 48030, volume: 100 },
            { time: 1797086400, open: 48000, high: 48025, low: 47990, close: 48020, volume: 200 },
          ],
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const cat = await fetchDeltaCryptoCatalogue({ fetcher: mockFetch });
    expect(cat.items.map((i) => i.sourceSymbol)).toEqual(["BTCUSD", "ETHUSD"]);
    expect(cat.items[0].name).toBe("Bitcoin");

    const candles = await fetchDeltaCandles("BTCUSD", "1m", 10, null, mockFetch);
    expect(candles).toHaveLength(2);
    expect(candles[0].time).toBe(1797086400);
    expect(candles[1].time).toBe(1797086460); // snapped cleanly to :00 minute boundary
  });
});

describe("ServerBarBuilder & mergeLiveBar", () => {
  it("accumulates 1m forming bars, fills quiet minutes on continuous markets, and closes due bars", () => {
    const b = new ServerBarBuilder();
    const m0 = Date.UTC(2026, 11, 12, 14, 0, 0);
    const t1 = b.onTick({ canonicalId: "CRYPTO:BTCUSD", sourceSymbol: "BTCUSD", price: 48000, volume: 5, timestampMs: m0 + 5_000, continuousMarket: true })!;
    expect(t1.closedBars).toEqual([]);
    expect(t1.tick.bar).toEqual({ timestamp: new Date(m0).toISOString(), open: 48000, high: 48000, low: 48000, close: 48000, volume: 5 });

    const t2 = b.onTick({ canonicalId: "CRYPTO:BTCUSD", sourceSymbol: "BTCUSD", price: 48050, volume: 3, timestampMs: m0 + 25_000, continuousMarket: true })!;
    expect(t2.tick.bar).toMatchObject({ open: 48000, high: 48050, low: 48000, close: 48050, volume: 8 });

    // Jump 2 minutes ahead -> closes m0 bar and fills quiet m0+60s bar
    const m2 = m0 + 120_000;
    const t3 = b.onTick({ canonicalId: "CRYPTO:BTCUSD", sourceSymbol: "BTCUSD", price: 48060, volume: 2, timestampMs: m2 + 1000, continuousMarket: true })!;
    expect(t3.closedBars).toHaveLength(2);
    expect(t3.closedBars[0]).toMatchObject({ timestamp: new Date(m0).toISOString(), close: 48050, volume: 8 });
    expect(t3.closedBars[1]).toMatchObject({ timestamp: new Date(m0 + 60_000).toISOString(), open: 48050, close: 48050, volume: 0 });

    const due = b.closeDueBars(m2 + 62_500);
    expect(due).toHaveLength(1);
    expect(due[0].bar).toMatchObject({ timestamp: new Date(m2).toISOString(), close: 48060 });
  });

  it("merges warm forming 1m bar cleanly into 1m and higher timeframe history candles", () => {
    const baseSec = Math.floor(1797086400 / 900) * 900; // exact 15m boundary
    const liveBar = { timestamp: new Date((baseSec + 120) * 1000).toISOString(), open: 48010, high: 48090, low: 48000, close: 48080, volume: 12 };

    const hist1m = [{ time: baseSec, open: 47990, high: 48010, low: 47980, close: 48005, volume: 100 }];
    const merged1m = mergeLiveBar(hist1m, liveBar, "1m");
    expect(merged1m).toHaveLength(2);
    expect(merged1m[1]).toMatchObject({ time: baseSec + 120, close: 48080, complete: false });

    const hist15m = [{ time: baseSec, open: 47990, high: 48020, low: 47980, close: 48005, volume: 500 }];
    const merged15m = mergeLiveBar(hist15m, liveBar, "15m");
    expect(merged15m).toHaveLength(1);
    expect(merged15m[0]).toMatchObject({ time: baseSec, high: 48090, close: 48080, complete: false });
  });
});

describe("DeltaWsClient, LiveFeedManager & wsServer path parsing", () => {
  it("parses Delta batch & single all_trades frames and v2/ticker updates", () => {
    const batch = parseDeltaTradesMessage({
      type: "all_trades",
      symbol: "BTCUSD",
      trades: [{ price: "48056.0", size: 36, timestamp: 1797086718686545 }],
    });
    expect(batch).toEqual([{ sourceSymbol: "BTCUSD", price: 48056, volume: 36, timestampMs: 1797086718686 }]);

    const single = parseDeltaTradesMessage({
      type: "all_trades",
      symbol: "BTCUSD",
      price: "48057.5",
      size: 12,
      timestamp: 1797086718820770,
    });
    expect(single).toEqual([{ sourceSymbol: "BTCUSD", price: 48057.5, volume: 12, timestampMs: 1797086718820 }]);

    const ticker = parseDeltaTickerMessage({
      type: "v2/ticker",
      symbol: "BTCUSD",
      close: 48060,
      mark_change_24h: "4.12",
      turnover_usd: "1200000000",
      funding_rate: "0.01",
      oi_value_usd: "250000000",
      quotes: { best_bid: "48059.5", best_ask: "48060.5" },
      timestamp: 1797086719000000,
    });
    expect(ticker).toMatchObject({
      sourceSymbol: "BTCUSD",
      price: 48060,
      meta: { changePct: 4.12, spread: 1, fundingRate: 0.01, oiValueUsd: 250000000 },
    });
  });

  it("streams live ticks through LiveFeedManager from DeltaWsClient", () => {
    const sockets: MockUpstreamWs[] = [];
    const manager = new LiveFeedManager({
      prewarm: false,
      makeDeltaWs: (url) => {
        const s = new MockUpstreamWs(url);
        sockets.push(s);
        return s;
      },
    });

    const received: Array<{ type: string; price?: number }> = [];
    const off = manager.subscribe("CRYPTO:BTCUSD", (ev) => {
      received.push({ type: ev.type, price: ev.type === "tick" ? ev.data.price : undefined });
    });

    expect(sockets).toHaveLength(1);
    sockets[0].emit("open", {});
    expect(JSON.parse(sockets[0].sent[0])).toEqual({ type: "enable_heartbeat" });

    const nowUs = Date.now() * 1000;
    sockets[0].emit("message", {
      data: JSON.stringify({ type: "all_trades", symbol: "BTCUSD", price: "48120.5", size: 10, timestamp: nowUs }),
    });

    expect(received).toEqual([{ type: "tick", price: 48120.5 }]);
    expect(manager.getLatestTick("CRYPTO:BTCUSD")?.price).toBe(48120.5);
    expect(manager.getLiveBar("CRYPTO:BTCUSD")?.close).toBe(48120.5);
    off();
    manager.stop();
  });

  it("DeltaWsClient only subscribes once and updates channels incrementally", () => {
    const sockets: MockUpstreamWs[] = [];
    const client = new DeltaWsClient(
      { onTrades: () => {}, onTicker: () => {} },
      (url) => {
        const s = new MockUpstreamWs(url);
        sockets.push(s);
        return s;
      },
    );
    client.setSubscriptions(["BTCUSD"], ["BTCUSD"]);
    sockets[0].emit("open", {});
    client.setSubscriptions(["BTCUSD", "ETHUSD"], ["BTCUSD", "ETHUSD"]);
    expect(JSON.parse(sockets[0].sent[2])).toEqual({
      type: "subscribe",
      payload: { channels: [{ name: "all_trades", symbols: ["ETHUSD"] }, { name: "v2/ticker", symbols: ["ETHUSD"] }] },
    });
    client.stop();
  });

  it("extracts canonical id cleanly from /ws/live/<id>/ paths", () => {
    expect(extractLiveSymbol("/ws/live/CRYPTO%3ABTCUSD/")).toBe("CRYPTO%3ABTCUSD");
    expect(extractLiveSymbol("/ws/live/CRYPTO:ETHUSD?v=1")).toBe("CRYPTO:ETHUSD");
    expect(extractLiveSymbol("/api/market/stream")).toBeNull();
  });
});
