/**
 * The browser's Binance connection (src/gochart/live/binance.ts) against a fake socket and fake
 * timers: one combined connection, Binance's naming, batched control messages, host fallback,
 * backoff, serverShutdown / 24 h / silence reconnects, and the chart feed's tick shape.
 */
import { describe, expect, it } from "vitest";
import {
  backoffDelay,
  BinanceStreams,
  CONTROL_GAP_MS,
  MAX_CONNECTION_MS,
  openBinanceFeed,
  SILENCE_MS,
  streamName,
  type WebSocketLike,
} from "@/gochart/live/binance";

class FakeSocket implements WebSocketLike {
  readyState = 0;
  sent: any[] = [];
  closed = false;
  onopen: ((ev: any) => void) | null = null;
  onmessage: ((ev: { data: any }) => void) | null = null;
  onerror: ((ev: any) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  constructor(public url: string) {}
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.closed = true;
  }
  open() {
    this.readyState = 1;
    this.onopen?.({});
  }
  drop() {
    this.readyState = 3;
    this.onclose?.({ code: 1006 });
  }
  push(stream: string, data: any) {
    this.onmessage?.({ data: JSON.stringify({ stream, data }) });
  }
}

/** A clock whose timers run when advanced. */
function fakeClock() {
  let now = 0;
  let seq = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  return {
    now: () => now,
    setTimeout: (fn: () => void, ms: number) => {
      const id = ++seq;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimeout: (id: number) => void timers.delete(id),
    advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const next = Array.from(timers.entries()).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > end) break;
        timers.delete(next[0]);
        now = next[1].at;
        next[1].fn();
      }
      now = end;
    },
  };
}

function setup() {
  const clock = fakeClock();
  const sockets: FakeSocket[] = [];
  const streams = new BinanceStreams({
    hosts: ["wss://a", "wss://b"],
    makeSocket: (url) => {
      const s = new FakeSocket(url);
      sockets.push(s);
      return s;
    },
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    now: clock.now,
    random: () => 0,
  });
  return { clock, sockets, streams };
}

describe("streamName", () => {
  it("lowercases only the symbol, as Binance spells stream names", () => {
    expect(streamName("BTCUSDT@aggTrade")).toBe("btcusdt@aggTrade");
    expect(streamName("ethusdt@kline_1m")).toBe("ethusdt@kline_1m");
    expect(streamName("SOLUSDT")).toBe("solusdt");
  });
});

describe("backoffDelay", () => {
  it("doubles from 1 s and stops at 30 s, plus up to 25% jitter", () => {
    expect([0, 1, 2, 3, 4, 5, 9].map((n) => backoffDelay(n, () => 0))).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000]);
    expect(backoffDelay(0, () => 1)).toBe(1250);
  });
});

