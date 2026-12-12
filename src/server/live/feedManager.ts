/**
 * Centralized Node.js live market-data feed manager (port of niveshmarg-edge LiveFeedManager).
 *
 * - Keeps Delta Exchange `all_trades` + `v2/ticker` WebSockets warm.
 * - Aggregates incoming ticks into continuous 1-minute forming bars via `ServerBarBuilder`.
 * - Broadcasts `tick`, `bar_closed`, and `reconnected` events to same-origin `/ws/live/<id>/`,
 *   SSE streams (`/api/market/stream`), and signal/alert subscribers.
 * - Shares one singleton instance on `globalThis` across Next.js routes and the WS upgrade server.
 */
import { COINS, toDeltaSymbol } from "@/lib/crypto/coins";
import type { FeedBar } from "@/lib/gochart/barBuilder";
import { fetchDeltaQuotes } from "../market/delta";
import { LivePriceSnapshot, ServerBarBuilder } from "./barBuilder";
import { DeltaWsClient, type WebSocketLike } from "./deltaWs";

const VIEW_TTL_MS = 75_000;
const SWEEP_INTERVAL_MS = 1000;
const STALE_AFTER_MS = 90_000;

export type LiveFeedEvent =
  | { type: "tick"; canonicalId: string; data: LivePriceSnapshot; snapshot?: boolean }
  | { type: "bar_closed"; canonicalId: string; data: FeedBar }
  | { type: "reconnected"; canonicalId: string };

type EventListener = (event: LiveFeedEvent) => void;

export interface LiveFeedMetrics {
  provider: "delta";
  wsConnected: boolean;
  subscribedCryptoCount: number;
  listenerCount: number;
  lastMessageAt: number | null;
  reconnects: number;
  ticksReceived: number;
  barsClosed: number;
}

function normalizeSymbolKey(rawId: string): { canonicalId: string; sourceSymbol: string } {
  const clean = decodeURIComponent(String(rawId || "")).trim().toUpperCase();
  const sourceSymbol = toDeltaSymbol(clean);
  return { canonicalId: `CRYPTO:${sourceSymbol}`, sourceSymbol };
}

export class LiveFeedManager {
  readonly builder = new ServerBarBuilder();
  private deltaWs: DeltaWsClient;
  private listeners = new Map<string, Set<EventListener>>();
  private globalListeners = new Set<EventListener>();
  private activeViews = new Map<string, number>(); // canonicalId -> expiresAtMs
  private permanentSymbols = new Set<string>();
  private sourceToCanonical = new Map<string, string>();
  private snapshotPending = new Set<string>();
  private sweepTimer: ReturnType<typeof setInterval> | null = null;
  private ticksReceived = 0;
  private barsClosed = 0;

