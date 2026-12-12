/**
 * In-memory 1-minute bar builder and latest-tick store for Niveshmarg Edge (Node.js port of
 * niveshmarg-edge/apps/market_data/bar_builder.py).
 */
import type { FeedBar } from "@/lib/gochart/barBuilder";
import type { DataAvailability } from "@/lib/market/types";

export const MAX_QUIET_FILL_MINUTES = 60;
export const CLOSE_GRACE_MS = 2000;
const MINUTE_SEC = 60;

export interface NormalizedTick {
  canonicalId: string;
  sourceSymbol: string;
  price: number;
  volume: number;
  timestampMs: number;
  continuousMarket: boolean;
  spread?: number;
  changePct?: number | null;
  high24h?: number | null;
  low24h?: number | null;
  volume24h?: number | null;
  fundingRate?: number | null;
  oiValueUsd?: number | null;
}

export interface LivePriceSnapshot {
  canonicalId: string;
  sourceSymbol: string;
  price: number;
  volume: number;
  timestamp: string;
  timestampMs: number;
  receiptTs: number;
  upstreamTs: number | null;
  bar: FeedBar;
  spread?: number;
  changePct: number | null;
  high24h: number | null;
  low24h: number | null;
  volume24h: number | null;
  fundingRate: number | null;
  oiValueUsd: number | null;
  availability: DataAvailability;
  stale: boolean;
}

export interface BarBuilderTickResult {
  tick: LivePriceSnapshot;
  closedBars: FeedBar[];
}

interface ActiveBarState {
  canonicalId: string;
  sourceSymbol: string;
  timeSec: number;
  continuousMarket: boolean;
  bar: FeedBar;
}

export interface TickerMetaUpdate {
  changePct?: number | null;
  high24h?: number | null;
  low24h?: number | null;
  volume24h?: number | null;
  fundingRate?: number | null;
  oiValueUsd?: number | null;
  spread?: number;
}

export class ServerBarBuilder {
  private activeBars = new Map<string, ActiveBarState>();
  private lastClosed = new Map<string, { timeSec: number; close: number; continuousMarket: boolean }>();
  private interrupted = new Set<string>();
  private latest = new Map<string, LivePriceSnapshot>();
  private meta = new Map<string, TickerMetaUpdate>();

  markInterrupted(canonicalIds: Iterable<string>): void {
    for (const id of canonicalIds) this.interrupted.add(id);
  }

  updateMeta(canonicalId: string, update: TickerMetaUpdate): void {
    const prev = this.meta.get(canonicalId) ?? {};
    const merged: TickerMetaUpdate = {
      changePct: update.changePct !== undefined ? update.changePct : prev.changePct,
      high24h: update.high24h !== undefined ? update.high24h : prev.high24h,
      low24h: update.low24h !== undefined ? update.low24h : prev.low24h,
      volume24h: update.volume24h !== undefined ? update.volume24h : prev.volume24h,
      fundingRate: update.fundingRate !== undefined ? update.fundingRate : prev.fundingRate,
      oiValueUsd: update.oiValueUsd !== undefined ? update.oiValueUsd : prev.oiValueUsd,
      spread: update.spread !== undefined ? update.spread : prev.spread,
    };
    this.meta.set(canonicalId, merged);
    const cur = this.latest.get(canonicalId);
    if (cur) {
      this.latest.set(canonicalId, {
        ...cur,
        changePct: merged.changePct ?? cur.changePct,
        high24h: merged.high24h ?? cur.high24h,
        low24h: merged.low24h ?? cur.low24h,
        volume24h: merged.volume24h ?? cur.volume24h,
        fundingRate: merged.fundingRate ?? cur.fundingRate,
        oiValueUsd: merged.oiValueUsd ?? cur.oiValueUsd,
        spread: merged.spread ?? cur.spread,
      });
    }
  }

  private quietBarsBetween(fromSec: number, closePrice: number, toSec: number): FeedBar[] {
    const missing = Math.floor((toSec - fromSec) / MINUTE_SEC) - 1;
    if (missing <= 0 || missing > MAX_QUIET_FILL_MINUTES) return [];
    const out: FeedBar[] = [];
    for (let i = 1; i <= missing; i++) {
      out.push({
        timestamp: new Date((fromSec + i * MINUTE_SEC) * 1000).toISOString(),
        open: closePrice,
        high: closePrice,
        low: closePrice,
        close: closePrice,
        volume: 0,
      });
    }
    return out;
  }

