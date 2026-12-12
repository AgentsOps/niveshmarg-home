/**
 * Recording /go/chart's trade signals in Postgres (tables in src/server/db/migrate.ts).
 *
 * A signal is keyed by instrument, timeframe, source, setup, direction and signal time, so the
 * same signal seen again (by the recorder or by a viewer's request) updates its row: its status,
 * current prices and last-seen time. Each status change is added to gochart_signal_events, and a
 * signal reaching TARGET_HIT, STOPPED or EXPIRED gets its closed_at.
 *
 * Unchanged signals are written again at most every REFRESH_MS (to move last_seen_at), so
 * viewers polling the same chart cost no database writes.
 */
import type { Pool, PoolClient } from "pg";
import { ICT_LABELS } from "@/lib/quant/ict";
import { ensureSchema } from "../db/migrate";
import { getPool } from "../db/pool";
import { recorderConfig, usesDurableRecorder } from "./settings";

export const CLOSED_STATUSES = new Set(["TARGET_HIT", "STOPPED", "EXPIRED"]);
const REFRESH_MS = 15 * 60 * 1000;
const MAX_REMEMBERED = 5000;

export type SignalSource = "SMC" | "ICT" | "PATTERN" | "PRICE_ACTION";

export interface SignalRow {
  signal_key: string;
  canonical_id: string;
  timeframe: string;
  source: SignalSource;
  setup_key: string;
  setup_label: string;
  direction: "LONG" | "SHORT";
  signal_time: Date;
  entry_price: number | null;
  stop_loss: number | null;
  tp1: number | null;
  tp2: number | null;
  reward_risk: number | null;
  quality: number | null;
  win_rate: number | null;
  reason: string | null;
  status: string;
  payload: Record<string, unknown>;
}

const SMC_LABELS: Record<string, string> = { ob_retest: "Order block retest", fvg: "Fair value gap" };

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/** A study's signal as a row, or null when it lacks what identifies it. */
export function toSignalRow(sig: Record<string, unknown>, canonicalId: string, timeframe: string): SignalRow | null {
  const time = num(sig.signal_time) ?? num(sig.time);
  const direction = sig.direction === "LONG" || sig.direction === "SHORT" ? sig.direction : sig.action === "BUY" ? "LONG" : sig.action === "SELL" ? "SHORT" : null;
  if (time === null || !direction) return null;
  let source: SignalSource;
  let key: string;
  let label: string;
  if (sig.ict_key) {
    source = "ICT";
    key = String(sig.ict_key);
    label = String(sig.setup_label || ICT_LABELS[key as keyof typeof ICT_LABELS] || key);
  } else if (sig.source === "PRICE_ACTION" || sig.pa_key) {
    source = "PRICE_ACTION";
    key = String(sig.pa_key || String(sig.setup || "").toLowerCase());
    label = String(sig.setup_label || key);
  } else if (sig.source === "PATTERN" || sig.pattern_key) {
    source = "PATTERN";
    key = String(sig.pattern_key || sig.pattern || "");
    label = String(sig.pattern || key);
  } else {
    source = "SMC";
    key = String(sig.setup || "OB_RETEST").toLowerCase();
    label = String(sig.setup_label || SMC_LABELS[key] || key);
  }
  if (!key) return null;
  const rate = sig.win_rate;
  const winRate = num(rate && typeof rate === "object" ? (rate as { win_rate?: unknown }).win_rate : rate);
  const payload = { ...sig };
  delete payload.track_record; // the setup's whole history: large, and the same for every signal
  return {
    signal_key: [canonicalId, timeframe, source, key, direction, time].join("|"),
    canonical_id: canonicalId,
    timeframe,
    source,
    setup_key: key,
    setup_label: label,
    direction,
    signal_time: new Date(time * 1000),
    // the price at the signal (an SMC setup's entry_price follows the market)
    entry_price: num(sig.signal_price) ?? num(sig.entry_price) ?? num(sig.price),
    stop_loss: num(sig.stop_loss),
    tp1: num(sig.tp1),
    tp2: num(sig.tp2),
    reward_risk: num(sig.reward_risk),
    quality: num(sig.quality ?? sig.confidence_score),
    win_rate: winRate,
    reason: sig.primary_reason ? String(sig.primary_reason) : null,
    status: String(sig.status || "DETECTED").toUpperCase(),
    payload,
  };
}

/** Rows from a study payload's `signals`, one per key (the last wins). */
export function rowsFromPayload(payload: Record<string, unknown> | null | undefined, canonicalId: string, timeframe: string): SignalRow[] {
  const out = new Map<string, SignalRow>();
  for (const sig of Array.isArray(payload?.signals) ? payload.signals : []) {
    const row = sig && typeof sig === "object" ? toSignalRow(sig as Record<string, unknown>, canonicalId, timeframe) : null;
    if (row) out.set(row.signal_key, row);
  }
  return [...out.values()];
}

