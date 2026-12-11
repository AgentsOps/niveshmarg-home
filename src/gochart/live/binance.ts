/**
 * Crypto live prices straight from Binance's public market-data WebSocket (no key, no server in
 * the path). One connection per tab carries every stream the chart needs, following Binance's
 * rules (binance-spot-api-docs, web-socket-streams.md):
 *
 * - Hosts: wss://data-stream.binance.vision (market data only) first, then
 *   wss://stream.binance.com:443 when a connection to it fails before opening.
 * - Combined stream (/stream?streams=a/b), stream names lowercase; payloads come wrapped as
 *   { stream, data }.
 * - At most 5 incoming messages a second per connection (SUBSCRIBE / UNSUBSCRIBE count), and an
 *   IP that keeps getting disconnected can be banned: control messages are batched (one
 *   SUBSCRIBE / UNSUBSCRIBE with every stream in params) and sent at most every 250 ms.
 * - 300 connection attempts per 5 minutes per IP: reconnects back off with jitter (1 s to 30 s).
 * - A connection lasts at most 24 hours and a `serverShutdown` event warns before a close: the
 *   socket reconnects then, and on its own just before 24 hours.
 * - The server pings every 20 s; the browser answers by itself.
 *
 * The chart's feed (openBinanceFeed) uses <sym>@kline_1m (Binance's own forming 1m bar, every
 * 2 s, `x` when it closes) and <sym>@aggTrade (each trade as it happens, `m` = buyer is maker),
 * in the tick / closed-bar shape edge's live socket sends, so the datafeed folds them as before.
 */

export const BINANCE_WS_HOSTS = ["wss://data-stream.binance.vision", "wss://stream.binance.com:443"];
export const CONTROL_GAP_MS = 250;
export const MAX_BACKOFF_MS = 30_000;
/** Reconnect a little before Binance's 24 h limit. */
export const MAX_CONNECTION_MS = 23 * 3600_000 + 50 * 60_000;
/** No message for this long while subscribed: the connection is treated as dead. */
export const SILENCE_MS = 60_000;

export type FeedStatus = "connecting" | "live" | "down";
type DataListener = (data: any) => void;

export interface WebSocketLike {
  readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((ev: any) => void) | null;
  onmessage: ((ev: { data: any }) => void) | null;
  onerror: ((ev: any) => void) | null;
  onclose: ((ev: { code: number }) => void) | null;
}

export interface BinanceStreamsOptions {
  hosts?: string[];
  makeSocket?: (url: string) => WebSocketLike;
  /** Timers, swapped in tests. */
  setTimeout?: (fn: () => void, ms: number) => any;
  clearTimeout?: (t: any) => void;
  now?: () => number;
  random?: () => number;
}

/**
 * A stream name as Binance spells it: the symbol lowercase, the rest as given
 * ("BTCUSDT@aggTrade" → "btcusdt@aggTrade"; the docs: "All symbols for streams are lowercase").
 * Lowercasing the whole name ("@aggtrade") is wrong: those messages never matched a listener.
 */
export function streamName(stream: string): string {
  const at = stream.indexOf("@");
  return at === -1 ? stream.toLowerCase() : stream.slice(0, at).toLowerCase() + stream.slice(at);
}

/** The delay before reconnect attempt `n` (0-based): doubling from 1 s to the cap, plus up to 25 % jitter. */
export function backoffDelay(n: number, random: () => number = Math.random): number {
  const base = Math.min(1000 * 2 ** n, MAX_BACKOFF_MS);
  return Math.round(base + base * 0.25 * random());
}

export class BinanceStreams {
  private hosts: string[];
  private opts: BinanceStreamsOptions;
  private ws: WebSocketLike | null = null;
  private host = 0;
  /** Streams wanted, each with its listeners. */
  private listeners = new Map<string, Set<DataListener>>();
  /** Streams the open connection is subscribed to (URL plus confirmed SUBSCRIBEs sent). */
  private live = new Set<string>();
  private pendingSub = new Set<string>();
  private pendingUnsub = new Set<string>();
  private controlTimer: any = null;
  private lastControl = Number.NEGATIVE_INFINITY;
  private nextId = 1;
  private attempts = 0;
  private everOpened = false;
  private reconnectTimer: any = null;
  private lifetimeTimer: any = null;
  private silenceTimer: any = null;
  private statusListeners = new Set<(s: FeedStatus, message?: string) => void>();
  private reconnectListeners = new Set<() => void>();
  status: FeedStatus = "connecting";

  constructor(opts: BinanceStreamsOptions = {}) {
    this.opts = opts;
    this.hosts = opts.hosts || BINANCE_WS_HOSTS;
  }

  private get setT() {
    return this.opts.setTimeout || ((fn: () => void, ms: number) => setTimeout(fn, ms));
  }
  private get clearT() {
    return this.opts.clearTimeout || ((t: any) => clearTimeout(t));
  }
  private now(): number {
    return this.opts.now ? this.opts.now() : Date.now();
  }