  onTick(tick: NormalizedTick, nowMs = Date.now()): BarBuilderTickResult | null {
    if (!Number.isFinite(tick.price) || tick.price <= 0 || !Number.isFinite(tick.timestampMs)) return null;

    const tickSec = Math.floor(tick.timestampMs / 1000);
    const minuteSec = Math.floor(tickSec / MINUTE_SEC) * MINUTE_SEC;
    const prev = this.latest.get(tick.canonicalId);
    if (prev && tick.timestampMs < prev.timestampMs && minuteSec < Math.floor(prev.timestampMs / 60_000) * 60) {
      return null;
    }

    const current = this.activeBars.get(tick.canonicalId);
    if (current && minuteSec < current.timeSec) {
      return null;
    }

    const wasInterrupted = this.interrupted.delete(tick.canonicalId);
    const closedBars: FeedBar[] = [];

    if (!current) {
      const prior = this.lastClosed.get(tick.canonicalId);
      if (prior) this.lastClosed.delete(tick.canonicalId);
      if (prior && tick.continuousMarket && !wasInterrupted && minuteSec > prior.timeSec) {
        closedBars.push(...this.quietBarsBetween(prior.timeSec, prior.close, minuteSec));
      }
      this.activeBars.set(tick.canonicalId, {
        canonicalId: tick.canonicalId,
        sourceSymbol: tick.sourceSymbol,
        timeSec: minuteSec,
        continuousMarket: tick.continuousMarket,
        bar: {
          timestamp: new Date(minuteSec * 1000).toISOString(),
          open: tick.price,
          high: tick.price,
          low: tick.price,
          close: tick.price,
          volume: tick.volume,
        },
      });
    } else if (minuteSec > current.timeSec) {
      closedBars.push({ ...current.bar });
      if (tick.continuousMarket && !wasInterrupted) {
        closedBars.push(...this.quietBarsBetween(current.timeSec, current.bar.close, minuteSec));
      }
      this.activeBars.set(tick.canonicalId, {
        canonicalId: tick.canonicalId,
        sourceSymbol: tick.sourceSymbol,
        timeSec: minuteSec,
        continuousMarket: tick.continuousMarket,
        bar: {
          timestamp: new Date(minuteSec * 1000).toISOString(),
          open: tick.price,
          high: tick.price,
          low: tick.price,
          close: tick.price,
          volume: tick.volume,
        },
      });
    } else {
      current.bar.high = Math.max(current.bar.high, tick.price);
      current.bar.low = Math.min(current.bar.low, tick.price);
      current.bar.close = tick.price;
      current.bar.volume += tick.volume;
    }

    if (
      tick.changePct !== undefined ||
      tick.high24h !== undefined ||
      tick.low24h !== undefined ||
      tick.volume24h !== undefined ||
      tick.fundingRate !== undefined ||
      tick.oiValueUsd !== undefined ||
      tick.spread !== undefined
    ) {
      this.updateMeta(tick.canonicalId, tick);
    }

    const active = this.activeBars.get(tick.canonicalId)!;
    const meta = this.meta.get(tick.canonicalId) ?? {};
    const snapshot: LivePriceSnapshot = {
      canonicalId: tick.canonicalId,
      sourceSymbol: tick.sourceSymbol,
      price: tick.price,
      volume: tick.volume,
      timestamp: new Date(tick.timestampMs).toISOString(),
      timestampMs: tick.timestampMs,
      receiptTs: nowMs,
      upstreamTs: tick.timestampMs,
      bar: { ...active.bar },
      spread: tick.spread ?? meta.spread,
      changePct: meta.changePct ?? null,
      high24h: meta.high24h ?? null,
      low24h: meta.low24h ?? null,
      volume24h: meta.volume24h ?? null,
      fundingRate: meta.fundingRate ?? null,
      oiValueUsd: meta.oiValueUsd ?? null,
      availability: "live",
      stale: false,
    };
    this.latest.set(tick.canonicalId, snapshot);
    return { tick: snapshot, closedBars };
  }

  /** Close forming bars whose minute has elapsed past CLOSE_GRACE_MS. */
  closeDueBars(nowMs = Date.now()): Array<{ canonicalId: string; sourceSymbol: string; bar: FeedBar }> {
    const due: Array<{ canonicalId: string; sourceSymbol: string; bar: FeedBar }> = [];
    for (const [canonicalId, active] of this.activeBars.entries()) {
      if (nowMs >= (active.timeSec + MINUTE_SEC) * 1000 + CLOSE_GRACE_MS) {
        this.activeBars.delete(canonicalId);
        this.lastClosed.set(canonicalId, {
          timeSec: active.timeSec,
          close: active.bar.close,
          continuousMarket: active.continuousMarket,
        });
        due.push({ canonicalId, sourceSymbol: active.sourceSymbol, bar: { ...active.bar } });
      }
    }
    return due;
  }

  getLiveBar(canonicalId: string, nowMs = Date.now(), maxAgeMs = 180_000): FeedBar | null {
    const active = this.activeBars.get(canonicalId);
    if (active) return { ...active.bar };
    const snap = this.latest.get(canonicalId);
    if (snap && nowMs - snap.receiptTs <= maxAgeMs) return { ...snap.bar };
    return null;
  }

  getLatestSnapshot(canonicalId: string, nowMs = Date.now(), staleAfterMs = 90_000): LivePriceSnapshot | null {
    const snap = this.latest.get(canonicalId);
    if (!snap) return null;
    const stale = nowMs - snap.receiptTs > staleAfterMs;
    return stale === snap.stale ? snap : { ...snap, stale, availability: stale ? "stale" : "live" };
  }
}
