/**
 * Real-time browser WebSocket manager (ported from niveshmarg-edge's ChartWebSocket).
 * Connects to same-origin `/ws/live/<canonical_id>/` with 15s ping heartbeat, 45s stale
 * detection, jittered exponential backoff, instant `online`/`visibilitychange` wake-up,
 * and shared reference-counted listeners across charts and alerts.
 */
import type { FeedHandlers, FeedStatus } from "./sse";

export interface ChartWebSocketOptions {
  onTick?: (data: any, opts?: { snapshot?: boolean }) => void;
  onBarClosed?: (bar: any) => void;
  onStatusChange?: (status: FeedStatus, label?: string) => void;
  onReconnected?: () => void;
  makeSocket?: (url: string) => WebSocket;
}

export class ChartWebSocket {
  public canonicalId: string;
  public onTick: (data: any, opts?: { snapshot?: boolean }) => void;
  public onBarClosed: (bar: any) => void;
  public onStatusChange: (status: FeedStatus, label?: string) => void;
  public onReconnected: () => void;
  private makeSocket: (url: string) => WebSocket;

  public socket: WebSocket | null = null;
  public reconnectAttempts = 0;
  public reconnectDelay = 1500;
  public maxReconnectDelay = 30000;
  public reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  public pingInterval: ReturnType<typeof setInterval> | null = null;
  public pingEveryMs = 15000;
  public staleAfterMs = 45000;
  public lastMessageAt = 0;
  public isClosedExplicitly = false;
  public hasConnectedBefore = false;
  public status: FeedStatus = "connecting";

  private onOnline = () => {
    if (!this.isClosedExplicitly && (!this.socket || this.socket.readyState === 3)) {
      this.reconnectAttempts = 0;
      this.connectNow();
    }
  };

  private onVisible = () => {
    if (typeof document === "undefined" || document.visibilityState !== "visible" || this.isClosedExplicitly) return;
    if (!this.socket || this.socket.readyState !== 1 || this.isStale()) {
      this.dropSocket();
      this.reconnectAttempts = 0;
      this.connectNow();
    }
  };

  constructor(canonicalId: string, options: ChartWebSocketOptions = {}) {
    this.canonicalId = canonicalId;
    this.onTick = options.onTick || (() => {});
    this.onBarClosed = options.onBarClosed || (() => {});
    this.onStatusChange = options.onStatusChange || (() => {});
    this.onReconnected = options.onReconnected || (() => {});
    this.makeSocket = options.makeSocket || ((url) => new WebSocket(url));

    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("online", this.onOnline);
    }
    if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
      document.addEventListener("visibilitychange", this.onVisible);
    }
  }

  public isStale(nowMs = Date.now()): boolean {
    return this.lastMessageAt > 0 && nowMs - this.lastMessageAt > this.staleAfterMs;
  }

  private setStatus(status: FeedStatus, label?: string): void {
    this.status = status;
    this.onStatusChange(status, label);
  }

  public dropSocket(): void {
    this.stopPing();
    if (!this.socket) return;
    const old = this.socket;
    this.socket = null;
    old.onopen = old.onmessage = old.onerror = old.onclose = null;
    try {
      old.close();
    } catch {
      /* socket already closing */
    }
  }

  public connectNow(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.connect();
  }

  public connect(): void {
    this.dropSocket();
    this.isClosedExplicitly = false;
    this.setStatus("connecting");

    if (typeof window === "undefined") return;
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const endpoint = `${protocol}//${window.location.host}/ws/live/${encodeURIComponent(this.canonicalId)}/`;

    try {
      this.socket = this.makeSocket(endpoint);
    } catch {
      this.scheduleReconnect();
      return;
    }

    const sock = this.socket;
    sock.onopen = () => {
      if (this.socket !== sock) return;
      this.reconnectAttempts = 0;
      this.lastMessageAt = Date.now();
      this.setStatus("live");
      this.startPing();
      if (this.hasConnectedBefore) {
        this.onReconnected();
      }
      this.hasConnectedBefore = true;
    };

    sock.onmessage = (event) => {
      if (this.socket !== sock) return;
      this.lastMessageAt = Date.now();
      try {
        const data = JSON.parse(String(event.data));
        if (data?.type === "tick") {
          this.onTick(data, data.snapshot ? { snapshot: true } : undefined);
        } else if (data?.type === "bar_closed") {
          this.onBarClosed(data.bar);
        } else if (data?.type === "connection_established" && data.latest_price) {
          this.onTick(data.latest_price, { snapshot: true });
        } else if (data?.type === "reconnected") {
          this.onReconnected();
        }
      } catch {
        /* ignore malformed packet */
      }
    };

    sock.onerror = () => {
      if (this.socket !== sock) return;
      this.setStatus("down", "Live WebSocket encountered an error.");
    };

    sock.onclose = () => {
      if (this.socket !== sock) return;
      this.stopPing();
      this.socket = null;
      if (!this.isClosedExplicitly) {
        this.scheduleReconnect();
      } else {
        this.setStatus("down");
      }
    };
  }

  public scheduleReconnect(): void {
    if (this.isClosedExplicitly || this.reconnectTimer) return;
    const ceiling = Math.min(this.reconnectDelay * 1.5 ** this.reconnectAttempts, this.maxReconnectDelay);
    const delay = Math.round(ceiling / 2 + Math.random() * (ceiling / 2));
    this.reconnectAttempts += 1;
    this.setStatus("down", `Live feed offline; reconnecting (attempt ${this.reconnectAttempts})...`);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.isClosedExplicitly) this.connect();
    }, delay);
  }

  public startPing(): void {
    this.stopPing();
    this.pingInterval = setInterval(() => {
      if (this.isStale()) {
        this.dropSocket();
        this.scheduleReconnect();
        return;
      }
      if (this.socket && this.socket.readyState === 1) {
        try {
          this.socket.send(JSON.stringify({ action: "ping" }));
        } catch {
          /* onclose reconnects */
        }
      }
    }, this.pingEveryMs);
  }

  public stopPing(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  public disconnect(): void {
    this.isClosedExplicitly = true;
    this.stopPing();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.dropSocket();
    if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
      window.removeEventListener("online", this.onOnline);
    }
    if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
      document.removeEventListener("visibilitychange", this.onVisible);
    }
  }
}