  constructor(opts: { makeDeltaWs?: (url: string) => WebSocketLike; prewarm?: boolean } = {}) {
    this.deltaWs = new DeltaWsClient(
      {
        onTrades: (trades) => {
          for (const tr of trades) {
            const canonicalId = this.sourceToCanonical.get(tr.sourceSymbol) ?? `CRYPTO:${tr.sourceSymbol}`;
            const res = this.builder.onTick({
              canonicalId,
              sourceSymbol: tr.sourceSymbol,
              price: tr.price,
              volume: tr.volume,
              timestampMs: tr.timestampMs,
              continuousMarket: true,
            });
            if (!res) continue;
            this.ticksReceived += 1;
            for (const closed of res.closedBars) {
              this.barsClosed += 1;
              this.emit(canonicalId, { type: "bar_closed", canonicalId, data: closed });
            }
            this.emit(canonicalId, { type: "tick", canonicalId, data: res.tick });
          }
        },
        onTicker: (t) => {
          const canonicalId = this.sourceToCanonical.get(t.sourceSymbol) ?? `CRYPTO:${t.sourceSymbol}`;
          this.builder.updateMeta(canonicalId, t.meta);
          const cur = this.builder.getLatestSnapshot(canonicalId);
          if (t.price !== null && (!cur || Date.now() - cur.receiptTs > 3000)) {
            const res = this.builder.onTick({
              canonicalId,
              sourceSymbol: t.sourceSymbol,
              price: t.price,
              volume: 0,
              timestampMs: t.timestampMs,
              continuousMarket: true,
              ...t.meta,
            });
            if (res) {
              for (const closed of res.closedBars) {
                this.barsClosed += 1;
                this.emit(canonicalId, { type: "bar_closed", canonicalId, data: closed });
              }
              this.emit(canonicalId, { type: "tick", canonicalId, data: res.tick });
            }
          }
        },
        onOpen: (reconnected) => {
          if (!reconnected) return;
          for (const canonicalId of this.desiredCryptoMap().values()) {
            this.emit(canonicalId, { type: "reconnected", canonicalId });
          }
        },
        onDisconnect: (sourceSymbols) => {
          const ids = sourceSymbols.map((s) => this.sourceToCanonical.get(s) ?? `CRYPTO:${s}`);
          this.builder.markInterrupted(ids);
        },
      },
      opts.makeDeltaWs,
    );

    if (opts.prewarm !== false) {
      for (const c of COINS) this.permanentSymbols.add(c.chartId);
      this.syncUpstreams();
      this.ensureSweepTimer();
    }
  }

  private ensureSweepTimer(): void {
    if (this.sweepTimer) return;
    this.sweepTimer = setInterval(() => {
      const now = Date.now();
      let viewsExpired = false;
      for (const [id, exp] of this.activeViews.entries()) {
        if (exp <= now) {
          this.activeViews.delete(id);
          viewsExpired = true;
        }
      }
      if (viewsExpired) this.syncUpstreams();

      const due = this.builder.closeDueBars(now);
      for (const item of due) {
        this.barsClosed += 1;
        this.emit(item.canonicalId, { type: "bar_closed", canonicalId: item.canonicalId, data: item.bar });
      }
    }, SWEEP_INTERVAL_MS);
    this.sweepTimer.unref?.();
  }

  /** Mark an instrument as actively viewed (refreshed on connect and every WS ping). */
  registerView(rawId: string, ttlMs = VIEW_TTL_MS): string {
    const { canonicalId, sourceSymbol } = normalizeSymbolKey(rawId);
    this.sourceToCanonical.set(sourceSymbol, canonicalId);
    this.activeViews.set(canonicalId, Date.now() + ttlMs);
    this.ensureSweepTimer();
    this.syncUpstreams();
    if (!this.builder.getLatestSnapshot(canonicalId)) {
      void this.warmInitialSnapshot(canonicalId, sourceSymbol);
    }
    return canonicalId;
  }

  private async warmInitialSnapshot(canonicalId: string, sourceSymbol: string): Promise<void> {
    if (this.snapshotPending.has(canonicalId)) return;
    this.snapshotPending.add(canonicalId);
    try {
      const quotes = await fetchDeltaQuotes([sourceSymbol]);
      const q = quotes[0];
      if (!q || !(q.price > 0)) return;
      if (this.builder.getLatestSnapshot(canonicalId)) return;
      const res = this.builder.onTick({
        canonicalId,
        sourceSymbol,
        price: q.price,
        volume: 0,
        timestampMs: q.upstreamTs ?? Date.now(),
        continuousMarket: true,
        changePct: q.changePct,
        high24h: q.high24h,
        low24h: q.low24h,
        volume24h: q.volume24h,
        fundingRate: q.fundingRate,
        oiValueUsd: q.oiValueUsd,
        spread: q.bestBid && q.bestAsk && q.bestAsk >= q.bestBid ? q.bestAsk - q.bestBid : undefined,
      });
      if (res) {
        this.emit(canonicalId, { type: "tick", canonicalId, data: res.tick, snapshot: true });
      }
    } catch {
      /* WS stream will populate on first trade */
    } finally {
      this.snapshotPending.delete(canonicalId);
    }
  }

