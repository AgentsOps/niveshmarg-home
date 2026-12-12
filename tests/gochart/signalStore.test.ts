/**
 * Recording signals in Postgres: src/server/signals/store.ts, recorder.ts and src/server/db/migrate.ts.
 * The database tests run against a real Postgres when TEST_DATABASE_URL is set (a throwaway
 * database: they drop and recreate the tables), and are skipped otherwise.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { migrate, MIGRATIONS } from "@/server/db/migrate";
import { periodOf, recorderConfig } from "@/server/signals/recorder";
import { recordDurableChart } from "@/server/signals/durable";
import { usesDurableRecorder } from "@/server/signals/settings";
import { forgetWrittenSignals, rowsFromPayload, saveSignals, toSignalRow } from "@/server/signals/store";
import { findInstrument } from "@/lib/gochart/instruments";
import type { Bar } from "@/lib/quant/core";
import { latestStudySignals, type StudyConfig } from "@/lib/quant/studyEvents";

const BTC = "BINANCE:BTCUSDT";
const PATTERN = {
  id: "pat_head_shoulders_bear_1796925600", symbol: BTC, action: "SELL", direction: "SHORT", signal_price: 47430.58, entry_price: 47430.58, stop_loss: 48823.55,
  tp1: 43753.12, tp2: 41914.38, quality: 70.3, pattern: "H&S top", pattern_key: "head_shoulders", time: 1796925600, signal_time: 1796925600,
  primary_reason: "H&S top breakout through 47707.83", status: "DETECTED", source: "PATTERN", win_rate: { key: "PATTERN:head_shoulders", win_rate: 100 },
};
const PA = {
  id: "pa_ross_hook_1796958000_SHORT", action: "SELL", direction: "SHORT", setup_label: "Ross hook", setup: "ROSS_HOOK", pa_key: "ross_hook", source: "PRICE_ACTION",
  entry_price: 46646.38, signal_price: 46646.38, stop_loss: 47494.99, tp1: 44949.17, tp2: null, reward_risk: 2, time: "1796958000", signal_time: 1796958000, status: "ACTIVE", timeframe: "1h",
  win_rate: { win_rate: 32.1 },
};
const ICT = { action: "BUY", setup: "OTE", ict_key: "ote", source: "SMC", setup_label: "Optimal trade entry", signal_price: 100, stop_loss: 95, tp1: 110, signal_time: 1796950800, status: "TARGET_HIT" };
const SMC = { id: "smc_1796954400_LONG", action: "BUY", direction: "LONG", setup: "FVG", entry_price: 101.5, signal_price: 100, stop_loss: 98, tp1: 104, signal_time: 1796954400, status: "ACTIVE", source: "SMC", track_record: { trades: [1, 2, 3] } };

describe("signal rows", () => {
  it("reads each study's signals into one shape", () => {
    expect(toSignalRow(PATTERN, BTC, "1h")).toMatchObject({
      signal_key: `${BTC}|1h|PATTERN|head_shoulders|SHORT|1796925600`, source: "PATTERN", setup_key: "head_shoulders", setup_label: "H&S top",
      direction: "SHORT", signal_time: new Date(1796925600 * 1000), entry_price: 47430.58, tp2: 41914.38, quality: 70.3, win_rate: 100, status: "DETECTED",
    });
    expect(toSignalRow(PA, BTC, "1h")).toMatchObject({ source: "PRICE_ACTION", setup_key: "ross_hook", setup_label: "Ross hook", reward_risk: 2, win_rate: 32.1, tp2: null });
    expect(toSignalRow(ICT, BTC, "15m")).toMatchObject({ source: "ICT", setup_key: "ote", direction: "LONG", status: "TARGET_HIT" });
    const smc = toSignalRow(SMC, BTC, "15m")!;
    // the price at the signal, not the market's now; the setup's history left out
    expect(smc).toMatchObject({ source: "SMC", setup_key: "fvg", setup_label: "Fair value gap", entry_price: 100 });
    expect(smc.payload.track_record).toBeUndefined();
  });

  it("skips signals it can't identify, and repeats", () => {
    expect(toSignalRow({ action: "BUY", setup: "FVG" }, BTC, "1h")).toBeNull();
    expect(toSignalRow({ signal_time: 1, setup: "FVG" }, BTC, "1h")).toBeNull();
    const rows = rowsFromPayload({ signals: [PATTERN, { ...PATTERN, status: "STOPPED" }, null, "x", PA] }, BTC, "1h");
    expect(rows.map((r) => [r.setup_key, r.status])).toEqual([["head_shoulders", "STOPPED"], ["ross_hook", "ACTIVE"]]);
    expect(rowsFromPayload(undefined, BTC, "1h")).toEqual([]);
  });
});

describe("the recorder", () => {
  it("reads its settings", () => {
    expect(recorderConfig({})).toEqual({ enabled: false, timeframes: ["5m", "15m", "1h", "4h", "1d"], durable: false });
    expect(recorderConfig({ DATABASE_URL: "postgres://x" }).enabled).toBe(true);
    expect(recorderConfig({ DATABASE_URL: "postgres://x", SIGNAL_RECORDER: "off" }).enabled).toBe(false);
    expect(recorderConfig({ SIGNAL_RECORD_TIMEFRAMES: " 1H, 4h,2h,4h " }).timeframes).toEqual(["1h", "4h"]);
    const pilot = recorderConfig({ DATABASE_URL: "postgres://x", SIGNAL_RECORDER_DURABLE: "on", SIGNAL_RECORD_TIMEFRAMES: "15m,4h" });
    expect(usesDurableRecorder(pilot, BTC, "15m")).toBe(true);
    expect(usesDurableRecorder(pilot, BTC, "1h")).toBe(false);
    expect(usesDurableRecorder(pilot, BTC, "4h")).toBe(false);
    expect(usesDurableRecorder(pilot, "BINANCE:SOLUSDT", "15m")).toBe(false);
    const webOnly = recorderConfig({ DATABASE_URL: "postgres://x", SIGNAL_RECORDER: "off", SIGNAL_RECORDER_DURABLE: "on" });
    expect(webOnly.enabled).toBe(false);
    expect(usesDurableRecorder(webOnly, BTC, "15m")).toBe(true);
  });

  it("records a chart once per closed bar, a little after the close", () => {
    const close = 1796958000; // a 1h boundary
    expect(periodOf("1h", close + 10)).toBe(periodOf("1h", close - 60));
    expect(periodOf("1h", close + 25)).toBe(periodOf("1h", close - 60) + 1);
    expect(periodOf("1h", close + 3599)).toBe(periodOf("1h", close + 25));
  });
});

it("serializes all trades triggered at the latest close even if they exceed the chart cap", () => {
  const keys = Array.from({ length: 9 }, (_, i) => `setup_${i}`);
  const cfg: StudyConfig<string> = {
    keys, trades: new Set(keys), labels: Object.fromEntries(keys.map((key) => [key, key])),
    prefix: "PA", signal: ({ key }) => ({ source: "PRICE_ACTION", pa_key: key }),
  };
  const bars = [60, 120].map((time) => ({ time, open: 10, high: 12, low: 8, close: 10, volume: 1 }));
  const trades = keys.map((key, index) => ({ key, signal_index: index === 0 ? 0 : 1, side: "bull" as const, entry: 10, stop: 8, target: 14, reason: key }));
  expect(latestStudySignals(bars, trades, "1m", BTC, cfg).map((row) => [row.pa_key, row.signal_time])).toEqual(keys.slice(1).map((key) => [key, 120]));
});

/** A pool that answers like Postgres for the store's statements and keeps what was written. */
function fakePool() {
  const rows = new Map<string, { id: string; status: string }>();
  const log: { sql: string; params: unknown[] }[] = [];
  const client = {
    async query(sql: string, params: unknown[] = []) {
      log.push({ sql: sql.replace(/\s+/g, " ").trim(), params });
      if (sql.includes("FROM gochart_signals WHERE signal_key = ANY")) {
        const keys = params[0] as string[];
        return { rows: keys.filter((k) => rows.has(k)).map((k) => ({ signal_key: k, ...rows.get(k)! })) };
      }
      if (sql.includes("INSERT INTO gochart_signals")) {
        const id = String(rows.size + 1);
        rows.set(params[0] as string, { id, status: params[16] as string });
        return { rows: [{ id }] };
      }
      if (sql.includes("UPDATE gochart_signals")) {
        for (const r of rows.values()) if (r.id === params[0]) r.status = params[8] as string;
      }
      return { rows: [] };
    },
    release() {},
  };
  return { pool: { connect: async () => client } as unknown as Pool, log, rows };
}