  onStatus(fn: (s: FeedStatus, message?: string) => void): () => void {
    this.statusListeners.add(fn);
    return () => this.statusListeners.delete(fn);
  }

  /** Called after the connection comes back from a drop (bars may have closed meanwhile). */
  onReconnected(fn: () => void): () => void {
    this.reconnectListeners.add(fn);
    return () => this.reconnectListeners.delete(fn);
  }

  private setStatus(s: FeedStatus, message?: string): void {
    if (this.status === s && s !== "down") return;
    this.status = s;
    for (const fn of Array.from(this.statusListeners)) fn(s, message);
  }

  /** The streams wanted right now, sorted (for the connection URL). */
  wanted(): string[] {
    return Array.from(this.listeners.keys()).sort();
  }

  /** Listen to `stream` (e.g. "btcusdt@aggTrade"). Returns the unsubscribe function. */
  subscribe(stream: string, fn: DataListener): () => void {
    const name = streamName(stream);
    let set = this.listeners.get(name);
    if (!set) {
      set = new Set();
      this.listeners.set(name, set);
      this.pendingUnsub.delete(name);
      if (this.ws && this.ws.readyState === 1 && !this.live.has(name)) this.pendingSub.add(name);
    }
    set.add(fn);
    this.ensureOpen();
    this.scheduleControl();
    return () => {
      const current = this.listeners.get(name);
      if (!current) return;
      current.delete(fn);
      if (current.size) return;
      this.listeners.delete(name);
      this.pendingSub.delete(name);
      if (this.live.has(name)) this.pendingUnsub.add(name);
      if (!this.listeners.size) this.shutdown();
      else this.scheduleControl();
    };
  }

  private ensureOpen(): void {
    if (this.ws || this.reconnectTimer || !this.listeners.size) return;
    this.connect();
  }

  private connect(): void {
    const streams = this.wanted();
    if (!streams.length) return;
    const url = `${this.hosts[this.host]}/stream?streams=${streams.join("/")}`;
    const make = this.opts.makeSocket || ((u: string) => new WebSocket(u) as unknown as WebSocketLike);
    let ws: WebSocketLike;
    try {
      ws = make(url);
    } catch {
      this.scheduleReconnect(true);
      return;
    }
    this.ws = ws;
    this.live = new Set(streams);
    this.pendingSub.clear();
    this.pendingUnsub.clear();
    let opened = false;
    this.setStatus("connecting");

    ws.onopen = () => {
      if (this.ws !== ws) return;
      opened = true;
      const wasReconnect = this.everOpened;
      this.everOpened = true;
      this.attempts = 0;
      this.setStatus("live");
      this.armSilence();
      this.lifetimeTimer = this.setT(() => {
        if (this.ws === ws) this.restart();
      }, MAX_CONNECTION_MS);
      // Streams asked for while it was opening
      for (const s of this.wanted()) if (!this.live.has(s)) this.pendingSub.add(s);
      for (const s of this.live) if (!this.listeners.has(s)) this.pendingUnsub.add(s);
      this.scheduleControl();
      if (wasReconnect) for (const fn of Array.from(this.reconnectListeners)) fn();
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      this.armSilence();
      let msg: any;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if (msg && msg.data && msg.data.e === "serverShutdown") {
        this.restart();
        return;
      }
      if (msg && "id" in msg && !("stream" in msg)) {
        if (msg.error || msg.code) console.warn("Binance stream control message failed:", msg);
        return;
      }
      const stream = String(msg?.stream || "");
      const set = this.listeners.get(stream) || this.listeners.get(streamName(stream));
      if (!set) return;
      for (const fn of Array.from(set)) {
        try {
          fn(msg.data);
        } catch (err) {
          console.warn("Binance stream listener failed:", err);
        }
      }
    };
    ws.onerror = () => {
      /* onclose follows and decides */
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.dropSocket();
      // Never opened: this host may be blocked here, so the next attempt tries the other one
      this.scheduleReconnect(!opened);
    };
  }

  private armSilence(): void {
    if (this.silenceTimer) this.clearT(this.silenceTimer);
    this.silenceTimer = this.setT(() => {
      if (this.ws) this.restart();
    }, SILENCE_MS);
  }

  private dropSocket(): void {
    for (const t of [this.lifetimeTimer, this.silenceTimer, this.controlTimer]) if (t) this.clearT(t);
    this.lifetimeTimer = this.silenceTimer = this.controlTimer = null;
    const ws = this.ws;
    this.ws = null;
    this.live.clear();
    if (ws) {
      ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
      try {
        ws.close();
      } catch {
        /* already closed */
      }
    }
  }

  /** Close and open again now (serverShutdown, the 24 h limit, a silent connection). */
  restart(): void {
    this.dropSocket();
    if (this.listeners.size) this.connect();
  }

