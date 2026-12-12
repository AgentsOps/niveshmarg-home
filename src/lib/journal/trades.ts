import type { BrokerId } from "@/lib/brokers/brokers";

export const CURRENCIES = ["INR", "USD", "USDT"] as const;
export const COMBINED_CURRENCY = "USD+USDT";
export type Direction = "long" | "short";
export type TradeStatus = "open" | "closed" | "orphaned";

export interface TradeValues {
  symbol: string;
  direction: Direction;
  openedAt: Date | null;
  closedAt: Date | null;
  quantity: string;
  closedQuantity: string;
  openQuantity: string;
  entryAvg: string | null;
  exitAvg: string | null;
  openEntryAvg: string | null;
  fees: string | null;
  grossPnl: string | null;
  netPnl: string | null;
  currency: string | null;
  exchangePnl: string | null;
  missingEntry: boolean;
}

export interface JournalTrade extends TradeValues {
  id: string;
  source: "manual" | "broker";
  broker: BrokerId | null;
  connectionId: string | null;
  status: TradeStatus;
  base: string | null;
  quote: string | null;
  market: string | null;
  setup: string | null;
  tags: string[];
  plannedStop: string | null;
}