describe("BinanceStreams", () => {
  it("opens one combined connection with every stream in the URL and routes payloads", () => {
    const { sockets, streams } = setup();
    const got: any[] = [];
    streams.subscribe("BTCUSDT@aggTrade", (d) => got.push(["trade", d.p]));
    streams.subscribe("btcusdt@kline_1m", (d) => got.push(["kline", d.k.c]));
    expect(sockets).toHaveLength(1);
    expect(sockets[0].url).toBe("wss://a/stream?streams=btcusdt@aggTrade");
    sockets[0].open();
    sockets[0].push("btcusdt@aggTrade", { p: "1" });
    sockets[0].push("btcusdt@kline_1m", { k: { c: "2" } });
    sockets[0].push("ethusdt@aggTrade", { p: "x" }); // nobody listens
    expect(got).toEqual([["trade", "1"], ["kline", "2"]]);
  });

  it("subscribes streams added while opening once it opens, in one batched message", () => {
    const { clock, sockets, streams } = setup();
    streams.subscribe("btcusdt@aggTrade", () => {});
    streams.subscribe("btcusdt@kline_1m", () => {});
    streams.subscribe("ethusdt@aggTrade", () => {});
    sockets[0].open();
    clock.advance(0);
    expect(sockets[0].sent).toEqual([{ method: "SUBSCRIBE", params: ["btcusdt@kline_1m", "ethusdt@aggTrade"], id: 1 }]);
  });

  it("never sends control messages closer than the gap (Binance allows 5 a second)", () => {
    const { clock, sockets, streams } = setup();
    const offA = streams.subscribe("btcusdt@aggTrade", () => {});
    sockets[0].open();
    streams.subscribe("ethusdt@aggTrade", () => {});
    clock.advance(0);
    offA(); // unsubscribe right after a subscribe went out
    streams.subscribe("solusdt@aggTrade", () => {});
    clock.advance(CONTROL_GAP_MS - 1);
    expect(sockets[0].sent).toHaveLength(1);
    clock.advance(1);
    expect(sockets[0].sent[1]).toEqual({ method: "UNSUBSCRIBE", params: ["btcusdt@aggTrade"], id: 2 });
    clock.advance(CONTROL_GAP_MS);
    expect(sockets[0].sent[2]).toEqual({ method: "SUBSCRIBE", params: ["solusdt@aggTrade"], id: 3 });
    expect(sockets[0].sent).toHaveLength(3);
  });

  it("closes the connection when the last listener leaves", () => {
    const { sockets, streams } = setup();
    const off = streams.subscribe("btcusdt@aggTrade", () => {});
    sockets[0].open();
    off();
    expect(sockets[0].closed).toBe(true);
    expect(streams.wanted()).toEqual([]);
  });

  it("tries the other host when a connection fails before opening, backing off", () => {
    const { clock, sockets, streams } = setup();
    const statuses: string[] = [];
    streams.onStatus((s) => statuses.push(s));
    streams.subscribe("btcusdt@aggTrade", () => {});
    sockets[0].drop(); // never opened
    clock.advance(999);
    expect(sockets).toHaveLength(1);
    clock.advance(1);
    expect(sockets[1].url.startsWith("wss://b/")).toBe(true);
    sockets[1].drop();
    expect(statuses).toContain("down"); // both hosts failed in a row
    clock.advance(2000);
    expect(sockets[2].url.startsWith("wss://a/")).toBe(true);
    sockets[2].open();
    expect(streams.status).toBe("live");
  });

  it("keeps the host after a drop from an open connection, and announces the reconnect", () => {
    const { clock, sockets, streams } = setup();
    let reconnects = 0;
    streams.onReconnected(() => reconnects++);
    streams.subscribe("btcusdt@aggTrade", () => {});
    sockets[0].open();
    expect(reconnects).toBe(0); // the first open is not a reconnect
    sockets[0].drop();
    clock.advance(1000);
    expect(sockets[1].url.startsWith("wss://a/")).toBe(true);
    sockets[1].open();
    expect(reconnects).toBe(1);
  });

  it("reconnects at once on serverShutdown", () => {
    const { sockets, streams } = setup();
    streams.subscribe("btcusdt@aggTrade", () => {});
    sockets[0].open();
    sockets[0].push("!serverShutdown", { e: "serverShutdown", E: 1, T: 2 });
    expect(sockets[0].closed).toBe(true);
    expect(sockets).toHaveLength(2);
  });

  it("reconnects before Binance's 24 h limit, and after a silent minute", () => {
    const { clock, sockets, streams } = setup();
    streams.subscribe("btcusdt@aggTrade", () => {});
    sockets[0].open();
    // Messages keep the silence timer quiet until the lifetime runs out
    for (let t = 0; t < MAX_CONNECTION_MS; t += SILENCE_MS / 2) {
      clock.advance(SILENCE_MS / 2);
      sockets[sockets.length - 1].push("btcusdt@aggTrade", { p: "1" });
    }
    expect(sockets.length).toBe(2);
    sockets[1].open();
    clock.advance(SILENCE_MS);
    expect(sockets.length).toBe(3);
  });
});

describe("openBinanceFeed", () => {
  it("sends klines as ticks carrying the 1m bar, trades as ticks with their size, never ahead of the trades", () => {
    const { sockets, streams } = setup();
    const ticks: any[] = [];
    const closed: any[] = [];
    const feed = openBinanceFeed("BTCUSDT", { onTick: (t) => ticks.push(t), onBarClosed: (b) => closed.push(b), onReconnected: () => {} }, streams);
    sockets[0].open();
    const t0 = Date.UTC(2026, 11, 11, 7, 0, 0);
    // A kline before any trade: stamped with its bar's open
    sockets[0].push("btcusdt@kline_1m", { E: t0 + 5000, k: { t: t0, o: "10", h: "12", l: "9", c: "11", v: "3", x: false } });
    sockets[0].push("btcusdt@aggTrade", { T: t0 + 4000, p: "11.5", q: "0.5", m: true });
    // A kline after that trade: stamped with the trade's time, not its own later event time
    sockets[0].push("btcusdt@kline_1m", { E: t0 + 6000, k: { t: t0, o: "10", h: "12", l: "9", c: "11.5", v: "3.5", x: true } });
    expect(ticks[0]).toEqual({
      price: 11,
      volume: 0,
      timestamp: new Date(t0).toISOString(),
      bar: { timestamp: new Date(t0).toISOString(), open: 10, high: 12, low: 9, close: 11, volume: 3 },
    });
    expect(ticks[1]).toEqual({ price: 11.5, volume: 0.5, timestamp: new Date(t0 + 4000).toISOString(), takerSide: "sell" });
    expect(ticks[2].timestamp).toBe(new Date(t0 + 4000).toISOString());
    expect(closed).toEqual([{ timestamp: new Date(t0).toISOString(), open: 10, high: 12, low: 9, close: 11.5, volume: 3.5 }]);
    feed.disconnect();
    expect(streams.wanted()).toEqual([]);
  });
});