  private scheduleReconnect(switchHost: boolean): void {
    if (!this.listeners.size || this.reconnectTimer) return;
    if (switchHost) this.host = (this.host + 1) % this.hosts.length;
    const delay = backoffDelay(this.attempts, this.opts.random);
    this.attempts += 1;
    // Both hosts failed at least once in a row: say so (history still shows)
    if (this.attempts >= this.hosts.length) this.setStatus("down", "Live prices from Binance can't be reached from this network right now. Retrying…");
    this.reconnectTimer = this.setT(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private scheduleControl(): void {
    if (this.controlTimer || !this.ws || this.ws.readyState !== 1) return;
    if (!this.pendingSub.size && !this.pendingUnsub.size) return;
    const wait = Math.max(0, this.lastControl + CONTROL_GAP_MS - this.now());
    this.controlTimer = this.setT(() => {
      this.controlTimer = null;
      this.flushControl();
    }, wait);
  }

  /** Send one batched control message (unsubscribes first), then schedule the next. */
  private flushControl(): void {
    const ws = this.ws;
    if (!ws || ws.readyState !== 1) return;
    let method: "SUBSCRIBE" | "UNSUBSCRIBE" | null = null;
    let params: string[] = [];
    if (this.pendingUnsub.size) {
      method = "UNSUBSCRIBE";
      params = Array.from(this.pendingUnsub);
      this.pendingUnsub.clear();
      params.forEach((s) => this.live.delete(s));
    } else if (this.pendingSub.size) {
      method = "SUBSCRIBE";
      params = Array.from(this.pendingSub);
      this.pendingSub.clear();
      params.forEach((s) => this.live.add(s));
    }
    if (!method) return;
    ws.send(JSON.stringify({ method, params, id: this.nextId++ }));
    this.lastControl = this.now();
    this.scheduleControl();
  }

  /** Nothing is wanted any more: close the connection and stop retrying. */
  private shutdown(): void {
    if (this.reconnectTimer) this.clearT(this.reconnectTimer);
    this.reconnectTimer = null;
    this.dropSocket();
    this.pendingSub.clear();
    this.pendingUnsub.clear();
    this.everOpened = false;
    this.attempts = 0;
    this.setStatus("connecting");
  }
}

let shared: BinanceStreams | null = null;

/** The tab's one Binance connection. */
export function binanceStreams(): BinanceStreams {
  if (!shared) {
    shared = new BinanceStreams();
    // For the browser console, as edge exposes the chart (window.NMCGoChartingChart)
    if (typeof window !== "undefined") (window as any).NMCBinanceStreams = shared;
  }
  return shared;
}

/** The handlers edge's datafeed gives its live socket. */
export interface FeedHandlers {
  onTick: (tick: any, opts?: { snapshot?: boolean }) => void;
  onBarClosed: (bar: any) => void;
  onReconnected: () => void;
}

/** A Binance 1m kline payload's `k` as the feed's bar ({ timestamp: ISO open, ohlcv }). */
export function klineBar(k: any) {
  return {
    timestamp: new Date(Number(k.t)).toISOString(),
    open: Number(k.o),
    high: Number(k.h),
    low: Number(k.l),
    close: Number(k.c),
    volume: Number(k.v),
  };
}

/**
 * The live feed of one Binance symbol for the datafeed: kline_1m updates as ticks carrying the
 * forming 1m bar (and the bar closed when `x`), aggTrades as ticks with their quantity.
 */
export function openBinanceFeed(symbol: string, handlers: FeedHandlers, streams: BinanceStreams = binanceStreams()): { disconnect(): void } {
  const sym = symbol.toLowerCase();
  // The datafeed drops a tick older than the last one it folded. A kline's event time runs up to
  // 2 s ahead of the trades still arriving, so stamping kline ticks with it dropped those trades
  // (their volume never reached the bar). A kline tick is stamped with the newest trade time seen
  // instead (or its bar's open before any trade), so it never gets ahead of the trades.
  let lastTradeMs = 0;
  const offKline = streams.subscribe(`${sym}@kline_1m`, (data) => {
    const k = data?.k;
    if (!k) return;
    const bar = klineBar(k);
    handlers.onTick({ price: bar.close, volume: 0, timestamp: new Date(Math.max(lastTradeMs, Number(k.t) || 0)).toISOString(), bar });
    if (k.x) handlers.onBarClosed(bar);
  });
  const offTrade = streams.subscribe(`${sym}@aggTrade`, (data) => {
    const price = Number(data?.p);
    const time = Number(data?.T);
    if (!Number.isFinite(price) || !Number.isFinite(time)) return;
    lastTradeMs = Math.max(lastTradeMs, time);
    handlers.onTick({ price, volume: Number(data.q) || 0, timestamp: new Date(time).toISOString(), takerSide: data.m ? "sell" : "buy" });
  });
  const offReconnect = streams.onReconnected(() => handlers.onReconnected());
  return {
    disconnect() {
      offKline();
      offTrade();
      offReconnect();
    },
  };
}
