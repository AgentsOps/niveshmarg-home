/** The portfolio at current prices: balance, gains, today's change and each holding's share. */
import type { Position } from "./positions";

export interface Quote {
  price: number;
  /** Change over the last 24 hours, in percent. */
  changePct: number;
}

export interface Holding extends Position {
  /** Null when there is no price for the coin right now. */
  price: number | null;
  value: number | null;
  unrealized: number | null;
  unrealizedPct: number | null;
  /** Gain over the last 24 hours on what is held now. */
  dayChange: number | null;
  /** Percent of the balance. */
  share: number;
}

export interface Summary {
  balance: number;
  costBasis: number;
  unrealized: number;
  unrealizedPct: number;
  realized: number;
  /** Realized plus unrealized. */
  totalReturn: number;
  /** Against everything ever paid in for buys. */
  totalReturnPct: number;
  invested: number;
  dayChange: number;
  dayChangePct: number;
  /** Positions held now, largest first. */
  open: Holding[];
  /** Coins traded and sold out. */
  closed: Position[];
  /** False when a held coin has no price (its value is left out of the balance). */
  complete: boolean;
}

const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : 0);

export function summarize(positions: Position[], quotes: Map<string, Quote>): Summary {
  const open = positions.filter((p) => p.qty > 0);
  const closed = positions.filter((p) => p.qty === 0);
  let balance = 0;
  let pricedCost = 0;
  let dayChange = 0;
  let complete = true;

  const holdings: Holding[] = open.map((p) => {
    const q = quotes.get(p.symbol);
    if (!q || !(q.price > 0)) {
      complete = false;
      return { ...p, price: null, value: null, unrealized: null, unrealizedPct: null, dayChange: null, share: 0 };
    }
    const value = p.qty * q.price;
    const before = q.price / (1 + q.changePct / 100);
    const day = p.qty * (q.price - before);
    balance += value;
    pricedCost += p.costBasis;
    dayChange += day;
    return { ...p, price: q.price, value, unrealized: value - p.costBasis, unrealizedPct: pct(value - p.costBasis, p.costBasis), dayChange: day, share: 0 };
  });
  for (const h of holdings) h.share = h.value !== null ? pct(h.value, balance) : 0;
  holdings.sort((a, b) => (b.value ?? -1) - (a.value ?? -1));

  const realized = positions.reduce((a, p) => a + p.realized, 0);
  const invested = positions.reduce((a, p) => a + p.bought, 0);
  const costBasis = open.reduce((a, p) => a + p.costBasis, 0);
  const unrealized = balance - pricedCost;
  return {
    balance,
    costBasis,
    unrealized,
    unrealizedPct: pct(unrealized, pricedCost),
    realized,
    totalReturn: realized + unrealized,
    totalReturnPct: pct(realized + unrealized, invested),
    invested,
    dayChange,
    dayChangePct: pct(dayChange, balance - dayChange),
    open: holdings,
    closed,
    complete,
  };
}
