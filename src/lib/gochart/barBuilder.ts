/**
 * Builds 1-minute bars from a stream of prices, the shape the chart's live feed sends: each
 * price as a tick carrying the forming bar, and a closed bar when the minute rolls over.
 * Pure: the metals hub (server) and the tests drive it.
 */

/** A bar as the live feed sends it (timestamp: the bar's open, ISO 8601). */
export interface FeedBar {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface FeedTick {
  price: number;
  volume: number;
  timestamp: string;
  bar: FeedBar;
  /** Ask minus bid, for a quoted market (OANDA metals). */
  spread?: number;
}

export interface BarEvents {
  closed: FeedBar | null;
  tick: FeedTick;
}

const MINUTE_MS = 60_000;

export class MinuteBarBuilder {
  private start = 0;
  private bar: FeedBar | null = null;
  lastTick: FeedTick | null = null;

  /**
   * One price at `timeMs` adding `volume` (OANDA: 1 per price change, its tick volume). Returns
   * the tick, and the bar it closed when this price opened a new minute. Prices older than the
   * forming bar are dropped (null).
   */
  push(price: number, timeMs: number, volume = 1): BarEvents | null {
    if (!Number.isFinite(price) || !Number.isFinite(timeMs)) return null;
    const start = Math.floor(timeMs / MINUTE_MS) * MINUTE_MS;
    let closed: FeedBar | null = null;
    // Older than the forming bar, or late for a minute closeIfDue already closed
    if (start < this.start || (!this.bar && this.start > 0 && start === this.start)) return null;
    if (!this.bar || start > this.start) {
      closed = this.bar;
      this.start = start;
      this.bar = { timestamp: new Date(start).toISOString(), open: price, high: price, low: price, close: price, volume };
    } else {
      this.bar.high = Math.max(this.bar.high, price);
      this.bar.low = Math.min(this.bar.low, price);
      this.bar.close = price;
      this.bar.volume += volume;
    }
    const tick: FeedTick = { price, volume, timestamp: new Date(timeMs).toISOString(), bar: { ...this.bar } };
    this.lastTick = tick;
    return { closed, tick };
  }

  /** The forming bar closes on its own once its minute has passed with no price (call on a timer). */
  closeIfDue(nowMs: number): FeedBar | null {
    if (!this.bar || nowMs < this.start + MINUTE_MS) return null;
    const closed = this.bar;
    this.bar = null;
    return closed;
  }
}
