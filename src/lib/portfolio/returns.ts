/** The Performance page's breakdowns: each coin's return, and realized gains by month. */
import { computePositions, type Trade } from "./positions";
import type { Summary } from "./summary";

export interface CoinReturn {
  symbol: string;
  /** Still held. */
  open: boolean;
  /** Everything paid for buys, fees included. */
  bought: number;
  realized: number;
  /** Null when the coin is held but has no price now. */
  unrealized: number | null;
  total: number | null;
  /** Total return against what was paid for buys. */
  pct: number | null;
}

/** Every coin ever traded, best total return first (coins without a price last). */
export function returnsByCoin(summary: Summary): CoinReturn[] {
  const rows: CoinReturn[] = [
    ...summary.open.map((h) => ({ symbol: h.symbol, open: true, bought: h.bought, realized: h.realized, unrealized: h.unrealized })),
    ...summary.closed.map((p) => ({ symbol: p.symbol, open: false, bought: p.bought, realized: p.realized, unrealized: 0 })),
  ].map((r) => {
    const total = r.unrealized === null ? null : r.realized + r.unrealized;
    return { ...r, total, pct: total === null || r.bought <= 0 ? null : (total / r.bought) * 100 };
  });
  return rows.sort((a, b) => (b.total ?? -Infinity) - (a.total ?? -Infinity) || a.symbol.localeCompare(b.symbol));
}

export interface MonthGain {
  /** "2026-12", in India's time. */
  month: string;
  realized: number;
  sells: number;
}

const IST_MS = 5.5 * 3_600_000;

/** Realized gains booked in each month (IST) that had a sell, newest first. They add up to the total realized. */
export function realizedByMonth(trades: Trade[]): MonthGain[] {
  const out = new Map<string, MonthGain>();
  computePositions(trades, (t, booked) => {
    const month = new Date(t.executedAt + IST_MS).toISOString().slice(0, 7);
    const m = out.get(month) ?? { month, realized: 0, sells: 0 };
    m.realized += booked;
    m.sells += 1;
    out.set(month, m);
  });
  return [...out.values()].sort((a, b) => b.month.localeCompare(a.month));
}
