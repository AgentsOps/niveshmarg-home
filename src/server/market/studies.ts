/**
 * The chart's studies, computed from the instrument's history with the engines ported from
 * niveshmarg-edge (src/lib/quant): the SMC overlay and setup, chart patterns and their signals,
 * prior-period key levels, and each setup type's backtested win rate. Mirrors edge's
 * current_smc_payload / current_chart_patterns_payload / prior_levels_payload.
 *
 * Study results are shared by instrument, timeframe and confirmed history revision.
 */
import { createHash } from "node:crypto";
import type { Instrument } from "@/lib/gochart/instruments";
import { timeframeSeconds, type Bar } from "@/lib/quant/core";
import type { Candle } from "./candles";
import { buildPatternOverlayPayload, PATTERN_KEYS, type IntrabarLookup, type PatternOptions } from "@/lib/quant/chartPatterns";
import { buildMorePatternsPayload, MORE_PATTERN_KEYS, mergePatternPayloads } from "@/lib/quant/morePatterns";
import { buildPriceActionPayload } from "@/lib/quant/priceAction";
import { buildCyclesPayload, CYCLES_DISPLAY_BARS } from "@/lib/quant/cycles";
import { CRYPTO_SESSIONS, levelRows, priorPeriodLevels } from "@/lib/quant/levels";
import { buildIctPayload } from "@/lib/quant/ict";
import { buildSmcOverlayPayload, DEFAULT_SETUP_PARAMS, type SetupParams } from "@/lib/quant/smc";
import { annotateWinRates, backtestWinRates, type WinRate } from "@/lib/quant/winRates";
import { getHistory } from "./history";

export const SMC_SIGNAL_BARS = 150; // bars the SMC overlay draws
export const SMC_ANALYSIS_BARS = 1500; // bars SMC detection reads (higher-timeframe structure, track record)
export const PATTERN_CHART_BARS = 500; // bars the chart-pattern overlay scans
export const WIN_RATE_BARS = 1500; // bars the win rates are backtested on
const INTRABAR_TIMEFRAMES = new Set(["5m", "15m", "30m", "1h"]);
const MAX_INTRABAR_FETCHES = 12;
const PRIOR_LEVEL_DAILY_BARS = 80;
const PRIOR_LEVEL_INTRADAY_BARS = 1000;
const PRIOR_LEVEL_INTRADAY_TIMEFRAMES = ["15m", "5m", "1h"];
const MAX_COST_R = 0.2;
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 200;

/** Assumed cost per side, % of price (the instrument's `feePct`). */
export function costPctFor(inst: Instrument): number {
  return inst.feePct;
}

/** Metals trade weekdays (UTC days, Monday to Friday); crypto every day. */
export function isSessionDay(inst: Instrument): (day: number) => boolean {
  return inst.weekdaysOnly ? (day) => ![0, 6].includes(new Date(day * 86400000).getUTCDay()) : () => true;
}

type Store = Map<string, { at: number; value: Promise<any> }>;
const globalStore = globalThis as unknown as { __gochartStudies?: Store };
const cache: Store = globalStore.__gochartStudies || (globalStore.__gochartStudies = new Map());

function memo<T>(key: string, build: () => Promise<T>, now = Date.now()): Promise<T> {
  const hit = cache.get(key);
  if (hit && now - hit.at < CACHE_TTL_MS) return hit.value;
  const value = build();
  cache.set(key, { at: now, value });
  value.catch(() => {
    if (cache.get(key)?.value === value) cache.delete(key);
  });
  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  return value;
}

const digest = (bars: Bar[]) => createHash("sha256")
  .update(JSON.stringify(bars.map(({ time, open, high, low, close, volume }) => [time, open, high, low, close, volume])))
  .digest("hex");

/** Drop an instrument's cached studies (Fix candles). */
export function forgetStudies(inst: Instrument): void {
  for (const key of Array.from(cache.keys())) if (key.split("|")[1] === inst.id) cache.delete(key);
}

export function smcParams(inst: Instrument): SetupParams {
  return { ...DEFAULT_SETUP_PARAMS, cost_pct: costPctFor(inst), max_cost_r: MAX_COST_R };
}

export function patternOptions(inst: Instrument): PatternOptions {
  return { canonicalId: inst.id, costPct: costPctFor(inst), maxCostR: MAX_COST_R };
}

/** A candle needs both an elapsed period and a snapshot that is eligible to be final. */
export function lastBarClosed(bars: Candle[], tf: string, nowSec: number): boolean {
  const last = bars.at(-1);
  return !last || (last.complete !== false && last.time + timeframeSeconds(tf) <= nowSec);
}

