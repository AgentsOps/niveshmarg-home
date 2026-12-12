import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { findInstrument } from "@/lib/gochart/instruments";
import { timeframeSeconds, type Bar } from "@/lib/quant/core";
import { bracketExit, TRACK_RECORD_MAX_HOLD } from "@/lib/quant/smc";
import { trendRead, type Trend } from "@/lib/quant/trend";
import {
  CLOSED_SIGNAL_LOOKBACK, CLOSED_SIGNAL_SOURCES, closedCandlePlans, detectClosedCandleSignals, type ClosedSignalPlan,
} from "@/server/signals/durable";

const PERIODS = [
  { name: "reference", start: "2026-11-14T00:00:00Z", end: "2026-11-28T00:00:00Z" },
  { name: "held-out", start: "2026-11-28T00:00:00Z", end: "2026-12-12T00:00:00Z" },
] as const;
const TIMEFRAMES = [["15m", "1h"], ["1h", "4h"]] as const;
const TREND_BARS = 400;

/** A higher-timeframe candle becomes available at its close, including a shared close boundary. */
export function lastConfirmedIndex(bars: Bar[], step: number, confirmedAt: number): number {
  let low = 0;
  let high = bars.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (bars[mid].time + step <= confirmedAt) low = mid + 1;
    else high = mid;
  }
  return low - 1;
}

type Outcome = { kind: "unfilled" } | {
  kind: "STOP" | "TP1" | "TIMEOUT";
  netR: number;
  exitAt: number;
};

/** Independent fixed-risk trades, modeled from next open using the recorder's stop-first rule. */
export function replayPlan(
  plan: Pick<ClosedSignalPlan, "entry_price" | "stop_loss" | "tp1" | "direction">,
  bars: Bar[], trigger: number, step: number, feePct: number,
): Outcome {
  const fill = bars[trigger + 1].open;
  const { stop_loss: stop, tp1: target } = plan;
  const long = plan.direction === "LONG";
  const sign = long ? 1 : -1;
  if (sign * (fill - stop) <= 0 || sign * (target - fill) <= 0) return { kind: "unfilled" };

  const risk = Math.abs(plan.entry_price - stop);
  const net = (exit: number) => (sign * (exit - fill) - feePct / 100 * (fill + exit)) / risk;
  const expiry = trigger + TRACK_RECORD_MAX_HOLD;
  for (let i = trigger + 1; i <= expiry; i++) {
    const hit = bracketExit(bars[i], long, stop, target);
    if (hit) return { kind: hit[1], netR: net(hit[0]), exitAt: bars[i].time + step };
  }
  return { kind: "TIMEOUT", netR: net(bars[expiry].close), exitAt: bars[expiry].time + step };
}

interface SignalResult {
  period: typeof PERIODS[number]["name"];
  pair: string;
  timeframe: string;
  aligned: boolean;
  trend: Trend | null;
  outcome: Outcome;
}

const rounded = (value: number) => Math.round(value * 1000) / 1000;

export function replaySummary(signals: Pick<SignalResult, "outcome">[]) {
  let hits = 0;
  let stops = 0;
  let expiries = 0;
  let fills = 0;
  const byExit = new Map<number, number>();
  for (const { outcome } of signals) {
    if (outcome.kind === "unfilled") continue;
    fills++;
    if (outcome.kind === "TP1") hits++;
    else if (outcome.kind === "STOP") stops++;
    else expiries++;
    byExit.set(outcome.exitAt, (byExit.get(outcome.exitAt) ?? 0) + outcome.netR);
  }
  let total = 0;
  let peak = 0;
  let maxDrawdown = 0;
  for (const [, net] of [...byExit].sort(([a], [b]) => a - b)) {
    total += net;
    peak = Math.max(peak, total);
    maxDrawdown = Math.max(maxDrawdown, peak - total);
  }
  return {
    signals: signals.length, fills, unfilled: signals.length - fills, hits, stops, expiries,
    targetBeforeStopPct: hits + stops ? rounded(100 * hits / (hits + stops)) : null,
    totalNetR: rounded(total),
    netRPerFill: fills ? rounded(total / fills) : null,
    maxDrawdownR: rounded(maxDrawdown),
  };
}

