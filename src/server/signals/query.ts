/** The recorded signals (gochart_signals) as the Signals page lists and sums them up. */
import type { Db } from "@/server/auth/store";
import { PAGE_SIZE, type SignalFilter } from "@/lib/signals/filters";

function where(f: SignalFilter): { sql: string; args: unknown[] } {
  const parts: string[] = [];
  const args: unknown[] = [];
  const add = (cond: string, value: unknown) => {
    args.push(value);
    parts.push(cond.replace("?", `$${args.length}`));
  };
  if (f.canonicalId) add("canonical_id = ?", f.canonicalId);
  if (f.timeframe) add("timeframe = ?", f.timeframe);
  if (f.source) add("source = ?", f.source);
  if (f.statuses) add("status = ANY(?)", f.statuses);
  if (f.from !== undefined) add("signal_time >= ?", new Date(f.from));
  if (f.to !== undefined) add("signal_time < ?", new Date(f.to));
  return { sql: parts.length ? `WHERE ${parts.join(" AND ")}` : "", args };
}

export interface SignalListRow {
  id: number;
  canonicalId: string;
  timeframe: string;
  source: string;
  setup: string;
  direction: "LONG" | "SHORT";
  /** The signal's bar time (ms). */
  at: number;
  entry: number | null;
  stop: number | null;
  tp1: number | null;
  tp2: number | null;
  rewardRisk: number | null;
  status: string;
  closedAt: number | null;
}

/** One page of signals, newest bar first, and how many match in all. */
export async function listSignals(db: Db, f: SignalFilter): Promise<{ rows: SignalListRow[]; total: number }> {
  const w = where(f);
  const [count, list] = await Promise.all([
    db.query<{ n: number }>(`SELECT count(*)::int AS n FROM gochart_signals ${w.sql}`, w.args),
    db.query<{
      id: string;
      canonical_id: string;
      timeframe: string;
      source: string;
      setup_label: string;
      direction: "LONG" | "SHORT";
      signal_time: Date;
      entry_price: number | null;
      stop_loss: number | null;
      tp1: number | null;
      tp2: number | null;
      reward_risk: number | null;
      status: string;
      closed_at: Date | null;
    }>(
      `SELECT id, canonical_id, timeframe, source, setup_label, direction, signal_time, entry_price, stop_loss, tp1, tp2, reward_risk, status, closed_at
         FROM gochart_signals ${w.sql}
        ORDER BY signal_time DESC, id DESC
        LIMIT ${PAGE_SIZE} OFFSET ${(f.page - 1) * PAGE_SIZE}`,
      w.args,
    ),
  ]);
  return {
    total: count.rows[0]?.n ?? 0,
    rows: list.rows.map((r) => ({
      id: Number(r.id),
      canonicalId: r.canonical_id,
      timeframe: r.timeframe,
      source: r.source,
      setup: r.setup_label,
      direction: r.direction,
      at: r.signal_time.getTime(),
      entry: r.entry_price,
      stop: r.stop_loss,
      tp1: r.tp1,
      tp2: r.tp2,
      rewardRisk: r.reward_risk,
      status: r.status,
      closedAt: r.closed_at?.getTime() ?? null,
    })),
  };
}

export interface SetupOutcome {
  source: string;
  setupKey: string;
  label: string;
  total: number;
  open: number;
  hits: number;
  stops: number;
  expired: number;
  /** Targets hit as a share of signals that reached a target or a stop, in percent; null with none. */
  winRate: number | null;
  /** Average planned reward to risk. */
  avgRewardRisk: number | null;
}

/** How each setup's signals (matching the filter, ignoring its status and page) have turned out, most signals first. */
export async function setupOutcomes(db: Db, f: SignalFilter): Promise<SetupOutcome[]> {
  const w = where({ ...f, statuses: undefined });
  const { rows } = await db.query<{ source: string; setup_key: string; label: string; total: number; open: number; hits: number; stops: number; expired: number; rr: number | null }>(
    `SELECT source, setup_key, max(setup_label) AS label, count(*)::int AS total,
            count(*) FILTER (WHERE closed_at IS NULL)::int AS open,
            count(*) FILTER (WHERE status = 'TARGET_HIT')::int AS hits,
            count(*) FILTER (WHERE status = 'STOPPED')::int AS stops,
            count(*) FILTER (WHERE status = 'EXPIRED')::int AS expired,
            avg(reward_risk) AS rr
       FROM gochart_signals ${w.sql}
      GROUP BY source, setup_key
      ORDER BY total DESC, label`,
    w.args,
  );
  return rows.map((r) => ({
    source: r.source,
    setupKey: r.setup_key,
    label: r.label,
    total: r.total,
    open: r.open,
    hits: r.hits,
    stops: r.stops,
    expired: r.expired,
    winRate: r.hits + r.stops > 0 ? (r.hits / (r.hits + r.stops)) * 100 : null,
    avgRewardRisk: r.rr === null ? null : Number(r.rr),
  }));
}