async function confirmedHistory(inst: Instrument, tf: string, limit: number, nowSec: number): Promise<Candle[]> {
  // Ask for one extra candle so the forming tail does not shift the analysis window.
  const all = await getHistory(inst, tf, limit + 1, null);
  const step = timeframeSeconds(tf);
  return all.filter((bar) => bar.complete !== false && bar.time + step <= nowSec).slice(-limit);
}

/** Each setup type's win rate, backtested on the last WIN_RATE_BARS closed bars. */
async function winRates(inst: Instrument, tf: string, nowSec: number): Promise<{ rates: Record<string, WinRate>; basis: string }> {
  const bars = await confirmedHistory(inst, tf, WIN_RATE_BARS, nowSec);
  const basis = `backtest of the last ${bars.length} ${tf} bars`;
  return memo(`win|${inst.id}|${tf}|${digest(bars)}`, async () => ({ rates: backtestWinRates(bars, tf, smcParams(inst), costPctFor(inst), MAX_COST_R), basis }));
}

/** The SMC overlay and current setup (edge's current_smc_payload), with win rates. */
export async function smcPayload(inst: Instrument, tf: string, now = Date.now()): Promise<Record<string, any>> {
  const nowSec = Math.floor(now / 1000);
  const bars = await confirmedHistory(inst, tf, SMC_ANALYSIS_BARS, nowSec);
  const confirmed_through = bars.at(-1)?.time ?? null;
  const empty = {
    canonical_id: inst.id, symbol: inst.id, timeframe: tf, confirmed_through, boxes: [], rays: [], lines: [], markers: [], hud_card: null, signal: null,
    signals: [], latest_signal: null, order_blocks: [], fair_value_gaps: [], structure_breaks: [], setups: [], track_record: null, dealing_range: null,
    message: `Not enough ${tf} candles for ${inst.id} to detect SMC levels.`,
  };
  if (bars.length < 5) return empty;
  const payload = await memo(`smc|${inst.id}|${tf}|${digest(bars)}`, async () => {
    const p = buildSmcOverlayPayload(bars, inst.id, { timeframe: tf, displayBars: SMC_SIGNAL_BARS, params: smcParams(inst) });
    p.timeframe = tf;
    p.confirmed_through = confirmed_through;
    if (p.signal) p.signal.timeframe = tf;
    else if (!p.message) p.message = `No SMC setup on the latest closed ${tf} bar.`;
    // ICT concepts (Phase C1): drawn by the SMC drawer, their trades listed with the SMC signals
    p.ict = buildIctPayload(bars, tf, inst.id, { displayBars: SMC_SIGNAL_BARS });
    p.signals = [...(p.signals || []), ...p.ict.signals];
    delete p.ict.signals;
    return p;
  });
  const { rates, basis } = await winRates(inst, tf, nowSec);
  return annotateWinRates(structuredClone(payload), { ...rates, ...(payload.ict?.win_rates || {}) }, basis);
}

/**
 * Price action setups and gaps (Phase C3): the drawer's events and counts over the last
 * SMC_SIGNAL_BARS bars, the latest trades as signals, win rates backtested on WIN_RATE_BARS.
 */
export async function priceActionPayload(inst: Instrument, tf: string, now = Date.now()): Promise<Record<string, any>> {
  const nowSec = Math.floor(now / 1000);
  const all = await confirmedHistory(inst, tf, WIN_RATE_BARS, nowSec);
  const base = { canonical_id: inst.id, timeframe: tf, confirmed_through: all.at(-1)?.time ?? null };
  if (all.length < 30) return { ...base, events: [], counts: {}, signals: [], win_rates: {}, bars: all.length, message: `Not enough ${tf} candles for ${inst.id} to detect price action.` };
  return memo(`pa|${inst.id}|${tf}|${digest(all)}`, async () => ({
    ...base, ...buildPriceActionPayload(all, tf, inst.id, { displayBars: SMC_SIGNAL_BARS }),
  }));
}

/**
 * Market cycles (Wyckoff, Phase C4; Elliott, C5): structures, events and wave counts from closed
 * bars over the last CYCLES_DISPLAY_BARS bars. Context only, so no signals or win rates.
 */
export async function cyclesPayload(inst: Instrument, tf: string, now = Date.now()): Promise<Record<string, any>> {
  const nowSec = Math.floor(now / 1000);
  const all = await confirmedHistory(inst, tf, WIN_RATE_BARS, nowSec);
  const base = { canonical_id: inst.id, timeframe: tf };
  if (all.length < 60) return { ...base, events: [], counts: {}, signals: [], win_rates: {}, bars: all.length, message: `Not enough ${tf} candles for ${inst.id} to read market cycles.` };
  return memo(`cycles|${inst.id}|${tf}|${digest(all)}`, async () => ({
    ...base, ...buildCyclesPayload(all, tf, inst.id, { displayBars: CYCLES_DISPLAY_BARS }),
  }));
}

