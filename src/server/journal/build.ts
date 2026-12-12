import type { Direction, TradeValues } from "@/lib/journal/trades";
import { fromUnits, toUnits, ZERO } from "@/lib/portfolio/decimal";
import type { Fill } from "@/server/brokers/adapter";
import { absDec, addDec, dec, divDec, mulDec, subDec } from "@/server/brokers/numbers";

export interface JournalFill extends Pick<
  Fill,
  | "externalId"
  | "symbol"
  | "base"
  | "quote"
  | "settle"
  | "market"
  | "side"
  | "quantity"
  | "price"
  | "fee"
  | "feeAsset"
  | "realizedPnl"
  | "kind"
  | "executedAt"
> {
  id: string;
  reduceOnly: boolean;
  inverseSize: string | null;
}

type Part = { id: string; quantity: string };

export interface BuiltTrade extends TradeValues {
  tradeKey: string;
  base: string | null;
  quote: string | null;
  settle: string | null;
  market: JournalFill["market"];
  parts: Part[];
}

interface Position {
  trade: BuiltTrade;
  entered: bigint;
  exited: bigint;
  peak: bigint;
  entryValue: string;
  exitValue: string;
  openCost: string;
  openBase: bigint;
  held: bigint;
  inverse: boolean;
}

function proportional(amount: string, used: bigint, total: bigint): string {
  return used === total ? amount : divDec(mulDec(amount, fromUnits(used)), fromUnits(total));
}

function opening(fill: JournalFill, direction: Direction, inverse: boolean, missingEntry = false): Position {
  // Linear contracts' prices are in quote units, while inverse contracts pay out in the base.
  const currency = (inverse ? fill.base : (fill.quote ?? fill.settle))?.toUpperCase() ?? null;
  return {
    trade: {
      tradeKey: fill.externalId,
      symbol: fill.symbol,
      base: fill.base,
      quote: fill.quote,
      settle: fill.settle,
      market: fill.market,
      direction,
      missingEntry,
      openedAt: missingEntry ? null : fill.executedAt,
      closedAt: null,
      quantity: "0",
      closedQuantity: "0",
      openQuantity: "0",
      currency,
      entryAvg: null,
      exitAvg: null,
      openEntryAvg: null,
      fees: "0",
      grossPnl: null,
      netPnl: null,
      exchangePnl: null,
      parts: [],
    },
    entered: ZERO,
    exited: ZERO,
    peak: ZERO,
    held: ZERO,
    openBase: ZERO,
    entryValue: "0",
    exitValue: "0",
    openCost: "0",
    inverse,
  };
}

function allocate(
  position: Position,
  fill: JournalFill,
  used: bigint,
  quantity: string,
  fee: string,
  closing: boolean,
) {
  const { trade } = position;
  const base = toUnits(quantity);
  const value = mulDec(quantity, fill.price);
  trade.parts.push({ id: fill.id, quantity });

  if (trade.fees !== null && Number(fee) !== 0) {
    const asset = fill.feeAsset?.toUpperCase();
    if (asset && asset === trade.currency) trade.fees = addDec(trade.fees, fee);
    else if (fill.market === "spot" && asset && asset === fill.base?.toUpperCase() && trade.currency) {
      trade.fees = addDec(trade.fees, mulDec(fee, fill.price));
    } else trade.fees = null;
  }

  if (closing) {
    position.exited += base;
    position.exitValue = addDec(position.exitValue, value);
    if (fill.realizedPnl !== null) trade.exchangePnl = addDec(trade.exchangePnl ?? "0", fill.realizedPnl);
    if (!trade.missingEntry) {
      const remaining = position.held - used;
      position.openCost = proportional(position.openCost, remaining, position.held);
      position.openBase = position.inverse
        ? toUnits(proportional(fromUnits(position.openBase), remaining, position.held))
        : remaining;
      position.held = remaining;
    }
    if (position.held === ZERO) trade.closedAt = fill.executedAt;
  } else {
    position.entered += base;
    position.entryValue = addDec(position.entryValue, value);
    position.openCost = addDec(position.openCost, value);
    position.held += used;
    position.openBase += base;
    if (position.openBase > position.peak) position.peak = position.openBase;
  }
}

function finish(position: Position): BuiltTrade {
  const { trade, entered, exited, peak, openBase, entryValue, exitValue, openCost, inverse } = position;
  trade.quantity = fromUnits(trade.missingEntry ? exited : peak);
  trade.closedQuantity = fromUnits(exited);
  trade.openQuantity = fromUnits(openBase);
  trade.entryAvg = entered > ZERO ? divDec(entryValue, fromUnits(entered)) : null;
  trade.exitAvg = exited > ZERO ? divDec(exitValue, fromUnits(exited)) : null;
  trade.openEntryAvg = openBase > ZERO ? divDec(openCost, fromUnits(openBase)) : null;
  if (trade.closedAt && !trade.missingEntry && trade.currency) {
    const longGross = inverse ? fromUnits(entered - exited) : subDec(exitValue, entryValue);
    trade.grossPnl = trade.direction === "long" ? longGross : subDec("0", longGross);
    trade.netPnl = trade.fees === null ? null : subDec(trade.grossPnl, trade.fees);
  }
  return trade;
}

/** The store supplies fills in execution order with a stable tie-breaker. */
export function buildTrades(fills: readonly JournalFill[]): BuiltTrade[] {
  const open = new Map<string, Position>();
  const complete: BuiltTrade[] = [];
  for (const fill of fills) {
    const size = dec(fill.inverseSize);
    const inverse = size !== null;
    const total = toUnits(inverse ? absDec(size) : fill.quantity);
    if (total <= ZERO || toUnits(fill.quantity) <= ZERO) continue;
    const group = JSON.stringify([fill.symbol, fill.market, fill.quote ?? "", fill.settle ?? "", inverse]);
    const incoming = fill.side === "buy" ? "long" : "short";
    const closingOnly = fill.reduceOnly || fill.kind !== "trade" || (fill.market === "spot" && incoming === "short");
    let position = open.get(group);
    let left = total;
    let quantityLeft = fill.quantity;
    let feeLeft = fill.fee;
    if (position && position.trade.direction !== incoming) {
      const used = position.held < total ? position.held : total;
      const base = proportional(fill.quantity, used, total);
      const fee = proportional(fill.fee, used, total);
      allocate(position, fill, used, base, fee, true);
      left -= used;
      quantityLeft = subDec(fill.quantity, base);
      feeLeft = subDec(fill.fee, fee);
      if (position.held === ZERO) {
        complete.push(finish(position));
        open.delete(group);
        position = undefined;
      }
    }

    if (left === ZERO) continue;
    if (closingOnly || (!position && left === total && Number(fill.realizedPnl) !== 0 && fill.realizedPnl !== null)) {
      const unknown = opening(fill, incoming === "short" ? "long" : "short", inverse, true);
      allocate(unknown, left === total ? fill : { ...fill, realizedPnl: null }, left, quantityLeft, feeLeft, true);
      complete.push(finish(unknown));
      continue;
    }

    if (!position) {
      position = opening(fill, incoming, inverse);
      open.set(group, position);
    }
    allocate(position, fill, left, quantityLeft, feeLeft, false);
  }
  return [...complete, ...[...open.values()].map(finish)];
}
