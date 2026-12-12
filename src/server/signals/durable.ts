import type { Pool } from "pg";
import type { Instrument } from "@/lib/gochart/instruments";
import { buildPatternOverlayPayload } from "@/lib/quant/chartPatterns";
import { timeframeSeconds, type Bar } from "@/lib/quant/core";
import { latestIctSignals } from "@/lib/quant/ict";
import { buildMorePatternsPayload } from "@/lib/quant/morePatterns";
import { latestPriceActionSignals } from "@/lib/quant/priceAction";
import { bracketExit, buildSmcOverlayPayload, TRACK_RECORD_MAX_HOLD } from "@/lib/quant/smc";
import { fetchBinanceKlines } from "../market/binance";
import type { Candle } from "../market/candles";
import { PATTERN_CHART_BARS, SMC_ANALYSIS_BARS, WIN_RATE_BARS, patternOptions, smcParams } from "../market/studies";
import { insertSignal, rowsFromPayload, type SignalRow, type SignalSource } from "./store";

const VERSION = "closed-candle-v1";
const BATCH_BARS = 8;
export const CLOSED_SIGNAL_LOOKBACK: Readonly<Record<SignalSource, number>> = {
  SMC: SMC_ANALYSIS_BARS,
  ICT: SMC_ANALYSIS_BARS,
  PATTERN: PATTERN_CHART_BARS,
  PRICE_ACTION: WIN_RATE_BARS,
};
export const CLOSED_SIGNAL_SOURCES = Object.keys(CLOSED_SIGNAL_LOOKBACK) as SignalSource[];
const WARMUP = Math.max(...Object.values(CLOSED_SIGNAL_LOOKBACK));
const at = (sec: number) => new Date(sec * 1000);

interface RunningSignal {
  id: string;
  direction: "LONG" | "SHORT";
  signal_time: Date;
  stop_loss: number;
  tp1: number;
}

export function detectClosedCandleSignals(
  source: SignalSource, bars: Bar[], inst: Instrument, tf: string,
): Record<string, unknown>[] {
  switch (source) {
    case "SMC":
      return buildSmcOverlayPayload(bars, inst.id, { timeframe: tf, params: smcParams(inst), latestSignalsOnly: true }).signals ?? [];
    case "ICT":
      return latestIctSignals(bars, tf, inst.id);
    case "PRICE_ACTION":
      return latestPriceActionSignals(bars, tf, inst.id);
    case "PATTERN": {
      const opts = { ...patternOptions(inst), latestSignalsOnly: true };
      return [
        ...buildPatternOverlayPayload(bars, null, opts).signals,
        ...buildMorePatternsPayload(bars, null, opts).signals,
      ];
    }
  }
}

export type ClosedSignalPlan = SignalRow & { entry_price: number; stop_loss: number; tp1: number };

/** Convert the latest detections to valid plans using the recorder's deduplication and price rules. */
export function closedCandlePlans(
  signals: Record<string, unknown>[], canonicalId: string, tf: string, source: SignalSource, candle: number,
): ClosedSignalPlan[] {
  return rowsFromPayload({ signals }, canonicalId, tf).filter((row): row is ClosedSignalPlan => {
    if (row.source !== source || row.signal_time.getTime() !== candle * 1000 ||
        row.entry_price === null || row.stop_loss === null || row.tp1 === null) return false;
    const direction = row.direction === "LONG" ? 1 : -1;
    return direction * (row.entry_price - row.stop_loss) > 0 && direction * (row.tp1 - row.entry_price) > 0;
  });
}