const g = globalThis as unknown as { __nmSignalsSeen?: Map<string, { status: string; at: number }> };
const seen = g.__nmSignalsSeen || (g.__nmSignalsSeen = new Map());

/** Forget what was written (tests). */
export function forgetWrittenSignals(): void {
  seen.clear();
}

export interface SaveResult {
  inserted: number;
  updated: number;
  skipped: number;
}

/** Insert the initial plan and return its ID if no writer has already recorded it. */
export async function insertSignal(
  client: PoolClient, r: SignalRow, at: Date, recorderVersion: string | null = null,
): Promise<string | null> {
  const { rows } = await client.query<{ id: string }>(
    `INSERT INTO gochart_signals (signal_key, canonical_id, timeframe, source, setup_key, setup_label, direction, signal_time,
       entry_price, stop_loss, tp1, tp2, reward_risk, quality, win_rate, reason, status,
       first_seen_at, last_seen_at, status_changed_at, closed_at, payload, recorder_version)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $18, $18, $19, $20, $21)
     ON CONFLICT (signal_key) DO NOTHING RETURNING id`,
    [r.signal_key, r.canonical_id, r.timeframe, r.source, r.setup_key, r.setup_label, r.direction, r.signal_time,
      r.entry_price, r.stop_loss, r.tp1, r.tp2, r.reward_risk, r.quality, r.win_rate, r.reason,
      r.status, at, CLOSED_STATUSES.has(r.status) ? at : null, r.payload, recorderVersion],
  );
  return rows[0]?.id ?? null;
}

/** Insert new signals and update known ones; returns what was done. No database: all skipped. */
export async function saveSignals(rows: SignalRow[], pool: Pool | null = getPool(), now = Date.now()): Promise<SaveResult> {
  if (!pool) return { inserted: 0, updated: 0, skipped: rows.length };
  const result: SaveResult = { inserted: 0, updated: 0, skipped: 0 };
  const due = rows.filter((r) => {
    const last = seen.get(r.signal_key);
    return !last || last.status !== r.status || now - last.at >= REFRESH_MS;
  });
  result.skipped = rows.length - due.length;
  if (!due.length) return result;
  await ensureSchema();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = new Map<string, { id: string; status: string }>();
    const found = await client.query<{ id: string; signal_key: string; status: string }>(
      "SELECT id, signal_key, status FROM gochart_signals WHERE signal_key = ANY($1::text[]) AND recorder_version IS NULL ORDER BY signal_key FOR UPDATE",
      [due.map((r) => r.signal_key)],
    );
    for (const r of found.rows) existing.set(r.signal_key, r);
    const at = new Date(now);
    for (const r of due) {
      const closedAt = CLOSED_STATUSES.has(r.status) ? at : null;
      const old = existing.get(r.signal_key);
      if (!old) {
        const id = await insertSignal(client, r, at);
        if (!id) {
          result.skipped += 1;
          continue;
        }
        await client.query("INSERT INTO gochart_signal_events (signal_id, status, at) VALUES ($1, $2, $3)", [id, r.status, at]);
        result.inserted += 1;
      } else {
        const changed = old.status !== r.status;
        // win_rate keeps its first-seen value: the rate the signal was shown with
        await client.query(
          `UPDATE gochart_signals SET entry_price = $2, stop_loss = $3, tp1 = $4, tp2 = $5, reward_risk = $6, quality = $7, reason = $8,
             status = $9, last_seen_at = $10, payload = $11,
             status_changed_at = CASE WHEN $12 THEN $10 ELSE status_changed_at END,
             closed_at = CASE WHEN $12 THEN $13 ELSE closed_at END
           WHERE id = $1`,
          [old.id, r.entry_price, r.stop_loss, r.tp1, r.tp2, r.reward_risk, r.quality, r.reason, r.status, at, r.payload, changed, closedAt],
        );
        if (changed) await client.query("INSERT INTO gochart_signal_events (signal_id, status, at) VALUES ($1, $2, $3)", [old.id, r.status, at]);
        result.updated += 1;
      }
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
  for (const r of due) {
    seen.delete(r.signal_key); // to the end: the map drops its oldest first
    seen.set(r.signal_key, { status: r.status, at: now });
  }
  while (seen.size > MAX_REMEMBERED) {
    const oldest = seen.keys().next().value;
    if (oldest === undefined) break;
    seen.delete(oldest);
  }
  return result;
}

/** Record a study payload's signals in the background (a route's response doesn't wait). */
export function recordPayloadSignals(payload: Record<string, unknown> | null | undefined, canonicalId: string, timeframe: string): void {
  if (usesDurableRecorder(recorderConfig(), canonicalId, timeframe) || !getPool()) return;
  const rows = rowsFromPayload(payload, canonicalId, timeframe);
  if (!rows.length) return;
  saveSignals(rows).catch((err) => console.error(`[signals] could not record ${canonicalId} ${timeframe}:`, (err as Error).message));
}
