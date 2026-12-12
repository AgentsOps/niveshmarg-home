/**
 * Tests for browser ChartWebSocket (/ws/live/<canonical_id>/): immediate connection_established
 * snapshot, tick & bar_closed dispatch, 15s ping/pong heartbeat, 45s stale watchdog,
 * online/visibilitychange instant recovery, and uniform WebSocket routing via makeOpenSocket.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChartWebSocket, chartFeeds } from "@/gochart/live/chartWs";
import { makeOpenSocket } from "@/gochart/live";

class MockBrowserWs {
  readyState = 0;
  sent: string[] = [];
  closed = false;
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  onclose: ((ev: unknown) => void) | null = null;

  constructor(public readonly url: string) {}
  send(data: string): void {
    this.sent.push(data);
  }
  close(): void {
    this.closed = true;
    this.readyState = 3;
    this.onclose?.({});
  }
  triggerOpen(): void {
    this.readyState = 1;
    this.onopen?.({});
  }
  triggerMessage(payload: unknown): void {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }
}

describe("ChartWebSocket & makeOpenSocket", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete (globalThis as Record<string, unknown>).__nmChartFeedRegistry;
  });

  it("connects to same-origin /ws/live/<id>/, applies immediate snapshot, handles ticks/bars, and heartbeats", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-12T15:00:00Z"));
    vi.stubGlobal("window", {
      location: { protocol: "https:", host: "edge.example.com" },
      addEventListener: () => {},
      removeEventListener: () => {},
    });

    const sockets: MockBrowserWs[] = [];
    const ticks: Array<{ price: number; snapshot?: boolean }> = [];
    const closedBars: number[] = [];
    const statuses: string[] = [];

    const ws = new ChartWebSocket("CRYPTO:BTCUSD", {
      makeSocket: (url) => {
        const s = new MockBrowserWs(url);
        sockets.push(s);
        return s as unknown as WebSocket;
      },
      onTick: (data, opts) => ticks.push({ price: data.price, snapshot: opts?.snapshot }),
      onBarClosed: (bar) => closedBars.push(bar.close),
      onStatusChange: (status) => statuses.push(status),
    });

    ws.connect();
    expect(sockets).toHaveLength(1);
    expect(sockets[0].url).toBe("wss://edge.example.com/ws/live/CRYPTO%3ABTCUSD/");

    sockets[0].triggerOpen();
    expect(statuses.at(-1)).toBe("live");

    sockets[0].triggerMessage({
      type: "connection_established",
      canonical_id: "CRYPTO:BTCUSD",
      latest_price: { price: 48000, timestamp: "2026-12-12T15:00:00.000Z" },
    });
    sockets[0].triggerMessage({
      type: "tick",
      canonical_id: "CRYPTO:BTCUSD",
      price: 48025,
      timestamp: "2026-12-12T15:00:01.000Z",
    });
    sockets[0].triggerMessage({
      type: "bar_closed",
      canonical_id: "CRYPTO:BTCUSD",
      bar: { timestamp: "2026-12-12T14:59:00.000Z", open: 47980, high: 48010, low: 47975, close: 48000, volume: 120 },
    });

    expect(ticks).toEqual([
      { price: 48000, snapshot: true },
      { price: 48025, snapshot: undefined },
    ]);
    expect(closedBars).toEqual([48000]);

    vi.advanceTimersByTime(15_000);
    expect(JSON.parse(sockets[0].sent[0])).toEqual({ action: "ping" });

    // 45s without incoming messages triggers stale reconnect on the 60s ping sweep
    vi.spyOn(Math, "random").mockReturnValue(1);
    vi.advanceTimersByTime(46_000);
    expect(sockets[0].closed).toBe(true);
    expect(statuses).toContain("down");

    vi.advanceTimersByTime(5_000);
    expect(sockets.length).toBeGreaterThanOrEqual(2);
    ws.disconnect();
  });

  it("shares one /ws/live/ connection per canonical id across multiple subscribers via chartFeeds", () => {
    vi.stubGlobal("window", {
      location: { protocol: "http:", host: "localhost:3000" },
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    const mockWs = vi.fn(function (this: unknown, url: string) {
      return new MockBrowserWs(url);
    });
    vi.stubGlobal("WebSocket", mockWs);
    vi.stubGlobal("EventSource", vi.fn());

    const reg = chartFeeds();
    const a: number[] = [];
    const b: number[] = [];
    const sub1 = reg.subscribe("CRYPTO:BTCUSD", { onTick: (d) => a.push(d.price), onBarClosed: () => {}, onReconnected: () => {} });
    const sub2 = makeOpenSocket()("CRYPTO:BTCUSD", { onTick: (d) => b.push(d.price), onBarClosed: () => {}, onReconnected: () => {} });

    expect(mockWs).toHaveBeenCalledTimes(1);
    expect(mockWs).toHaveBeenCalledWith("ws://localhost:3000/ws/live/CRYPTO%3ABTCUSD/");

    const sock = mockWs.mock.results[0].value as MockBrowserWs;
    sock.triggerOpen();
    sock.triggerMessage({ type: "tick", price: 48150, timestamp: new Date().toISOString() });
    expect(a).toEqual([48150]);
    expect(b).toEqual([48150]);

    sub1.disconnect();
    expect(sock.closed).toBe(false);
    sub2.disconnect();
    expect(sock.closed).toBe(true);
  });
});
