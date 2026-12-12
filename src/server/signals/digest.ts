/**
 * What the dashboard shows of the recorded chart signals (gochart_signals): today's count, the
 * best setup of the last 7 days, and the signals a user hasn't seen yet (the bell).
 */
import type { Db } from "@/server/auth/store";
import type { SignalSource } from "./store";
import { istDayStart, pickBestSetup, type BestSetup } from "@/lib/signals/digest";

export interface SignalsToday {
  /** Signals first recorded since midnight IST. */
  today: number;
  /** Of those, still open (not yet at a target, stop or expiry). */
  open: number;
  best: BestSetup | null;
}

export async function signalsToday(db: Db, now = Date.now()): Promise<SignalsToday> {
  const [counts, setups] = await Promise.all([
    db.query<{ today: number; open: number }>(
      "SELECT count(*)::int AS today, count(*) FILTER (WHERE closed_at IS NULL)::int AS open FROM gochart_signals WHERE first_seen_at >= $1",
      [new Date(istDayStart(now))],
    ),
    db.query<{ source: string; setup_key: string; label: string; hits: number; stops: number }>(
      `SELECT source, setup_key, max(setup_label) AS label,
              count(*) FILTER (WHERE status = 'TARGET_HIT')::int AS hits,
              count(*) FILTER (WHERE status = 'STOPPED')::int AS stops
         FROM gochart_signals WHERE closed_at >= $1 GROUP BY source, setup_key`,
      [new Date(now - 7 * 86_400_000)],
    ),
  ]);
  const best = pickBestSetup(setups.rows.map((r) => ({ source: r.source, setupKey: r.setup_key, label: r.label, hits: r.hits, stops: r.stops })));
  return { today: counts.rows[0]?.today ?? 0, open: counts.rows[0]?.open ?? 0, best };
}

export interface SignalNote {
  id: number;
  canonicalId: string;
  timeframe: string;
  direction: "LONG" | "SHORT";
  setup: string;
  status: string;
  /** When it was first recorded (ms). */
  seenAt: number;
  /** Recorded after the user last opened the list. */
  unseen: boolean;
}

export interface SignalFeed {
  unseen: number;
  latest: SignalNote[];
}

/**
 * The newest signals and how many the user hasn't seen: recorded after they last opened the
 * bell's list (users.signals_seen_at), or after their account was made if they never have.
 */
export async function signalFeed(db: Db, userId: number, limit = 8): Promise<SignalFeed> {
  const seen = "(SELECT coalesce(signals_seen_at, created_at) FROM users WHERE id = $1)";
  const [count, latest] = await Promise.all([
    db.query<{ n: number }>(`SELECT count(*)::int AS n FROM gochart_signals WHERE first_seen_at > ${seen}`, [userId]),
    db.query<{ id: string; canonical_id: string; timeframe: string; direction: "LONG" | "SHORT"; setup_label: string; status: string; first_seen_at: Date; unseen: boolean }>(
      `SELECT id, canonical_id, timeframe, direction, setup_label, status, first_seen_at, first_seen_at > ${seen} AS unseen
         FROM gochart_signals ORDER BY first_seen_at DESC, id DESC LIMIT $2`,
      [userId, limit],
    ),
  ]);
  return {
    unseen: count.rows[0]?.n ?? 0,
    latest: latest.rows.map((r) => ({
      id: Number(r.id),
      canonicalId: r.canonical_id,
      timeframe: r.timeframe,
      direction: r.direction,
      setup: r.setup_label,
      status: r.status,
      seenAt: r.first_seen_at.getTime(),
      unseen: Boolean(r.unseen),
    })),
  };
}

export async function markSignalsSeen(db: Db, userId: number): Promise<void> {
  await db.query("UPDATE users SET signals_seen_at = now() WHERE id = $1", [userId]);
}

export interface RecorderStats {
  total: number;
  open: number;
  /** Recorded since midnight IST. */
  today: number;
  /** When a signal was last first recorded, and last written at all (ms); null with none. */
  lastNewAt: number | null;
  lastWriteAt: number | null;
  byStatus: { status: string; n: number }[];
  byChart: { canonicalId: string; timeframe: string; n: number; open: number; lastAt: number }[];
  checkpoints: { canonicalId: string; timeframe: string; source: SignalSource; version: string; nextCandle: number }[];
}

/** What is in gochart_signals, for the admin Recorder page. */
export async function recorderStats(db: Db, now = Date.now()): Promise<RecorderStats> {
  const [totals, status, charts, checkpoints] = await Promise.all([
    db.query<{ total: number; open: number; today: number; last_new: Date | null; last_write: Date | null }>(
      `SELECT count(*)::int AS total, count(*) FILTER (WHERE closed_at IS NULL)::int AS open,
              count(*) FILTER (WHERE first_seen_at >= $1)::int AS today,
              max(first_seen_at) AS last_new, max(last_seen_at) AS last_write
         FROM gochart_signals`,
      [new Date(istDayStart(now))],
    ),
    db.query<{ status: string; n: number }>("SELECT status, count(*)::int AS n FROM gochart_signals GROUP BY status ORDER BY n DESC"),
    db.query<{ canonical_id: string; timeframe: string; n: number; open: number; last_at: Date }>(
      `SELECT canonical_id, timeframe, count(*)::int AS n, count(*) FILTER (WHERE closed_at IS NULL)::int AS open, max(first_seen_at) AS last_at
         FROM gochart_signals GROUP BY canonical_id, timeframe ORDER BY canonical_id, timeframe`,
    ),
    db.query<{ canonical_id: string; timeframe: string; source: SignalSource; version: string; next_candle_open: Date }>(
      "SELECT canonical_id, timeframe, source, version, next_candle_open FROM gochart_signal_checkpoints ORDER BY canonical_id, timeframe, source, version",
    ),
  ]);
  const t = totals.rows[0];
  return {
    total: t?.total ?? 0,
    open: t?.open ?? 0,
    today: t?.today ?? 0,
    lastNewAt: t?.last_new?.getTime() ?? null,
    lastWriteAt: t?.last_write?.getTime() ?? null,
    byStatus: status.rows,
    byChart: charts.rows.map((r) => ({ canonicalId: r.canonical_id, timeframe: r.timeframe, n: r.n, open: r.open, lastAt: r.last_at.getTime() })),
    checkpoints: checkpoints.rows.map((r) => ({ canonicalId: r.canonical_id, timeframe: r.timeframe, source: r.source, version: r.version, nextCandle: r.next_candle_open.getTime() })),
  };
}