/** Commit outcomes, new signals and the checkpoint together. A competing worker loses the update. */
async function commitCandle(
  pool: Pool, inst: Instrument, tf: string, source: SignalSource, bar: Bar,
  signals: Record<string, unknown>[], now: Date,
): Promise<number | null> {
  const step = timeframeSeconds(tf);
  const candle = at(bar.time);
  const confirmedAt = at(bar.time + step);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const claimed = await client.query(
      `UPDATE gochart_signal_checkpoints SET next_candle_open = $5, updated_at = $6
        WHERE canonical_id = $1 AND timeframe = $2 AND source = $3 AND version = $4 AND next_candle_open = $7`,
      [inst.id, tf, source, VERSION, confirmedAt, now, candle],
    );
    if (!claimed.rowCount) {
      await client.query("ROLLBACK");
      return null;
    }

    const { rows: open } = await client.query<RunningSignal>(
      `SELECT id, direction, signal_time, stop_loss, tp1 FROM gochart_signals
        WHERE canonical_id = $1 AND timeframe = $2 AND source = $3 AND recorder_version = $4
          AND closed_at IS NULL AND signal_time < $5 ORDER BY id`,
      [inst.id, tf, source, VERSION, candle],
    );
    let written = 0;
    for (const signal of open) {
      const hit = bracketExit(bar, signal.direction === "LONG", signal.stop_loss, signal.tp1);
      const expired = bar.time - signal.signal_time.getTime() / 1000 >= step * TRACK_RECORD_MAX_HOLD;
      if (!hit && !expired) continue;
      const status = hit ? (hit[1] === "TP1" ? "TARGET_HIT" : "STOPPED") : "EXPIRED";
      await client.query(
        `UPDATE gochart_signals SET status = $2, closed_at = $3, status_changed_at = $3, last_seen_at = $4
          WHERE id = $1`,
        [signal.id, status, confirmedAt, now],
      );
      await client.query(
        "INSERT INTO gochart_signal_events (signal_id, status, at, candle_open_at, exit_price) VALUES ($1, $2, $3, $4, $5)",
        [signal.id, status, confirmedAt, candle, hit?.[0] ?? bar.close],
      );
      written += 1;
    }

    for (const row of closedCandlePlans(signals, inst.id, tf, source, bar.time)) {
      const payload = { ...row.payload, status: "ACTIVE" };
      const id = await insertSignal(client, { ...row, status: "ACTIVE", payload }, now, VERSION);
      if (id === null) continue;
      await client.query(
        "INSERT INTO gochart_signal_events (signal_id, status, at, candle_open_at) VALUES ($1, 'ACTIVE', $2, $3)",
        [id, confirmedAt, candle],
      );
      written += 1;
    }
    await client.query("COMMIT");
    return written;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

interface Checkpoint {
  source: SignalSource;
  next_candle_open: Date;
}

async function loadCheckpoints(pool: Pool, inst: Instrument, tf: string, start: number): Promise<Checkpoint[]> {
  const params = [inst.id, tf, VERSION];
  const read = () => pool.query<Checkpoint>(
    "SELECT source, next_candle_open FROM gochart_signal_checkpoints WHERE canonical_id = $1 AND timeframe = $2 AND version = $3",
    params,
  );
  const { rows } = await read();
  if (rows.length === CLOSED_SIGNAL_SOURCES.length) return rows;
  await pool.query(
    `INSERT INTO gochart_signal_checkpoints (canonical_id, timeframe, source, version, next_candle_open)
       SELECT $1, $2, source, $3, $4 FROM unnest($5::text[]) AS sources(source)
     ON CONFLICT DO NOTHING`,
    [...params, at(start), CLOSED_SIGNAL_SOURCES],
  );
  return (await read()).rows;
}

interface RecorderInputs {
  history?: (inst: Instrument, tf: string, count: number, before: number) => Promise<Candle[]>;
  detect?: typeof detectClosedCandleSignals;
}

interface BatchResult {
  written: number;
  caughtUp: boolean;
  errors: string[];
}

async function recordWindow(
  pool: Pool, inst: Instrument, tf: string, latest: number, now: Date, inputs: RecorderInputs,
  start: number, sources: SignalSource[],
): Promise<BatchResult> {
  const result = { written: 0, caughtUp: true, errors: [] as string[] };
  const step = timeframeSeconds(tf);
  const end = Math.min(latest, start + (BATCH_BARS - 1) * step);
  const count = WARMUP + (end - start) / step;
  const history = inputs.history ?? ((instrument, interval, limit, before) => fetchBinanceKlines(instrument.sourceSymbol, interval, limit, before));
  const candles = (await history(inst, tf, count, end + step)).filter((bar) => bar.complete !== false && bar.time <= end);
  const indexes = new Map<number, { index: number; contiguous: number }>();
  let contiguous = 0;
  for (const [index, candle] of candles.entries()) {
    contiguous = candles[index - 1]?.time === candle.time - step ? contiguous + 1 : 1;
    indexes.set(candle.time, { index, contiguous });
  }

  const detect = inputs.detect ?? detectClosedCandleSignals;
  for (const source of sources) {
    let next = start;
    try {
      for (; next <= end; next += step) {
        const found = indexes.get(next);
        const length = CLOSED_SIGNAL_LOOKBACK[source];
        if (!found || found.contiguous < length) throw new Error(`Missing confirmed history for ${at(next).toISOString()}`);
        const window = candles.slice(found.index + 1 - length, found.index + 1);
        const written = await commitCandle(pool, inst, tf, source, candles[found.index], detect(source, window, inst, tf), now);
        if (written === null) break;
        result.written += written;
      }
    } catch (error) {
      result.errors.push(`${source}: ${(error as Error).message}`);
    }
    if (next <= latest) result.caughtUp = false;
  }
  return result;
}

/** Process one bounded batch per study on a continuous Binance spot chart. */
export async function recordDurableChart(
  pool: Pool, inst: Instrument, tf: string, latest: number, now: Date, inputs: RecorderInputs = {},
): Promise<BatchResult> {
  const windows = new Map<number, SignalSource[]>();
  for (const { source, next_candle_open } of await loadCheckpoints(pool, inst, tf, latest)) {
    const next = next_candle_open.getTime() / 1000;
    if (next > latest) continue;
    const sources = windows.get(next) ?? [];
    sources.push(source);
    windows.set(next, sources);
  }
  const result = { written: 0, caughtUp: true, errors: [] as string[] };
  // Studies at the same checkpoint share a fetch. A lagging study cannot pin others to its window.
  for (const [start, sources] of windows) {
    try {
      const batch = await recordWindow(pool, inst, tf, latest, now, inputs, start, sources);
      result.written += batch.written;
      result.caughtUp &&= batch.caughtUp;
      result.errors.push(...batch.errors);
    } catch (error) {
      result.caughtUp = false;
      result.errors.push(`${sources.join(", ")}: ${(error as Error).message}`);
    }
  }
  return result;
}