describe("saving signals", () => {
  beforeEach(() => forgetWrittenSignals());

  it("inserts new signals, updates known ones and notes each status change", async () => {
    const { pool, log } = fakePool();
    const t0 = Date.UTC(2026, 11, 11, 10);
    const first = rowsFromPayload({ signals: [PATTERN, PA] }, BTC, "1h");
    expect(await saveSignals(first, pool, t0)).toEqual({ inserted: 2, updated: 0, skipped: 0 });
    expect(log.filter((q) => q.sql.startsWith("INSERT INTO gochart_signal_events"))).toHaveLength(2);

    // the same again a minute later: nothing to write
    log.length = 0;
    expect(await saveSignals(first, pool, t0 + 60_000)).toEqual({ inserted: 0, updated: 0, skipped: 2 });
    expect(log).toEqual([]);

    // the price action trade hits its stop: updated, closed, an event added
    const later = rowsFromPayload({ signals: [PATTERN, { ...PA, status: "STOPPED" }] }, BTC, "1h");
    expect(await saveSignals(later, pool, t0 + 120_000)).toEqual({ inserted: 0, updated: 1, skipped: 1 });
    const update = log.find((q) => q.sql.startsWith("UPDATE gochart_signals"))!;
    expect(update.params[11]).toBe(true); // status changed
    expect(update.params[12]).toEqual(new Date(t0 + 120_000)); // closed_at
    expect(log.filter((q) => q.sql.startsWith("INSERT INTO gochart_signal_events")).map((q) => q.params[1])).toEqual(["STOPPED"]);

    // unchanged ones are touched again after 15 minutes (last_seen_at)
    expect(await saveSignals(later, pool, t0 + 16 * 60_000)).toMatchObject({ updated: 1, skipped: 1 });
  });

  it("does nothing without a database", async () => {
    expect(await saveSignals(rowsFromPayload({ signals: [PATTERN] }, BTC, "1h"), null)).toEqual({ inserted: 0, updated: 0, skipped: 1 });
  });
});