  /** Subscribe to events for a specific instrument (canonicalId or sourceSymbol). */
  subscribe(rawId: string, listener: EventListener): () => void {
    const { canonicalId, sourceSymbol } = normalizeSymbolKey(rawId);
    this.sourceToCanonical.set(sourceSymbol, canonicalId);

    let set = this.listeners.get(canonicalId);
    if (!set) {
      set = new Set();
      this.listeners.set(canonicalId, set);
    }
    set.add(listener);
    this.ensureSweepTimer();
    this.syncUpstreams();
    if (!this.builder.getLatestSnapshot(canonicalId)) {
      void this.warmInitialSnapshot(canonicalId, sourceSymbol);
    }

    return () => {
      const cur = this.listeners.get(canonicalId);
      if (!cur) return;
      cur.delete(listener);
      if (cur.size === 0) {
        this.listeners.delete(canonicalId);
        this.syncUpstreams();
      }
    };
  }

  /** Subscribe to all ticks/bars across every active symbol (for batched SSE routes). */
  subscribeAll(listener: EventListener): () => void {
    this.globalListeners.add(listener);
    return () => {
      this.globalListeners.delete(listener);
    };
  }

  private desiredCryptoMap(): Map<string, string> {
    const out = new Map<string, string>();
    const collect = (raw: string) => {
      const { canonicalId, sourceSymbol } = normalizeSymbolKey(raw);
      out.set(sourceSymbol, canonicalId);
      this.sourceToCanonical.set(sourceSymbol, canonicalId);
    };
    for (const id of this.permanentSymbols) collect(id);
    for (const id of this.activeViews.keys()) collect(id);
    for (const id of this.listeners.keys()) collect(id);
    return out;
  }

  private syncUpstreams(): void {
    const cryptoSyms = Array.from(this.desiredCryptoMap().keys()).sort();
    this.deltaWs.setSubscriptions(cryptoSyms, cryptoSyms);
  }

  private emit(canonicalId: string, event: LiveFeedEvent): void {
    for (const fn of Array.from(this.listeners.get(canonicalId) ?? [])) {
      try {
        fn(event);
      } catch (err) {
        console.warn("[liveFeed] listener failed:", err);
      }
    }
    for (const fn of Array.from(this.globalListeners)) {
      try {
        fn(event);
      } catch {
        /* ignore */
      }
    }
  }

  getLatestTick(rawId: string, nowMs = Date.now()): LivePriceSnapshot | null {
    const { canonicalId } = normalizeSymbolKey(rawId);
    return this.builder.getLatestSnapshot(canonicalId, nowMs, STALE_AFTER_MS);
  }

  getLiveBar(rawId: string, nowMs = Date.now()): FeedBar | null {
    const { canonicalId } = normalizeSymbolKey(rawId);
    return this.builder.getLiveBar(canonicalId, nowMs);
  }

  metrics(): LiveFeedMetrics {
    let listenerCount = 0;
    for (const s of this.listeners.values()) listenerCount += s.size;
    return {
      provider: "delta",
      wsConnected: this.deltaWs.connected,
      subscribedCryptoCount: this.desiredCryptoMap().size,
      listenerCount,
      lastMessageAt: this.deltaWs.lastMessageAt,
      reconnects: this.deltaWs.reconnects,
      ticksReceived: this.ticksReceived,
      barsClosed: this.barsClosed,
    };
  }

  stop(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    this.deltaWs.stop();
  }
}

const g = globalThis as unknown as { __nmLiveFeed?: LiveFeedManager };
export function getLiveFeedManager(): LiveFeedManager {
  return g.__nmLiveFeed || (g.__nmLiveFeed = new LiveFeedManager());
}
export const liveFeed = getLiveFeedManager();
