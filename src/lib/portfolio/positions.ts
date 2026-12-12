/**
 * Positions from a user's trades, by average cost (docs/plans/crypto-dashboard-auth.md, 5.2):
 * a buy adds its cost (fee included) to the cost basis; a sell takes quantity out at the average
 * cost and books (sell price − average cost) × quantity − fee as realized; selling everything
 * resets the average. Pure functions, used on the server and in the transaction dialog.
 */
import { fromUnits, toUnits, unitsToNumber, ZERO } from "./decimal";

export type Side = "buy" | "sell";

export interface Trade {
  id: number;
  /** A dashboard coin pair, e.g. "BTCUSDT". */
  symbol: string;
  side: Side;
  /** Exact decimal string. */
  quantity: string;
  /** USDT per coin. */
  price: number;
  /** In USDT. */
  fee: number;
  /** Epoch milliseconds. */
  executedAt: number;
  note: string | null;
}

export interface Position {
  symbol: string;
  /** Held now, exact. */
  quantity: string;
  /** Held now, as a number for the maths. */
  qty: number;
  /** Average cost per coin held (fees included); 0 when nothing is held. */
  avgCost: number;
  /** What is held cost: qty × avgCost. */
  costBasis: number;
  /** Booked by sells. */
  realized: number;
  /** Everything paid for buys, fees included. */
  bought: number;
  /** Everything received for sells, after fees. */
  sold: number;
  fees: number;
  trades: number;
  firstAt: number;
  lastAt: number;
}

/** Time order; trades at the same moment keep the order they were entered in (id). */
export function orderTrades<T extends Pick<Trade, "executedAt" | "id">>(trades: T[]): T[] {
  return [...trades].sort((a, b) => a.executedAt - b.executedAt || a.id - b.id);
}

/**
 * Each coin's position, for every coin ever traded (closed ones have quantity 0). `onSell`, when
 * given, hears each sell's realized gain as it is booked.
 */
export function computePositions(trades: Trade[], onSell?: (trade: Trade, realized: number) => void): Position[] {
  const out = new Map<string, Position>();
  const held = new Map<string, bigint>();
  for (const t of orderTrades(trades)) {
    let p = out.get(t.symbol);
    if (!p) {
      p = { symbol: t.symbol, quantity: "0", qty: 0, avgCost: 0, costBasis: 0, realized: 0, bought: 0, sold: 0, fees: 0, trades: 0, firstAt: t.executedAt, lastAt: t.executedAt };
      out.set(t.symbol, p);
    }
    const units = toUnits(t.quantity);
    const q = unitsToNumber(units);
    let have = held.get(t.symbol) ?? ZERO;
    p.trades += 1;
    p.lastAt = t.executedAt;
    p.fees += t.fee;
    if (t.side === "buy") {
      have += units;
      p.costBasis += q * t.price + t.fee;
      p.bought += q * t.price + t.fee;
    } else {
      // never more than is held (findOversell keeps stored trades from doing this)
      const take = units > have ? have : units;
      const tq = unitsToNumber(take);
      const booked = (t.price - p.avgCost) * tq - t.fee;
      p.realized += booked;
      onSell?.(t, booked);
      p.sold += tq * t.price - t.fee;
      have -= take;
      p.costBasis = have === ZERO ? 0 : p.costBasis - p.avgCost * tq;
    }
    held.set(t.symbol, have);
    p.quantity = fromUnits(have);
    p.qty = unitsToNumber(have);
    p.avgCost = have === ZERO ? 0 : p.costBasis / p.qty;
  }
  return [...out.values()];
}

export interface Oversell {
  trade: Trade;
  /** What was held just before it. */
  held: string;
}

/** The first sell that takes more than was held at its time, or null. */
export function findOversell(trades: Trade[]): Oversell | null {
  const held = new Map<string, bigint>();
  for (const t of orderTrades(trades)) {
    const have = held.get(t.symbol) ?? ZERO;
    const units = toUnits(t.quantity);
    if (t.side === "sell" && units > have) return { trade: t, held: fromUnits(have) };
    held.set(t.symbol, t.side === "buy" ? have + units : have - units);
  }
  return null;
}

/**
 * How much of `symbol` is held at `at`, counting trades up to and including that moment, but not
 * `excludeId` (the trade being edited).
 */
export function heldAt(trades: Pick<Trade, "id" | "symbol" | "side" | "quantity" | "executedAt">[], symbol: string, at: number, excludeId?: number): string {
  let units = ZERO;
  for (const t of trades) {
    if (t.symbol !== symbol || t.executedAt > at || t.id === excludeId) continue;
    units += t.side === "buy" ? toUnits(t.quantity) : -toUnits(t.quantity);
  }
  return fromUnits(units < ZERO ? ZERO : units);
}
