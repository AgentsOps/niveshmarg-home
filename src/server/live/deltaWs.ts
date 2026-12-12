/**
 * Persistent upstream Delta Exchange public WebSocket client (`wss://socket.india.delta.exchange`).
 * Subscribes on demand to `all_trades` (sub-second trade ticks) and `v2/ticker` (24h change,
 * funding rate, open interest, best bid/ask), with heartbeat watchdog and jittered backoff.
 */
import { WebSocket as UndiciWebSocket } from "undici";
import { DELTA_WS_URL, deltaDispatcher } from "../market/delta";
import type { TickerMetaUpdate } from "./barBuilder";

const SILENCE_WATCHDOG_MS = 45_000;
const HEARTBEAT_CHECK_MS = 10_000;
const MAX_BACKOFF_MS = 30_000;

export interface ParsedDeltaTrade {
  sourceSymbol: string;
  price: number;
  volume: number;
  timestampMs: number;
}

export interface ParsedDeltaTicker {
  sourceSymbol: string;
  price: number | null;
  timestampMs: number;
  meta: TickerMetaUpdate;
}

function toMs(rawTs: unknown, fallbackMs = Date.now()): number {
  const n = Number(rawTs);
  if (!Number.isFinite(n) || n <= 0) return fallbackMs;
  if (n > 1e14) return Math.floor(n / 1000); // microseconds -> ms
  if (n < 1e12) return Math.floor(n * 1000); // seconds -> ms
  return Math.floor(n);
}

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function parseDeltaTradesMessage(msg: Record<string, unknown>, nowMs = Date.now()): ParsedDeltaTrade[] {
  if (msg.type !== "all_trades") return [];
  const sourceSymbol = String(msg.symbol || "").trim().toUpperCase();
  if (!sourceSymbol) return [];

  if (Array.isArray(msg.trades)) {
    const out: ParsedDeltaTrade[] = [];
    for (const item of msg.trades) {
      if (!item || typeof item !== "object") continue;
      const t = item as Record<string, unknown>;
      const price = Number(t.price);
      if (!Number.isFinite(price) || price <= 0) continue;
      const vol = Number(t.size ?? 0);
      out.push({
        sourceSymbol,
        price,
        volume: Number.isFinite(vol) && vol >= 0 ? vol : 0,
        timestampMs: toMs(t.timestamp, nowMs),
      });
    }
    return out;
  }

  const price = Number(msg.price);
  if (!Number.isFinite(price) || price <= 0) return [];
  const vol = Number(msg.size ?? 0);
  return [
    {
      sourceSymbol,
      price,
      volume: Number.isFinite(vol) && vol >= 0 ? vol : 0,
      timestampMs: toMs(msg.timestamp, nowMs),
    },
  ];
}

export function parseDeltaTickerMessage(msg: Record<string, unknown>, nowMs = Date.now()): ParsedDeltaTicker | null {
  const kind = String(msg.type || "");
  if (kind !== "v2/ticker" && kind !== "ticker") return null;
  const sourceSymbol = String(msg.symbol || "").trim().toUpperCase();
  if (!sourceSymbol) return null;

  const close = numOrNull(msg.close) ?? numOrNull(msg.mark_price) ?? numOrNull(msg.spot_price);
  const open = numOrNull(msg.open);
  const rawChange = numOrNull(msg.mark_change_24h) ?? numOrNull(msg.ltp_change_24h);
  const changePct = rawChange !== null ? rawChange : close && open && open > 0 ? ((close - open) / open) * 100 : null;
  const quotes = msg.quotes && typeof msg.quotes === "object" ? (msg.quotes as Record<string, unknown>) : {};
  const bid = numOrNull(quotes.best_bid);
  const ask = numOrNull(quotes.best_ask);
  const spread = bid !== null && ask !== null && ask >= bid ? ask - bid : undefined;

  return {
    sourceSymbol,
    price: close !== null && close > 0 ? close : null,
    timestampMs: toMs(msg.timestamp, nowMs),
    meta: {
      changePct,
      high24h: numOrNull(msg.high) ?? numOrNull(msg.mark_high_24h),
      low24h: numOrNull(msg.low) ?? numOrNull(msg.mark_low_24h),
      volume24h: numOrNull(msg.turnover_usd) ?? numOrNull(msg.turnover) ?? numOrNull(msg.volume),
      fundingRate: numOrNull(msg.funding_rate),
      oiValueUsd: numOrNull(msg.oi_value_usd),
      spread,
    },
  };
}

export interface WebSocketLike {
  readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: "open" | "message" | "error" | "close", fn: (ev: { data?: unknown; code?: number }) => void): void;
}

export class DeltaWsClient {
  private ws: WebSocketLike | null = null;
  private wantedTrades = new Set<string>();
  private wantedTickers = new Set<string>();
  private activeTrades = new Set<string>();
  private activeTickers = new Set<string>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private watchdogTimer: ReturnType<typeof setInterval> | null = null;
  private attempts = 0;
  private lastDataAt = 0;
  private started = false;
  private makeWs: (url: string) => WebSocketLike;

  connected = false;
  reconnects = 0;
  lastMessageAt: number | null = null;

  constructor(
    private readonly handlers: {
      onTrades: (trades: ParsedDeltaTrade[]) => void;
      onTicker: (ticker: ParsedDeltaTicker) => void;
      onOpen?: (reconnected: boolean) => void;
      onDisconnect?: (symbols: string[]) => void;
    },
    makeWs?: (url: string) => WebSocketLike,
  ) {
    this.makeWs =
      makeWs ??
      ((url) =>
        new UndiciWebSocket(url, {
          dispatcher: deltaDispatcher(),
        }) as unknown as WebSocketLike);
  }

