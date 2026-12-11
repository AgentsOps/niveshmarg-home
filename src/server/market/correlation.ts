/**
 * The Correlation drawer (docs/plans/gochart-trader-tools.md §6): the chart's instrument against
 * each of the other four, from closed bars (src/lib/quant/correlation.ts):
 * - 30-day and 90-day correlation of daily returns, and the 30-day correlation over the last 90
 *   days (the drawer's small line);
 * - the correlation of the last 500 returns at the chart's interval.
 * Kept 5 minutes per instrument and interval. An instrument whose candles can't be had (gold and
 * silver without an OANDA token) gets its reason instead.
 */
import { INSTRUMENTS, type Instrument } from "@/lib/gochart/instruments";
import { timeframeSeconds, type Bar } from "@/lib/quant/core";
import { matchedReturns, pearson, rollingCorrelation } from "@/lib/quant/correlation";
import { getHistory } from "./history";
import { lastBarClosed } from "./studies";

const TTL_MS = 5 * 60_000;
const DAILY_BARS = 130;
const RECENT_BARS = 500;

export interface CorrelationPayload {
  canonical_id: string;
  timeframe: string;
  rows: CorrelationRow[];
  computed_at: number;
}

type Store = Map<string, { at: number; value: Promise<CorrelationPayload> }>;
const g = globalThis as unknown as { __gochartCorrelation?: Store };
const cache: Store = g.__gochartCorrelation || (g.__gochartCorrelation = new Map());

const round = (v: number | null) => (v === null ? null : Math.round(v * 1000) / 1000);

async function closedBars(inst: Instrument, tf: string, limit: number, nowSec: number): Promise<Bar[]> {
  const bars = await getHistory(inst, tf, limit + 1, null);
  return lastBarClosed(bars, tf, nowSec) ? bars : bars.slice(0, -1);
}

export interface CorrelationRow {
  canonical_id: string;
  short: string;
  name: string;
  d30: number | null;
  d90: number | null;
  recent: number | null;
  recent_n: number;
  rolling: { time: number; value: number }[];
  error: string | null;
}

export function correlationPayload(inst: Instrument, tf: string, now = Date.now()): Promise<CorrelationPayload> {
  const key = `${inst.id}|${tf}`;
  const hit = cache.get(key);
  if (hit && now - hit.at < TTL_MS) return hit.value;
  const value = build(inst, tf, now);
  cache.set(key, { at: now, value });
  value.catch(() => cache.delete(key));
  return value;
}

async function build(inst: Instrument, tf: string, now: number): Promise<CorrelationPayload> {
  const nowSec = Math.floor(now / 1000);
  const step = timeframeSeconds(tf);
  const load = (i: Instrument) => Promise.all([closedBars(i, "1d", DAILY_BARS, nowSec), tf === "1d" ? null : closedBars(i, tf, RECENT_BARS, nowSec)]);
  const [base, ...others] = await Promise.allSettled([load(inst), ...INSTRUMENTS.filter((i) => i.id !== inst.id).map(load)]);
  if (base.status === "rejected") throw base.reason;
  const [baseDaily, baseRecent] = base.value;
  const rows: CorrelationRow[] = INSTRUMENTS.filter((i) => i.id !== inst.id).map((other, k) => {
    const row: CorrelationRow = { canonical_id: other.id, short: other.short, name: other.name, d30: null, d90: null, recent: null, recent_n: 0, rolling: [], error: null };
    const got = others[k];
    if (got.status === "rejected") {
      row.error = got.reason instanceof Error ? got.reason.message : String(got.reason);
      return row;
    }
    const [daily, recent] = got.value;
    const d = matchedReturns(baseDaily, daily, 86400);
    row.d30 = round(pearson(d.x, d.y, 30));
    row.d90 = round(pearson(d.x, d.y, 90));
    row.rolling = rollingCorrelation(d.times, d.x, d.y, 30).slice(-90).map((p) => ({ time: p.time, value: round(p.value)! }));
    const r = tf === "1d" ? d : matchedReturns(baseRecent!, recent!, step);
    row.recent_n = Math.min(r.x.length, RECENT_BARS);
    row.recent = round(pearson(r.x, r.y, RECENT_BARS));
    return row;
  });
  return { canonical_id: inst.id, timeframe: tf, rows, computed_at: nowSec };
}
