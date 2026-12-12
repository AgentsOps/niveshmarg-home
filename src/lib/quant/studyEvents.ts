/**
 * What the detector studies built on events share (ICT in ict.ts, price action and gaps in
 * priceAction.ts): the event and trade shapes, the backtested win rates, and the payload a drawer
 * draws and Live signals lists.
 *
 * An event is known at the close of bar `index` and never changes after; `end_index` (where a
 * zone was filled or a line taken) is status read from later bars. A trade signals on a bar's
 * close and is simulated from the next bar's open by smc.ts's simulateSignals.
 */
import { timeframeSeconds, type Bar } from "./core";
import { roundPx, simulateSignals } from "./smc";
import { rateEntry, type WinRate } from "./winRates";

export type Side = "bull" | "bear";

export interface StudyEvent<K extends string = string> {
  key: K;
  side: Side;
  /** The bar at whose close it is known. */
  index: number;
  /** Where it is drawn from (a bar index at or before `index`). */
  from: number;
  /** A zone (top above bottom) or a level (top equals bottom). */
  shape: "zone" | "level";
  top: number;
  bottom: number;
  label: string;
  note: string;
  /** Fixed width in bars (a candle's box); else drawn to `end_index`, or the chart's edge. */
  bars?: number;
  /** 0–100 for the heuristic models. */
  quality?: number;
  /** Status: the bar it was filled, taken or traded through (read from later bars). */
  end_index: number | null;
}

export interface StudyTrade<K extends string = string> {
  key: K;
  side: Side;
  /** The bar whose close signals it (at or after its event's `index`). */
  signal_index: number;
  entry: number;
  stop: number;
  target: number;
  reason: string;
}

export interface StudyConfig<K extends string> {
  keys: readonly K[];
  /** The keys that give a trade */
  trades: ReadonlySet<K>;
  labels: Record<K, string>;
  /** Win rates are keyed `<prefix>:<key>` */
  prefix: string;
  /** Fields a signal of `tr` carries beyond the common ones (setup, source, the study's key) */
  signal: (tr: StudyTrade<K>) => Record<string, any>;
}

/** Older zones and lines still in play shown per key and side (nearest the price). */
const LIVE_PER_SIDE = 3;
/** Recent detections shown per key. */
const RECENT_PER_KEY = 8;
const MAX_HOLD = 100;
const STATUS: Record<string, string> = { TP1: "TARGET_HIT", STOP: "STOPPED", TIMEOUT: "EXPIRED" };
/** Trades listed in Live signals: the latest few, from the last 50 bars. */
const SIGNAL_BARS = 50;
const MAX_SIGNALS = 6;

const simulate = <K extends string>(bars: Bar[], trades: StudyTrade<K>[]) =>
  simulateSignals(bars, trades.map((tr) => ({ signal_index: tr.signal_index, direction: tr.side === "bull" ? "LONG" : "SHORT", entry: tr.entry, stop: tr.stop, tp1: tr.target })), MAX_HOLD, 0, false);

function tradeSignal<K extends string>(
  tr: StudyTrade<K>, time: number, timeframe: string, canonicalId: string, cfg: StudyConfig<K>,
  barsAgo: number, status: string, winRate: WinRate | null,
): Record<string, unknown> {
  const long = tr.side === "bull";
  const risk = Math.abs(tr.entry - tr.stop);
  const rr = risk > 0 ? Math.abs(tr.target - tr.entry) / risk : 0;
  return {
    id: `${cfg.prefix.toLowerCase()}_${tr.key}_${time}_${long ? "LONG" : "SHORT"}`, symbol: canonicalId, action: long ? "BUY" : "SELL", direction: long ? "LONG" : "SHORT",
    setup_label: cfg.labels[tr.key], ...cfg.signal(tr),
    entry_price: roundPx(tr.entry), signal_price: roundPx(tr.entry), price: roundPx(tr.entry), stop_loss: roundPx(tr.stop), tp1: roundPx(tr.target), tp2: null,
    risk_reward: `1:${rr.toFixed(1)}`, reward_risk: Math.round(rr * 100) / 100, primary_reason: tr.reason, reasoning: [tr.reason],
    time: String(time), signal_time: time, bars_ago: barsAgo, status, timeframe, win_rate: winRate,
  };
}