interface SharedChannel {
  ws: ChartWebSocket;
  feeds: Set<FeedHandlers>;
  statuses: Set<(status: FeedStatus, message?: string) => void>;
  lastSnapshot: any | null;
}

class ChartFeedRegistry {
  private channels = new Map<string, SharedChannel>();

  subscribe(
    canonicalId: string,
    handlers: FeedHandlers,
    onStatus?: (status: FeedStatus, message?: string) => void,
    makeSocket?: (url: string) => WebSocket,
  ): { disconnect(): void } {
    let channel = this.channels.get(canonicalId);
    if (!channel) {
      const ch: SharedChannel = {
        ws: null as unknown as ChartWebSocket,
        feeds: new Set(),
        statuses: new Set(),
        lastSnapshot: null,
      };
      ch.ws = new ChartWebSocket(canonicalId, {
        makeSocket,
        onTick: (data, opts) => {
          ch.lastSnapshot = data;
          for (const h of Array.from(ch.feeds)) h.onTick(data, opts);
        },
        onBarClosed: (bar) => {
          for (const h of Array.from(ch.feeds)) h.onBarClosed(bar);
        },
        onReconnected: () => {
          for (const h of Array.from(ch.feeds)) h.onReconnected();
        },
        onStatusChange: (status, message) => {
          for (const fn of Array.from(ch.statuses)) fn(status, message);
        },
      });
      this.channels.set(canonicalId, ch);
      channel = ch;
      ch.ws.connect();
    }

    channel.feeds.add(handlers);
    if (onStatus) {
      channel.statuses.add(onStatus);
      onStatus(channel.ws.status);
    }
    if (channel.lastSnapshot) {
      handlers.onTick(channel.lastSnapshot, { snapshot: true });
    }

    return {
      disconnect: () => {
        const cur = this.channels.get(canonicalId);
        if (!cur) return;
        cur.feeds.delete(handlers);
        if (onStatus) cur.statuses.delete(onStatus);
        if (cur.feeds.size === 0) {
          cur.ws.disconnect();
          this.channels.delete(canonicalId);
        }
      },
    };
  }
}

const g = globalThis as unknown as { __nmChartFeedRegistry?: ChartFeedRegistry };
export function chartFeeds(): ChartFeedRegistry {
  return g.__nmChartFeedRegistry || (g.__nmChartFeedRegistry = new ChartFeedRegistry());
}

export function openChartWsFeed(
  canonicalId: string,
  handlers: FeedHandlers,
  onStatus?: (status: FeedStatus, message?: string) => void,
): { disconnect(): void } {
  return chartFeeds().subscribe(canonicalId, handlers, onStatus);
}