function readCandles(directory: string, name: string, step: number) {
  const bytes = readFileSync(join(directory, name));
  const bars: Bar[] = JSON.parse(bytes.toString());
  if (!Array.isArray(bars) || !bars.length || bars.some((bar, i) =>
    ![bar.time, bar.open, bar.high, bar.low, bar.close, bar.volume].every(Number.isFinite) ||
    bar.time % step !== 0 || (i > 0 && bar.time - bars[i - 1].time !== step) ||
    bar.low <= 0 || bar.low > Math.min(bar.open, bar.close) || bar.high < Math.max(bar.open, bar.close) || bar.volume < 0
  )) throw new Error(`Invalid or discontinuous candle snapshot ${name}`);
  return { bars, sha256: createHash("sha256").update(bytes).digest("hex") };
}

function compare(results: SignalResult[]) {
  const aligned = results.filter((signal) => signal.aligned);
  return {
    baseline: replaySummary(results),
    aligned: replaySummary(aligned),
    retainedPct: results.length ? rounded(100 * aligned.length / results.length) : null,
    mixedOrUnavailable: results.filter((signal) => signal.trend === "mixed" || signal.trend === null).length,
  };
}

/** Frozen two-window experiment for BTC and ETH, independent of the recorder database. */
export function runTrendExperiment(directory: string) {
  const results: SignalResult[] = [];
  const snapshots: Record<string, { sha256: string; count: number }> = {};
  const windows: { pair: string; timeframe: string; trendTimeframe: string; period: string; eligibleCandles: number }[] = [];
  const start = Date.parse(PERIODS[0].start) / 1000;
  const end = Date.parse(PERIODS[1].end) / 1000;
  const requiredWarmup = Math.max(...Object.values(CLOSED_SIGNAL_LOOKBACK));
  for (const pair of ["BTCUSDT", "ETHUSDT"]) {
    const inst = findInstrument(pair)!;
    const data = new Map<string, Bar[]>();
    for (const timeframe of ["15m", "1h", "4h"]) {
      const name = `${pair}_${timeframe}.json`;
      const step = timeframeSeconds(timeframe);
      const { bars, sha256 } = readCandles(directory, name, step);
      const warmup = timeframe === "4h" ? TREND_BARS : requiredWarmup;
      if (bars[0].time > start - warmup * step || bars.at(-1)!.time + step < end) throw new Error(`Insufficient candle coverage in ${name}`);
      data.set(timeframe, bars);
      snapshots[name] = { sha256, count: bars.length };
    }
    for (const [timeframe, trendTimeframe] of TIMEFRAMES) {
      const bars = data.get(timeframe)!;
      const higher = data.get(trendTimeframe)!;
      const step = timeframeSeconds(timeframe);
      const trendStep = timeframeSeconds(trendTimeframe);
      const trends = new Map<number, Trend | null>();
      for (const period of PERIODS) {
        const from = Date.parse(period.start) / 1000;
        const cutoff = Date.parse(period.end) / 1000;
        let eligibleCandles = 0;
        for (let i = 0; i < bars.length; i++) {
          const bar = bars[i];
          if (bar.time < from || bar.time + step * (TRACK_RECORD_MAX_HOLD + 1) > cutoff) continue;
          eligibleCandles++;
          const index = lastConfirmedIndex(higher, trendStep, bar.time + step);
          if (!trends.has(index)) {
            trends.set(index, trendRead(higher.slice(index + 1 - TREND_BARS, index + 1), trendTimeframe).trend);
          }
          const trend = trends.get(index) ?? null;
          for (const source of CLOSED_SIGNAL_SOURCES) {
            const window = bars.slice(i + 1 - CLOSED_SIGNAL_LOOKBACK[source], i + 1);
            const raw = detectClosedCandleSignals(source, window, inst, timeframe);
            for (const plan of closedCandlePlans(raw, inst.id, timeframe, source, bar.time)) {
              results.push({
                period: period.name, pair, timeframe, trend,
                aligned: trend === (plan.direction === "LONG" ? "up" : "down"),
                outcome: replayPlan(plan, bars, i, step, inst.feePct),
              });
            }
          }
        }
        windows.push({ pair, timeframe, trendTimeframe, period: period.name, eligibleCandles });
        process.stderr.write(`Replayed ${pair} ${timeframe} ${period.name} (${eligibleCandles} eligible candles)\n`);
      }
    }
  }
  return {
    periods: PERIODS, snapshots, windows,
    aggregate: PERIODS.map(({ name }) => ({ period: name, ...compare(results.filter((r) => r.period === name)) })),
    cohorts: windows.map(({ pair, timeframe, period }) => ({
      pair, timeframe, period, ...compare(results.filter((r) => r.pair === pair && r.timeframe === timeframe && r.period === period)),
    })),
  };
}