  setSubscriptions(tradeSymbols: Iterable<string>, tickerSymbols: Iterable<string> = []): void {
    this.wantedTrades = new Set(Array.from(tradeSymbols, (s) => s.trim().toUpperCase()).filter(Boolean));
    this.wantedTickers = new Set(Array.from(tickerSymbols, (s) => s.trim().toUpperCase()).filter(Boolean));

    if (this.wantedTrades.size === 0 && this.wantedTickers.size === 0) {
      this.stop();
      return;
    }

    if (!this.started) {
      this.started = true;
      this.connect();
      return;
    }

    if (this.ws && this.ws.readyState === 1) {
      this.syncChannels();
    }
  }

  stop(): void {
    this.started = false;
    this.connected = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.watchdogTimer) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    const ws = this.ws;
    this.ws = null;
    this.activeTrades.clear();
    this.activeTickers.clear();
    if (ws) {
      try {
        ws.close(1000, "idle");
      } catch {
        /* ignore */
      }
    }
  }

  private sendPayload(payload: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== 1) return;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      /* onclose will trigger reconnect */
    }
  }

  private syncChannels(): void {
    if (!this.ws || this.ws.readyState !== 1) return;

    const addTrades = Array.from(this.wantedTrades).filter((s) => !this.activeTrades.has(s));
    const remTrades = Array.from(this.activeTrades).filter((s) => !this.wantedTrades.has(s));
    const addTickers = Array.from(this.wantedTickers).filter((s) => !this.activeTickers.has(s));
    const remTickers = Array.from(this.activeTickers).filter((s) => !this.wantedTickers.has(s));

    const toUnSub: Array<{ name: string; symbols: string[] }> = [];
    if (remTrades.length) toUnSub.push({ name: "all_trades", symbols: remTrades });
    if (remTickers.length) toUnSub.push({ name: "v2/ticker", symbols: remTickers });
    if (toUnSub.length) {
      this.sendPayload({ type: "unsubscribe", payload: { channels: toUnSub } });
      for (const s of remTrades) this.activeTrades.delete(s);
      for (const s of remTickers) this.activeTickers.delete(s);
    }

    const toSub: Array<{ name: string; symbols: string[] }> = [];
    if (addTrades.length) toSub.push({ name: "all_trades", symbols: addTrades });
    if (addTickers.length) toSub.push({ name: "v2/ticker", symbols: addTickers });
    if (toSub.length) {
      this.sendPayload({ type: "subscribe", payload: { channels: toSub } });
      for (const s of addTrades) this.activeTrades.add(s);
      for (const s of addTickers) this.activeTickers.add(s);
    }
  }

  private connect(): void {
    if (!this.started || this.ws || this.reconnectTimer) return;
    let ws: WebSocketLike;
    try {
      ws = this.makeWs(DELTA_WS_URL);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;
    this.activeTrades.clear();
    this.activeTickers.clear();

    ws.addEventListener("open", () => {
      if (this.ws !== ws) return;
      const reconnected = this.reconnects > 0;
      this.connected = true;
      this.attempts = 0;
      this.lastDataAt = Date.now();
      this.sendPayload({ type: "enable_heartbeat" });
      this.syncChannels();
      if (this.watchdogTimer) clearInterval(this.watchdogTimer);
      this.watchdogTimer = setInterval(() => {
        if (this.ws === ws && Date.now() - this.lastDataAt > SILENCE_WATCHDOG_MS) {
          try {
            ws.close(4000, "heartbeat timeout");
          } catch {
            /* ignore */
          }
        }
      }, HEARTBEAT_CHECK_MS);
      this.handlers.onOpen?.(reconnected);
    });

    ws.addEventListener("message", (ev) => {
      if (this.ws !== ws) return;
      const nowMs = Date.now();
      this.lastDataAt = nowMs;
      this.lastMessageAt = nowMs;
      try {
        const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        if (!msg || msg.type === "heartbeat" || msg.type === "subscriptions") return;
        const trades = parseDeltaTradesMessage(msg, nowMs);
        if (trades.length) {
          this.handlers.onTrades(trades);
          return;
        }
        const ticker = parseDeltaTickerMessage(msg, nowMs);
        if (ticker) {
          this.handlers.onTicker(ticker);
        }
      } catch {
        /* ignore malformed upstream frame */
      }
    });

    ws.addEventListener("error", () => {
      /* close fires afterwards and schedules reconnect */
    });

    ws.addEventListener("close", () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.connected = false;
      this.activeTrades.clear();
      this.activeTickers.clear();
      if (this.watchdogTimer) {
        clearInterval(this.watchdogTimer);
        this.watchdogTimer = null;
      }
      if (!this.started) return;
      this.reconnects += 1;
      this.handlers.onDisconnect?.(Array.from(this.wantedTrades));
      this.scheduleReconnect();
    });
  }

  private scheduleReconnect(): void {
    if (!this.started || this.reconnectTimer) return;
    const base = Math.min(1000 * 2 ** this.attempts, MAX_BACKOFF_MS);
    const delay = Math.round(base * 0.7 + base * 0.5 * Math.random());
    this.attempts = Math.min(this.attempts + 1, 5);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }
}
