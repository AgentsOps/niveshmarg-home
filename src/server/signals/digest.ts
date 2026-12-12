/**
 * What the dashboard shows of the recorded chart signals (gochart_signals): today's count, the
 * best setup of the last 7 days, and the signals a user hasn't seen yet (the bell).
 */
import type { Db } from "@/server/auth/store";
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