/** Trades triggered at the last close, with no chart display limit. */
export function latestStudySignals<K extends string>(
  bars: Bar[], trades: StudyTrade<K>[], timeframe: string, canonicalId: string, cfg: StudyConfig<K>,
): Record<string, unknown>[] {
  const index = bars.length - 1;
  if (index < 0) return [];
  return trades.filter((tr) => tr.signal_index === index)
    .map((tr) => tradeSignal(tr, bars[index].time, timeframe, canonicalId, cfg, 0, "ACTIVE", null));
}

/** Each trading key's win rate (target before stop) from replaying all its trades on `bars`. */
export function studyWinRates<K extends string>(bars: Bar[], trades: StudyTrade<K>[], basis: string, cfg: StudyConfig<K>): Record<string, WinRate> {
  const tally = new Map<K, [number, number]>();
  simulate(bars, trades).forEach((s, i) => {
    const key = trades[i].key;
    const t = tally.get(key) || [0, 0];
    if (s.outcome === "TP1") t[0] += 1;
    else if (s.outcome === "STOP") t[1] += 1;
    tally.set(key, t);
  });
  const out: Record<string, WinRate> = {};
  for (const key of cfg.keys) {
    if (!cfg.trades.has(key)) continue;
    const [w, l] = tally.get(key) || [0, 0];
    out[`${cfg.prefix}:${key}`] = { ...rateEntry(`${cfg.prefix}:${key}`, w, l, basis), label: `${cfg.labels[key]}, ${basis}` };
  }
  return out;
}

/**
 * A study's drawer payload and signals from closed bars only:
 * - events: what to draw (recent detections, plus older zones and lines still in play);
 * - counts: detections of each key in the last `displayBars` bars;
 * - signals: the latest trades, with their outcome so far;
 * - win_rates: by `<prefix>:<key>`, backtested on `closed`.
 */
export function buildStudyPayload<K extends string>(
  closed: Bar[], timeframe: string, canonicalId: string, out: { events: StudyEvent<K>[]; trades: StudyTrade<K>[] }, displayBars: number, cfg: StudyConfig<K>,
): Record<string, any> {
  const { events, trades } = out;
  const basis = `backtest of the last ${closed.length} ${timeframe} bars`;
  const n = closed.length;
  const last = n - 1;
  const windowStart = Math.max(0, n - displayBars);
  const price = n ? closed[last].close : 0;
  const t = (i: number) => closed[Math.min(Math.max(i, 0), last)].time;
  const step = timeframeSeconds(timeframe) || (n > 1 ? closed[last].time - closed[last - 1].time : 60);

  const shown: StudyEvent<K>[] = [];
  const counts: Record<string, number> = {};
  for (const key of cfg.keys) {
    const mine = events.filter((e) => e.key === key);
    counts[key] = mine.filter((e) => e.index >= windowStart).length;
    const recent = mine.filter((e) => e.index >= windowStart).slice(-RECENT_PER_KEY);
    const older = mine.filter((e) => e.index < windowStart && e.end_index === null && e.bars === undefined);
    const live: StudyEvent<K>[] = [];
    for (const side of ["bull", "bear"] as Side[]) {
      live.push(...older.filter((e) => e.side === side).sort((a, b) => Math.abs((a.top + a.bottom) / 2 - price) - Math.abs((b.top + b.bottom) / 2 - price)).slice(0, LIVE_PER_SIDE));
    }
    shown.push(...live, ...recent);
  }
  const draw = n ? shown.map((e) => ({
    key: e.key, side: e.side, shape: e.shape, top: roundPx(e.top), bottom: roundPx(e.bottom), label: e.label, note: e.note,
    from_time: t(e.from), to_time: e.bars !== undefined ? t(e.from) + Math.max(1, e.bars) * step : e.end_index !== null ? t(e.end_index) : null,
    time: t(e.index), live: e.end_index === null, quality: e.quality ?? null,
  })) : [];

  const winRates = studyWinRates(closed, trades, basis, cfg);
  const sims = simulate(closed, trades);
  const signals: Record<string, any>[] = [];
  for (let k = trades.length - 1; k >= 0 && signals.length < MAX_SIGNALS; k--) {
    const tr = trades[k];
    if (tr.signal_index < last - SIGNAL_BARS) break;
    const sim = sims[k];
    const barsAgo = last - tr.signal_index;
    const status = STATUS[String(sim?.outcome)] || (barsAgo <= 15 ? "ACTIVE" : "DETECTED");
    signals.push(tradeSignal(tr, t(tr.signal_index), timeframe, canonicalId, cfg, barsAgo, status, winRates[`${cfg.prefix}:${tr.key}`] ?? null));
  }
  return { events: draw, counts, signals, win_rates: winRates, basis, bars: n };
}
