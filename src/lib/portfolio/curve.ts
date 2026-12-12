/**
 * The portfolio's value over a range (1D … ALL) for the dashboard's performance chart: what was
 * held at each moment times that moment's close, the money still invested (cost basis) beside
 * it, and the user's buys and sells as bars. Pure: candles and trades come in, points go out.
 */
import { orderTrades, type Trade } from "./positions";

export const RANGE_KEYS = ["1D", "1W", "1M", "3M", "1Y", "ALL"] as const;
export type RangeKey = (typeof RANGE_KEYS)[number];

export function isRangeKey(v: unknown): v is RangeKey {
  return typeof v === "string" && (RANGE_KEYS as readonly string[]).includes(v);
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Binance kline intervals the curve uses, with their length. */
export const INTERVAL_MS: Record<string, number> = {
  "5m": 5 * MIN,
  "15m": 15 * MIN,
  "1h": HOUR,
  "4h": 4 * HOUR,
  "12h": 12 * HOUR,
  "1d": DAY,
};

const FIXED: Record<Exclude<RangeKey, "ALL">, { span: number; interval: string }> = {
  "1D": { span: DAY, interval: "5m" },
  "1W": { span: 7 * DAY, interval: "1h" },
  "1M": { span: 30 * DAY, interval: "4h" },
  "3M": { span: 90 * DAY, interval: "12h" },
  "1Y": { span: 365 * DAY, interval: "1d" },
};

/** ALL keeps the chart under this many points: daily candles, a point every few days if need be. */
export const MAX_POINTS = 400;

export interface CurveWindow {
  /** First point's time (ms), on a step boundary. */
  start: number;
  /** Binance interval of the candles to fetch. */
  interval: string;
  /** Time between points (ms): the interval, or a whole number of them. */
  step: number;
  /** Candles to fetch (newest last) to cover the window, with one to spare. */
  candles: number;
}

/**
 * The window for a range. It starts no earlier than the first trade (rounded down to a step),
 * so a portfolio a day old doesn't show a year of nothing.
 */
export function curveWindow(range: RangeKey, firstTradeAt: number | null, now: number): CurveWindow {
  let interval: string;
  let from: number;
  if (range === "ALL") {
    from = firstTradeAt ?? now - DAY;
    const span = Math.max(now - from, MIN);
    interval = Object.keys(INTERVAL_MS).find((k) => span / INTERVAL_MS[k] <= MAX_POINTS) ?? "1d";
  } else {
    ({ interval } = FIXED[range]);
    from = Math.max(now - FIXED[range].span, firstTradeAt ?? -Infinity);
  }
  const ms = INTERVAL_MS[interval];
  const step = ms * Math.max(1, Math.ceil((now - from) / ms / MAX_POINTS));
  // a full range starts exactly one span ago (so 1D matches the 24-hour change); a younger
  // portfolio starts at the step before its first trade
  const start = range !== "ALL" && from === now - FIXED[range].span ? from : Math.floor(from / step) * step;
  return { start, interval, step, candles: Math.ceil((now - start) / ms) + 2 };
}

/** A candle as fetched: open time in epoch seconds, and its close. */
export interface CloseCandle {
  time: number;
  close: number;
}

export interface CurvePoint {
  t: number;
  v: number;
}

export interface CurveBar {
  t: number;
  v: number;
  tone: "up" | "down";
}

export interface Curve {
  /** Value of the holdings at each point, the last one now. */
  points: CurvePoint[];
  /** Cost basis of the holdings at each point (what is still invested). */
  invested: CurvePoint[];
  /** Net money put in (green) or taken out (red) at each point, from the user's trades. */
  bars: CurveBar[];
  /** Gain over the range, after money put in or taken out: end − start − buys + sells. */
  gain: number;
  /** The gain against the value at the start plus what was bought in the range; null with nothing in. */
  gainPct: number | null;
  /** Lowest and highest value while something was held; null if nothing was. */
  low: number | null;
  high: number | null;
}

/** A curve as the dashboard gets it. */
export interface Performance extends Curve {
  range: RangeKey;
  /** False when a held coin's candles couldn't be loaded (its value then holds at the last price known). */
  complete: boolean;
}

/** The close of the last candle that opened before `t` (ms), or null before the first. */
function priceAt(candles: CloseCandle[], t: number, from: { i: number }): number | null {
  // candles are oldest first and t only grows, so the search carries on from where it stopped
  while (from.i + 1 < candles.length && candles[from.i + 1].time * 1000 < t) from.i += 1;
  const c = candles[from.i];
  return c && c.time * 1000 < t ? c.close : null;
}

/** Prices to use instead of candles at the curve's ends. */
export interface EndPrices {
  /** Now: today's live prices, for the last point. */
  live?: Record<string, number>;
  /** At the window's start: e.g. the price 24 hours ago from the 24h ticker, for 1D. */
  start?: Record<string, number>;
}

/**
 * The curve over `window` up to `now`. `closes` holds each traded pair's candles (oldest first);
 * `ends` prices that win over the candles at the first and last points.
 */
export function buildCurve(trades: Trade[], closes: Record<string, CloseCandle[]>, window: CurveWindow, now: number, ends: EndPrices = {}): Curve {
  const ordered = orderTrades(trades);
  const held = new Map<string, { qty: number; cost: number }>();
  const cursors = new Map<string, { i: number }>();
  const lastPrice = new Map<string, number>();
  const points: CurvePoint[] = [];
  const invested: CurvePoint[] = [];
  const bars: CurveBar[] = [];
  let next = 0;
  let bought = 0;
  let sold = 0;

  const times: number[] = [];
  for (let t = window.start; t < now; t += window.step) times.push(t);
  times.push(now);

  for (const t of times) {
    let flow = 0;
    while (next < ordered.length && ordered[next].executedAt <= t) {
      const tr = ordered[next++];
      const q = Number(tr.quantity);
      const h = held.get(tr.symbol) ?? { qty: 0, cost: 0 };
      if (tr.side === "buy") {
        h.qty += q;
        h.cost += q * tr.price + tr.fee;
        if (tr.executedAt > window.start) {
          flow += q * tr.price + tr.fee;
          bought += q * tr.price + tr.fee;
        }
      } else {
        const take = Math.min(q, h.qty);
        const avg = h.qty > 0 ? h.cost / h.qty : 0;
        h.cost -= avg * take;
        h.qty -= take;
        if (h.qty <= 1e-15) h.qty = h.cost = 0;
        if (tr.executedAt > window.start) {
          flow -= take * tr.price - tr.fee;
          sold += take * tr.price - tr.fee;
        }
      }
      held.set(tr.symbol, h);
    }
    let value = 0;
    let cost = 0;
    for (const [pair, h] of held) {
      if (h.qty <= 0) continue;
      let cursor = cursors.get(pair);
      if (!cursor) cursors.set(pair, (cursor = { i: 0 }));
      const fromCandles = priceAt(closes[pair] ?? [], t, cursor);
      const exact = t === now ? ends.live?.[pair] : t === window.start ? ends.start?.[pair] : undefined;
      const price = exact ?? fromCandles ?? lastPrice.get(pair) ?? h.cost / h.qty;
      lastPrice.set(pair, price);
      value += h.qty * price;
      cost += h.cost;
    }
    points.push({ t, v: value });
    invested.push({ t, v: cost });
    if (flow) bars.push({ t, v: Math.abs(flow), tone: flow > 0 ? "up" : "down" });
  }

  const startValue = points[0]?.v ?? 0;
  const endValue = points[points.length - 1]?.v ?? 0;
  const gain = endValue - startValue - bought + sold;
  const base = startValue + bought;
  const active = points.filter((p, i) => p.v > 0 || invested[i].v > 0);
  return {
    points,
    invested,
    bars,
    gain,
    gainPct: base > 0 ? (gain / base) * 100 : null,
    low: active.length ? Math.min(...active.map((p) => p.v)) : null,
    high: active.length ? Math.max(...active.map((p) => p.v)) : null,
  };
}

/** The pairs held at some time in the window (held at its start, or traded in it). */
export function pairsInWindow(trades: Trade[], start: number): string[] {
  const qty = new Map<string, number>();
  const touched = new Set<string>();
  for (const t of orderTrades(trades)) {
    if (t.executedAt > start) {
      touched.add(t.symbol);
      continue;
    }
    const q = Number(t.quantity);
    qty.set(t.symbol, Math.max(0, (qty.get(t.symbol) ?? 0) + (t.side === "buy" ? q : -q)));
  }
  for (const [pair, q] of qty) if (q > 1e-15) touched.add(pair);
  return [...touched].sort();
}