const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)("Postgres", () => {
  const pool = new Pool({ connectionString: url });
  afterAll(() => pool.end());

  it("migrates once, then records and closes a signal with its history", async () => {
    await pool.query("DROP FUNCTION IF EXISTS enqueue_journal_attachment_cleanup() CASCADE");
    await pool.query("DROP TABLE IF EXISTS gochart_signal_checkpoints, chart_study_settings, journal_attachments, journal_attachment_cleanup, journal_trade_tags, journal_tags, journal_trade_fills, journal_trades, broker_sync_runs, broker_orders, broker_fills, broker_connections, gochart_signal_events, gochart_signals, watchlist, transactions, audit_log, sessions, users, schema_migrations CASCADE");
    expect(await migrate(pool)).toEqual(MIGRATIONS.map((m) => m.id));
    expect(await migrate(pool)).toEqual([]);
    forgetWrittenSignals();
    const t0 = Date.UTC(2026, 11, 11, 10);
    await saveSignals(rowsFromPayload({ signals: [PA, ICT] }, BTC, "1h"), pool, t0);
    await saveSignals(rowsFromPayload({ signals: [{ ...PA, status: "TARGET_HIT" }] }, BTC, "1h"), pool, t0 + 3_600_000);
    const { rows } = await pool.query("SELECT setup_key, status, win_rate, closed_at, payload->>'id' AS id FROM gochart_signals ORDER BY setup_key");
    expect(rows).toEqual([
      { setup_key: "ote", status: "TARGET_HIT", win_rate: null, closed_at: new Date(t0), id: null },
      { setup_key: "ross_hook", status: "TARGET_HIT", win_rate: 32.1, closed_at: new Date(t0 + 3_600_000), id: PA.id },
    ]);
    const events = await pool.query("SELECT e.status FROM gochart_signal_events e JOIN gochart_signals s ON s.id = e.signal_id WHERE s.setup_key = 'ross_hook' ORDER BY e.at");
    expect(events.rows.map((r) => r.status)).toEqual(["ACTIVE", "TARGET_HIT"]);
  });

  it("commits each bar once across runners and settles frozen plans during ordered catch-up", async () => {
    const inst = findInstrument("btc")!;
    const step = 900;
    const start = 1795650300;
    const now = new Date((start + 104 * step) * 1000);
    const setup = { ...PATTERN, direction: "LONG", signal_time: start, signal_price: 100, stop_loss: 95, tp1: 110, tp2: 120 };
    const history = async (_inst: unknown, _tf: string, count: number, before: number): Promise<Bar[]> =>
      Array.from({ length: count }, (_, i) => {
        const time = before - (count - i) * step;
        return { time, open: 100, high: time === start + 2 * step ? 112 : 102, low: 98, close: 101, volume: 10 };
      });
    const detect = (source: string, bars: Bar[]) => source === "PATTERN" && bars.at(-1)?.time === start
      ? Array.from({ length: 22 }, (_, i) => ({ ...setup, pattern_key: `pilot_${i}`, tp1: i === 0 ? 110 : 150 }))
      : [];
    const inputs = { history, detect };
    const runs = await Promise.all(Array.from({ length: 2 }, () => recordDurableChart(pool, inst, "15m", start, now, inputs)));
    expect(runs.flatMap((r) => r.errors)).toEqual([]);
    expect(runs.reduce((sum, r) => sum + r.written, 0)).toBe(22);

    const change = rowsFromPayload({ signals: [{ ...setup, pattern_key: "pilot_0", tp1: 105, status: "STOPPED" }] }, BTC, "15m");
    expect(await saveSignals(change, pool, now.getTime())).toEqual({ inserted: 0, updated: 0, skipped: 1 });
    // An independent caller has only the database to tell it where to resume.
    const resume = await recordDurableChart(pool, inst, "15m", start + 101 * step, now, inputs);
    expect(resume).toMatchObject({ written: 1, caughtUp: false, errors: [] });
    for (let i = 0; i < 13; i++) {
      const next = await recordDurableChart(pool, inst, "15m", start + 101 * step, now, inputs);
      expect(next.errors).toEqual([]);
      if (next.caughtUp) break;
    }
    const { rows } = await pool.query(
      `SELECT s.setup_key, s.status, s.tp1, e.candle_open_at, e.exit_price
         FROM gochart_signals s JOIN gochart_signal_events e ON e.signal_id = s.id AND e.status = s.status
        WHERE s.canonical_id = $1 AND s.timeframe = '15m' AND s.setup_key IN ('pilot_0', 'pilot_1')
        ORDER BY s.setup_key`, [BTC],
    );
    expect(rows).toEqual([
      { setup_key: "pilot_0", status: "TARGET_HIT", tp1: 110, candle_open_at: new Date((start + 2 * step) * 1000), exit_price: 110 },
      { setup_key: "pilot_1", status: "EXPIRED", tp1: 150, candle_open_at: new Date((start + 100 * step) * 1000), exit_price: 101 },
    ]);
    const progress = await pool.query("SELECT DISTINCT next_candle_open FROM gochart_signal_checkpoints WHERE canonical_id = $1 AND timeframe = '15m'", [BTC]);
    expect(progress.rows).toEqual([{ next_candle_open: new Date((start + 102 * step) * 1000) }]);
  });

  it("rolls back a failed study write, leaves other checkpoints usable, and retries a missing candle", async () => {
    const inst = findInstrument("eth")!;
    const step = 3600;
    const start = 1795651200;
    const now = new Date((start + 3 * step) * 1000);
    let missing = false;
    let invalid = true;
    const history = async (_inst: unknown, _tf: string, count: number, before: number): Promise<Bar[]> =>
      Array.from({ length: count }, (_, i) => ({ time: before - (count - i) * step, open: 100, high: 105, low: 98, close: 100, volume: 1 }))
        .filter((bar) => !missing || bar.time !== start + step);
    const detect = (source: string, bars: Bar[]) => source === "PATTERN" && bars.at(-1)?.time === start
      ? [{ ...PATTERN, signal_time: start, direction: "LONG", signal_price: 100, stop_loss: 95, tp1: 110, extra: invalid ? BigInt(1) : "ok" }]
      : [];
    const inputs = { history, detect };
    expect((await recordDurableChart(pool, inst, "1h", start, now, inputs)).errors[0]).toMatch(/^PATTERN:/);
    const getCursors = async () => (await pool.query(
      "SELECT source, next_candle_open FROM gochart_signal_checkpoints WHERE canonical_id = $1 ORDER BY source", [inst.id],
    )).rows;
    expect(await getCursors()).toEqual(["ICT", "PATTERN", "PRICE_ACTION", "SMC"].map((source) => ({
      source, next_candle_open: new Date((source === "PATTERN" ? start : start + step) * 1000),
    })));

    missing = true;
    invalid = false;
    const incomplete = await recordDurableChart(pool, inst, "1h", start + step, now, inputs);
    expect(incomplete).toMatchObject({ written: 1, caughtUp: false });
    expect(incomplete.errors).toHaveLength(4);
    missing = false;
    expect(await recordDurableChart(pool, inst, "1h", start + step, now, inputs)).toEqual({ written: 0, caughtUp: true, errors: [] });
  });

  it("produces identical detector events when the same confirmed candles arrive individually or after a restart", async () => {
    const ordered = new Pool({ connectionString: url, options: "-c search_path=recorder_ordered_test" });
    const resumed = new Pool({ connectionString: url, options: "-c search_path=recorder_resumed_test" });
    await pool.query("CREATE SCHEMA recorder_ordered_test; CREATE SCHEMA recorder_resumed_test");
    try {
      await migrate(ordered);
      await migrate(resumed);
      const inst = findInstrument("btc")!;
      const step = 900;
      const start = 1795650300;
      const end = start + 5 * step;
      const fixture: Bar[] = JSON.parse(readFileSync(join(__dirname, "fixtures", "candles_BTCUSDT_15m.json"), "utf8"));
      const first = fixture[0];
      // Supply the recorder's full warm-up window with a flat prefix before the real fixture.
      const warmup = Array.from({ length: 1500 }, (_, i) => ({
        time: first.time - (1500 - i) * step, open: first.open, low: first.open, high: first.open, close: first.open, volume: 0,
      }));
      const snapshot = [...warmup, ...fixture];
      const history = async (_inst: unknown, _tf: string, count: number, before: number) => snapshot.filter((bar) => bar.time < before).slice(-count);
      const now = (candle: number) => new Date((candle + step + 25) * 1000);
      for (let time = start; time <= end; time += step) {
        expect(await recordDurableChart(ordered, inst, "15m", time, now(time), { history })).toMatchObject({ caughtUp: true, errors: [] });
      }
      expect(await recordDurableChart(resumed, inst, "15m", start, now(start), { history })).toMatchObject({ caughtUp: true, errors: [] });
      expect(await recordDurableChart(resumed, inst, "15m", end, now(end), { history })).toMatchObject({ caughtUp: true, errors: [] });
      const events = `SELECT s.signal_key, s.setup_key, s.entry_price, s.stop_loss, s.tp1, s.tp2, e.status, e.candle_open_at, e.exit_price
                        FROM gochart_signals s JOIN gochart_signal_events e ON e.signal_id = s.id
                       ORDER BY s.signal_key, e.candle_open_at, e.status`;
      const original = (await ordered.query(events)).rows;
      expect(original).toContainEqual(expect.objectContaining({ setup_key: "high_tight_flag", status: "ACTIVE" }));
      expect((await resumed.query(events)).rows).toEqual(original);
    } finally {
      await Promise.all([ordered.end(), resumed.end()]);
      await pool.query("DROP SCHEMA recorder_ordered_test CASCADE; DROP SCHEMA recorder_resumed_test CASCADE");
    }
  }, 20_000);
});
