/**
 * The signal recorder: runs in the server process (started by src/instrumentation.ts) and
 * records every instrument's trade signals in Postgres, whether or not anyone has a chart open.
 *
 * Signals only change when a bar closes (the studies read closed bars), so each instrument and
 * timeframe is computed once per bar, SETTLE_SEC after its close: the SMC and ICT, chart pattern
 * and price action studies, the same payloads the chart's routes serve (and share a cache with).
 *
 * Settings: DATABASE_URL (unset: off), SIGNAL_RECORDER=off to record only what viewers request,
 * SIGNAL_RECORD_TIMEFRAMES (default 5m,15m,1h,4h,1d).
 */
import { INSTRUMENTS, isTimeframe, type Instrument } from "@/lib/gochart/instruments";
import { timeframeSeconds } from "@/lib/quant/core";
import { ensureSchema } from "../db/migrate";
import { getPool } from "../db/pool";
import { patternsPayload, priceActionPayload, smcPayload } from "../market/studies";
import { rowsFromPayload, saveSignals, type SaveResult } from "./store";

export const DEFAULT_TIMEFRAMES = ["5m", "15m", "1h", "4h", "1d"];
const TICK_MS = 30_000;
const SETTLE_SEC = 20; // after a bar's close, so the venue has published it

export interface RecorderConfig {
  enabled: boolean;
  timeframes: string[];
}