/** 1m bars for the bars that touched both a stop and a target, fetched only for those. */
async function intrabarFor(inst: Instrument, ranges: [number, number][]): Promise<IntrabarLookup> {
  const known = new Map<string, Bar[]>();
  await Promise.all(
    ranges.slice(0, MAX_INTRABAR_FETCHES).map(async ([t0, t1]) => {
      const count = Math.ceil((t1 - t0) / 60);
      try {
        const rows = await getHistory(inst, "1m", count, t1);
        known.set(`${t0}|${t1}`, rows.filter((b) => b.complete !== false && b.time >= t0 && b.time < t1));
      } catch {
        /* settled as a stop, as edge does without 1m bars */
      }
    }),
  );
  return (t0, t1) => known.get(`${t0}|${t1}`) ?? null;
}

/** Completed chart patterns and their signals (edge's current_chart_patterns_payload), with win rates. */
export async function patternsPayload(inst: Instrument, tf: string, kinds: string[] | null, now = Date.now()): Promise<Record<string, any>> {
  const nowSec = Math.floor(now / 1000);
  const bars = await confirmedHistory(inst, tf, PATTERN_CHART_BARS, nowSec);
  const base = { canonical_id: inst.id, timeframe: tf, bars: bars.length, confirmed_through: bars.at(-1)?.time ?? null };
  if (bars.length < 40) {
    return { ...base, patterns: [], detected: 0, kinds: kinds || [], signals: [], latest_signal: null, skipped: [],
      message: `Not enough ${tf} candles for ${inst.id} to detect chart patterns.` };
  }
  // chartPatterns.ts's families (edge's) and the ones Phase C2 added (morePatterns.ts), merged
  const classic = kinds ? kinds.filter((k) => PATTERN_KEYS.includes(k)) : null;
  const more = kinds ? kinds.filter((k) => MORE_PATTERN_KEYS.includes(k)) : null;
  const build = (opts: PatternOptions) => mergePatternPayloads(
    classic === null || classic.length ? buildPatternOverlayPayload(bars, classic, opts) : { patterns: [], detected: 0, kinds: [], signals: [], skipped: [] },
    more === null || more.length ? buildMorePatternsPayload(bars, more, opts) : {},
  );
  const payload = await memo(`pat|${inst.id}|${tf}|${(kinds || []).join(",")}|${digest(bars)}`, async () => {
    const opts = patternOptions(inst);
    if (!INTRABAR_TIMEFRAMES.has(tf)) return { ...base, ...build(opts) };
    // First pass notes which bars need their 1m bars; the second settles them with those
    const wanted = new Map<string, [number, number]>();
    const first = build({ ...opts, intrabar: (t0, t1) => (wanted.set(`${t0}|${t1}`, [t0, t1]), null) });
    if (!wanted.size) return { ...base, ...first };
    const intrabar = await intrabarFor(inst, Array.from(wanted.values()));
    return { ...base, ...build({ ...opts, intrabar }) };
  });
  const { rates, basis } = await winRates(inst, tf, nowSec);
  return annotateWinRates(structuredClone(payload), rates, basis);
}

/** Prior month, week, day and session highs and lows (edge's prior_levels_payload). */
export async function levelsPayload(inst: Instrument, now = Date.now()): Promise<Record<string, any>> {
  let failure: unknown = null;
  const read = (tf: string, limit: number) =>
    getHistory(inst, tf, limit, null).catch((err) => {
      failure = err;
      return null;
    });
  const daily = await read("1d", PRIOR_LEVEL_DAILY_BARS);
  let intraday: Bar[] | null = null;
  let intradayTf: string | null = null;
  for (const tf of PRIOR_LEVEL_INTRADAY_TIMEFRAMES) {
    const frame = await read(tf, PRIOR_LEVEL_INTRADAY_BARS);
    if (frame && frame.length) {
      intraday = frame;
      intradayTf = tf;
      break;
    }
  }
  if (!daily && !intraday) throw failure ?? new Error(`No candles for ${inst.id}.`);
  const result = priorPeriodLevels(daily, intraday, Math.floor(now / 1000), CRYPTO_SESSIONS, isSessionDay(inst));
  return { canonical_id: inst.id, timezone: "UTC", intraday_timeframe: intradayTf, levels: levelRows(result), periods: result.periods, missing: result.missing };
}
