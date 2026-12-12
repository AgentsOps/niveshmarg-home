/** A dashboard coin's market figures, as the Markets and Watchlist tables show them. */
import type { DataAvailability, MarketProviderId } from "@/lib/market/types";

export interface CoinRow {
  pair: string;
  /** Null when the active provider had no data for it. */
  price: number | null;
  changePct: number | null;
  low: number | null;
  high: number | null;
  /** Quote volume over 24 hours (in quote currency, e.g. USD or USDT). */
  volume: number | null;
  /** 4-hour closes over 7 days, oldest first. */
  week: number[];
  /** The user holds some. */
  held: boolean;
  /** On the user's watchlist. */
  watched: boolean;
  /** App-owned canonical market ID, e.g. CRYPTO:BTC-USD or BINANCE:BTCUSDT. */
  marketId?: string;
  symbol?: string;
  name?: string;
  category?: string | null;
  quote?: string;
  provider?: MarketProviderId;
  sourceSymbol?: string;
  iconUrl?: string | null;
  availability?: DataAvailability;
  upstreamTs?: number | null;
  stale?: boolean;
}

export type SortKey = "name" | "price" | "change" | "volume";

/** Rows sorted by `key`; coins without the figure go last either way. */
export function sortCoinRows(rows: CoinRow[], key: SortKey, dir: "asc" | "desc", nameOf: (pair: string) => string): CoinRow[] {
  const val = (r: CoinRow): number | string | null => (key === "name" ? (r.name ?? nameOf(r.pair)) : key === "price" ? r.price : key === "change" ? r.changePct : r.volume);
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = val(a);
    const y = val(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (typeof x === "string" ? x.localeCompare(y as string) : x - (y as number)) * sign;
  });
}