export function recorderConfig(env: Record<string, string | undefined> = process.env): RecorderConfig {
  const off = ["off", "false", "0", "no"].includes(String(env.SIGNAL_RECORDER || "").trim().toLowerCase());
  const listed = String(env.SIGNAL_RECORD_TIMEFRAMES || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const timeframes = listed.length ? [...new Set(listed.filter(isTimeframe))] : DEFAULT_TIMEFRAMES;
  return { enabled: !off && Boolean(env.DATABASE_URL?.trim()), timeframes };
}

/** The bar period a timeframe is in, counted SETTLE_SEC late: changes once per closed bar. */
export function periodOf(tf: string, nowSec: number): number {
  return Math.floor((nowSec - SETTLE_SEC) / timeframeSeconds(tf));
}

/** Compute one chart's studies and record their signals. */
export async function recordChart(inst: Instrument, tf: string, now = Date.now()): Promise<SaveResult & { errors: string[] }> {
  const studies = ["SMC/ICT", "Patterns", "Price action"];
  const results = await Promise.allSettled([smcPayload(inst, tf, now), patternsPayload(inst, tf, null, now), priceActionPayload(inst, tf, now)]);
  const errors: string[] = [];
  const expectedOpen = (periodOf(tf, Math.floor(now / 1000)) - 1) * timeframeSeconds(tf);
  const rows = results.flatMap((result, i) => {
    if (result.status === "rejected") {
      errors.push(String((result.reason as Error)?.message || result.reason));
      return [];
    }
    // Binance spot is continuous. Metals can legitimately have no bar during a market break.
    const through = result.value.confirmed_through;
    if (inst.source === "binance" && (typeof through !== "number" || through < expectedOpen)) {
      errors.push(`${studies[i]} is waiting for the expected closed ${tf} candle`);
      return [];
    }
    return rowsFromPayload(result.value, inst.id, tf);
  });
  const saved = await saveSignals(rows);
  return { ...saved, errors: [...new Set(errors)] };
}

interface State {
  timer: ReturnType<typeof setInterval> | null;
  running: boolean;
  done: Map<string, number>;
  logged: Map<string, string>;
  /** When each chart was last recorded (ms). */
  doneAt?: Map<string, number>;
  startedAt?: number;
  passes?: number;
  lastPassAt?: number;
  lastPassMs?: number;
  /** Signals inserted or updated by the last pass. */
  lastRecorded?: number;
  lastError?: { at: number; message: string } | null;
}
const g = globalThis as unknown as { __nmRecorder?: State };

/** One pass: every chart whose bar has closed since it was last recorded. */
export async function recordDue(cfg: RecorderConfig, state: Pick<State, "done" | "logged" | "doneAt" | "lastError">, now = Date.now()): Promise<number> {
  const nowSec = Math.floor(now / 1000);
  let recorded = 0;
  for (const inst of INSTRUMENTS) {
    for (const tf of cfg.timeframes) {
      const key = `${inst.id}|${tf}`;
      const period = periodOf(tf, nowSec);
      if (state.done.get(key) === period) continue;
      try {
        const r = await recordChart(inst, tf, now);
        if (!r.errors.length) {
          state.done.set(key, period);
          state.doneAt?.set(key, now);
        }
        recorded += r.inserted + r.updated;
        if (r.inserted) console.log(`[signals] ${inst.short} ${tf}: ${r.inserted} new`);
        // Retry incomplete work on the next tick, with one log for each change in the issue.
        const msg = r.errors.join("; ");
        if (msg && state.logged.get(key) !== msg) console.warn(`[signals] ${inst.short} ${tf}: ${msg}`);
        state.logged.set(key, msg);
      } catch (err) {
        console.error(`[signals] ${inst.short} ${tf} not recorded:`, (err as Error).message); // tried again next pass
        state.lastError = { at: Date.now(), message: `${inst.short} ${tf}: ${(err as Error).message}` };
      }
    }
  }
  return recorded;
}

/** Start recording (once per process); a no-op without a database or with SIGNAL_RECORDER=off. */
export function startSignalRecorder(cfg = recorderConfig()): boolean {
  if (!cfg.enabled || !getPool() || g.__nmRecorder) return false;
  const state: State = (g.__nmRecorder = { timer: null, running: false, done: new Map(), logged: new Map(), doneAt: new Map(), startedAt: Date.now(), passes: 0, lastError: null });
  const tick = async () => {
    if (state.running) return;
    state.running = true;
    const began = Date.now();
    try {
      await ensureSchema();
      state.lastRecorded = await recordDue(cfg, state);
    } catch (err) {
      console.error("[signals] recorder pass failed:", (err as Error).message);
      state.lastError = { at: Date.now(), message: (err as Error).message };
    } finally {
      state.running = false;
      state.passes = (state.passes ?? 0) + 1;
      state.lastPassAt = Date.now();
      state.lastPassMs = state.lastPassAt - began;
    }
  };
  state.timer = setInterval(tick, TICK_MS);
  state.timer.unref?.();
  void tick();
  console.log(`[signals] recording ${INSTRUMENTS.length} instruments on ${cfg.timeframes.join(", ")}`);
  return true;
}

export interface ChartStatus {
  instrument: string;
  canonicalId: string;
  timeframe: string;
  /** When its signals were last recorded (ms); null if not yet in this process. */
  recordedAt: number | null;
  /** A study that couldn't run on its last pass (e.g. metals without an OANDA token); "" if none. */
  issue: string;
}

export interface RecorderStatus {
  config: RecorderConfig;
  /** Recording in this server process. */
  running: boolean;
  inPass: boolean;
  startedAt: number | null;
  passes: number;
  lastPassAt: number | null;
  lastPassMs: number | null;
  lastRecorded: number | null;
  lastError: { at: number; message: string } | null;
  charts: ChartStatus[];
}

/** What the recorder in this process is doing, for the admin Recorder page. */
export function recorderStatus(cfg = recorderConfig()): RecorderStatus {
  const st = g.__nmRecorder;
  return {
    config: cfg,
    running: Boolean(st),
    inPass: Boolean(st?.running),
    startedAt: st?.startedAt ?? null,
    passes: st?.passes ?? 0,
    lastPassAt: st?.lastPassAt ?? null,
    lastPassMs: st?.lastPassMs ?? null,
    lastRecorded: st?.lastRecorded ?? null,
    lastError: st?.lastError ?? null,
    charts: INSTRUMENTS.flatMap((inst) =>
      cfg.timeframes.map((tf) => {
        const key = `${inst.id}|${tf}`;
        return { instrument: inst.short, canonicalId: inst.id, timeframe: tf, recordedAt: st?.doneAt?.get(key) ?? null, issue: st?.logged.get(key) ?? "" };
      }),
    ),
  };
}

export function stopSignalRecorder(): void {
  const state = g.__nmRecorder;
  if (state?.timer) clearInterval(state.timer);
  g.__nmRecorder = undefined;
}
