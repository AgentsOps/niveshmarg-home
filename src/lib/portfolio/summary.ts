/** The portfolio at current prices: balance, gains, today's change and each holding's share. */
import type { Position, Trade } from "./positions";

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
  /** Gain over the last 24 hours, after money put in or taken out (see summarize). */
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

interface Flow {
  /** Coins bought minus coins sold. */
  qty: number;
  /** Paid for buys, fees included. */
  buys: number;
  /** Received for sells, after fees. */
  sells: number;
}

/**
 * The portfolio at `quotes`. `recent` are the trades of the last 24 hours (the quotes' change
 * window): today's change is then the value now, less the value 24 hours ago, less money put in,
 * plus money taken out. So a coin bought an hour ago counts only its move since the buy, and a coin
 * sold today counts its move until the sale.
 */
export function summarize(positions: Position[], quotes: Map<string, Quote>, recent: Trade[] = []): Summary {
  const open = positions.filter((p) => p.qty > 0);
  const closed = positions.filter((p) => p.qty === 0);
  let balance = 0;
  let pricedCost = 0;
  let dayChange = 0;
  let dayBase = 0;
  let complete = true;

  const flows = new Map<string, Flow>();
  for (const t of recent) {
    const f = flows.get(t.symbol) ?? { qty: 0, buys: 0, sells: 0 };
    const q = Number(t.quantity);
    if (t.side === "buy") {
      f.qty += q;
      f.buys += q * t.price + t.fee;
    } else {
      f.qty -= q;
      f.sells += q * t.price - t.fee;
    }
    flows.set(t.symbol, f);
  }
  /** A coin's gain over the day, and what was at stake (its value then plus what was put in). */
  const day = (symbol: string, qty: number, q: Quote) => {
    const f = flows.get(symbol) ?? { qty: 0, buys: 0, sells: 0 };
    const before = q.price / (1 + q.changePct / 100);
    const then = Math.max(0, qty - f.qty) * before;
    return { gain: qty * q.price - then - f.buys + f.sells, base: then + f.buys };
  };

  const holdings: Holding[] = open.map((p) => {
    const q = quotes.get(p.symbol);
    if (!q || !(q.price > 0)) {
      complete = false;
      return { ...p, price: null, value: null, unrealized: null, unrealizedPct: null, dayChange: null, share: 0 };
    }
    const value = p.qty * q.price;
    const d = day(p.symbol, p.qty, q);
    balance += value;
    pricedCost += p.costBasis;
    dayChange += d.gain;
    dayBase += d.base;
    return { ...p, price: q.price, value, unrealized: value - p.costBasis, unrealizedPct: pct(value - p.costBasis, p.costBasis), dayChange: d.gain, share: 0 };
  });
  // coins sold out today still made or lost money today
  for (const p of closed) {
    const q = quotes.get(p.symbol);
    if (!flows.has(p.symbol) || !q || !(q.price > 0)) continue;
    const d = day(p.symbol, 0, q);
    dayChange += d.gain;
    dayBase += d.base;
  }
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
    dayChangePct: pct(dayChange, dayBase),
    open: holdings,
    closed,
    complete,
  };
}
